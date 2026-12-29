import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

const jar = new Map();
const example = {
  subject: "Math", grade: 4, difficulty: "Easy", question: "What is half of 18?",
  optionA: "8", optionB: "9", optionC: "10", optionD: "11", correctAnswer: "B",
  optionBMode: "inline", questionMode: "mixed", explanation: "Divide by two.",
};
const registration = {
  id: "r1", role: "parent", email: "lee@example.test", fullName: "Lee",
  updatedAt: new Date("2026-11-14T10:00:00.000Z"),
};
const db = {
  $transaction: async (fn) => fn(db),
  question: {
    count: async () => 17,
    findMany: async () => [example],
    create: async ({ data }) => data,
    update: async ({ data }) => data,
    deleteMany: async () => ({ count: 1 }),
    createMany: async ({ data }) => ({ count: data.length }),
  },
  test: { count: async () => 9, findFirst: async () => null },
  dailyChallenge: { findFirst: async () => null },
  topic: {
    count: async () => 3, findFirst: async () => null,
    groupBy: async () => [], findMany: async () => [],
  },
  readingPassage: { count: async () => 4 },
  testSubmission: { findFirst: async () => null },
  educatorRegistration: {
    findMany: async () => [registration],
    findUnique: async () => registration,
    updateMany: async () => ({ count: 1 }),
  },
  educatorAllowlist: {
    findMany: async () => [],
    findFirst: async () => null,
    upsert: async ({ create }) => create,
  },
};
globalThis.adminTest = { db, jar };
const stubs = {
  "next/headers": "export const cookies = () => ({get: k => globalThis.adminTest.jar.get(k), set: (k,value,options) => globalThis.adminTest.jar.set(k,{value,options})})",
  "@/lib/prisma": "export const prisma = globalThis.adminTest.db",
  "@/lib/ratelimit": "export const checkRateLimit = async () => ({allowed:true}), getClientIp = () => 'test'",
  "@/lib/ai": "export const generateJsonArrayWithAI = (req) => globalThis.adminTest.generate(req), parseJsonFromAIText = JSON.parse",
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (stubs[specifier]) return { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".js", import.meta.url).href, context);
    return next(specifier, context);
  },
});
const route = (name) => import("../src/app/api/admin/" + name + "/route.js");
const login = await route("login");
const logout = await route("logout");
const me = await route("me");
const bank = await route("questions");
const ai = await route("ai/questions");
const math = await route("ai/math");
const publicBank = await import("../src/app/api/questions/route.js");
const registrations = await route("educator-registrations");
const access = await route("educators");
const topics = await route("topics");
const passages = await route("reading-passages");
const passage = await route("reading-passages/[id]");
const generateReading = await route("ai/reading");
const adminTests = await route("tests");
const adminTest = await route("tests/[id]");
const results = await route("tests/[id]/results");
const report = await route("reports/[id]");
hooks.deregister();

const request = (body) => new Request("https://example.test/", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const credentials = { username: "example.admin", password: "isolated-test" };
const signIn = async () => assert.equal((await login.POST(request(credentials))).status, 200);
beforeEach((t) => {
  jar.clear();
  t.mock.property(process, "env", {
    ADMIN_USERNAME: credentials.username, ADMIN_PASSWORD: credentials.password, ADMIN_SESSION_SECRET: "test-secret",
  });
});

test("all admin reads and mutations require a separate admin session", async () => {
  jar.set("kid_session", { value: "kid" });
  jar.set("educator_session", { value: "teacher" });
  assert.deepEqual(await (await me.GET()).json(), { admin: false });
  for (const handlers of [bank, ai, math, registrations, access, topics, passages, passage, generateReading, adminTests, adminTest, results, report]) {
    for (const handler of Object.values(handlers)) assert.equal((await handler(request({}), { params: { id: "sample" } })).status, 401);
  }
  assert.equal((await login.POST(request({ ...credentials, password: "wrong" }))).status, 401);
  await signIn();
  const summary = await me.GET();
  assert.match(summary.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await summary.json(), { admin: true, questions: 17, topics: 3, passages: 4, tests: 9, pending: 1, allowed: 0 });
  await logout.POST();
  assert.equal((await registrations.GET()).status, 401);
  assert.equal(jar.get("kid_session").value, "kid");
  assert.equal(jar.get("educator_session").value, "teacher");
});

test("signed admin session expires in twelve hours and changing the password invalidates it", async (t) => {
  await signIn();
  const { value, options } = jar.get("admin_session");
  assert.equal(options.maxAge, 43200);
  assert.equal(options.httpOnly, true);
  assert.ok(!value.includes(credentials.username));
  process.env.ADMIN_PASSWORD = "new-test-only";
  assert.equal((await bank.GET()).status, 401);
  process.env.ADMIN_PASSWORD = credentials.password;
  const later = Date.now() + 43201000;
  t.mock.method(Date, "now", () => later);
  assert.equal((await access.GET()).status, 401);
});

test("web bank remains complete and mobile search paginates with subject, difficulty and grade", async (t) => {
  await signIn();
  const read = t.mock.method(db.question, "findMany");
  await bank.GET(new Request("https://example.test/"));
  assert.equal(read.mock.calls[0].arguments[0].take, undefined);
  const data = await (await bank.GET(new Request("https://example.test/?page=4&search=half&subject=Math&grade=4&difficulty=Easy"))).json();
  assert.equal(data.page, 2);
  assert.equal(data.total, 17);
  const query = read.mock.calls[1].arguments[0];
  assert.equal(query.take, 15);
  assert.equal(query.skip, 15);
  assert.deepEqual(query.where, {
    question: { contains: "half", mode: "insensitive" }, subject: "Math", grade: 4, difficulty: "Easy",
  });
});

test("question editing preserves modes and rejects invalid questions, unrelated topics and in-use deletes", async (t) => {
  await signIn();
  const added = await (await bank.POST(request(example))).json();
  assert.equal(added.question.optionBMode, "inline");
  assert.equal(added.question.explanation, example.explanation);
  for (const invalid of [{ correctAnswer: "Z" }, { optionD: " " }, { grade: 20 }, { topicId: "other" }]) {
    assert.equal((await bank.POST(request({ ...example, ...invalid }))).status, 400);
  }
  const changed = await (await bank.PUT(request({ ...example, id: "q1", optionBMode: "block" }))).json();
  assert.equal(changed.question.optionBMode, "block");
  const remove = t.mock.method(db.question, "deleteMany");
  t.mock.method(db.test, "findFirst", async () => ({ id: "t1" }));
  assert.equal((await bank.DELETE(request({ id: "q1" }))).status, 409);
  assert.equal(remove.mock.callCount(), 0);
});

test("AI generation validates before writing, keeps explanations and reports fallback explicitly", async (t) => {
  await signIn();
  const write = t.mock.method(db.question, "createMany");
  globalThis.adminTest.generate = () => ({ text: JSON.stringify([example]) });
  assert.equal((await ai.POST(request({ count: 101 }))).status, 400);
  assert.equal((await ai.POST(request({ count: 2 }))).status, 502);
  assert.equal(write.mock.callCount(), 0);
  const result = await (await ai.POST(request({ count: 1 }))).json();
  assert.deepEqual(result, { ok: true, created: 1, fallbackUsed: false });
  const row = write.mock.calls[0].arguments[0].data[0];
  assert.equal(row.explanation, example.explanation);
  assert.equal(row["option" + row.correctAnswer], "9");
  globalThis.adminTest.generate = () => { throw Object.assign(new Error("provider"), { status: 401 }); };
  assert.equal((await ai.POST(request({ count: 1 }))).status, 502);
  globalThis.adminTest.generate = () => ({ text: "" });
  assert.equal((await ai.POST(request({ count: 5, allowFallback: false }))).status, 502);
  assert.deepEqual(await (await ai.POST(request({ count: 23 }))).json(), { ok: true, created: 23, fallbackUsed: true });
});

const browse = (query = "") => publicBank.GET(new Request("https://example.test/api/questions?" + query));

test("guest question bank counts published topics and lists only eligible topics in web order", async (t) => {
  const groups = t.mock.method(db.topic, "groupBy", async ({ by }) =>
    by[0] === "subject" ? [{ subject: "Math", _count: 2 }] : [{ grade: 4, _count: 2 }]);
  const subjects = (await (await browse()).json()).subjects;
  assert.deepEqual(subjects[0], { subject: "Math", count: 2 });
  assert.equal(subjects.find((s) => s.subject === "Reading").count, 0);
  assert.deepEqual(groups.mock.calls[0].arguments[0].where, { published: true });
  assert.deepEqual(await (await browse("subject=Math")).json(), { grades: [{ grade: 4, count: 2 }] });
  assert.deepEqual(groups.mock.calls[1].arguments[0].where, { published: true, subject: "Math" });
  const list = t.mock.method(db.topic, "findMany", async () => [
    { title: "Too few", _count: { questions: 4 } },
    { title: "Fractions", slug: "fractions", _count: { questions: 5 } },
  ]);
  assert.deepEqual(await (await browse("subject=Math&grade=4")).json(),
    { topics: [{ title: "Fractions", slug: "fractions", count: 5 }] });
  assert.deepEqual(list.mock.calls[0].arguments[0].where, { subject: "Math", grade: 4, published: true });
  assert.deepEqual(list.mock.calls[0].arguments[0].orderBy, [{ sortOrder: "asc" }, { title: "asc" }]);
});

test("topic details require a published match, paginate, and retain formulas and explanations", async (t) => {
  const path = "subject=Math&grade=4&slug=fractions";
  for (const query of ["grade=4", "subject=Math&grade=13", "subject=Other", "slug=test", path + "&page=0"]) {
    assert.equal((await browse(query)).status, 400);
  }
  assert.equal((await browse(path)).status, 404);
  const read = t.mock.method(db.topic, "findFirst", async () => ({
    title: "Fractions", _count: { questions: 11 }, questions: [example],
  }));
  const response = await browse(path + "&page=2");
  assert.equal(response.headers.get("cache-control"), "no-store");
  const page = await response.json();
  const { where, select } = read.mock.calls[0].arguments[0];
  assert.deepEqual(where, { subject: "Math", grade: 4, slug: "fractions", published: true });
  assert.equal(select.questions.skip, 10);
  assert.equal(select.questions.take, 10);
  assert.equal(select.questions.select.optionBMode, true);
  assert.equal(page.questions[0].optionBMode, "inline");
  assert.equal(page.questions[0].explanation, example.explanation);
  assert.equal(page.questions[0].correctAnswer, "B");
  assert.equal(page.total, 11);
});

test("math generator enforces difficulty rules and saves only complete batches", async (t) => {
  await signIn();
  const write = t.mock.method(db.question, "createMany");
  for (const body of [{ count: 0 }, { count: 101 }, { grade: 13 }, { age: 3 }, { difficulty: "Other" }]) {
    assert.equal((await math.POST(request(body))).status, 400);
  }
  for (const [difficulty, rule] of [["Easy", /addition and subtraction/], ["Medium", /multiplication and division/], ["Hard", /word problems/]]) {
    let prompt;
    globalThis.adminTest.generate = (req) => {
      prompt = req.prompt;
      return { text: JSON.stringify([example]) };
    };
    const reply = await math.POST(request({ count: 1, difficulty, grade: 5, age: 10 }));
    assert.equal(reply.status, 200);
    assert.match(prompt, rule);
    const [row] = write.mock.calls.at(-1).arguments[0].data;
    assert.equal(row.grade, 5);
    assert.equal(row.subject, "Math");
    assert.equal(row.difficulty, difficulty);
  }
  globalThis.adminTest.generate = () => ({ text: "" });
  assert.equal((await math.POST(request({ count: 2, allowFallback: false }))).status, 502);
  assert.equal(write.mock.callCount(), 3);
  for (const difficulty of ["Easy", "Medium", "Hard"]) {
    const response = await math.POST(request({ count: 100, difficulty }));
    assert.deepEqual(await response.json(), { ok: true, fallbackUsed: true, created: 100 });
    for (const row of write.mock.calls.at(-1).arguments[0].data) {
      const { optionA, optionB, optionC, optionD } = row;
      assert.equal(new Set([optionA, optionB, optionC, optionD]).size, 4);
      if (difficulty === "Easy") {
        const [, a, op, b] = row.question.match(/(\d+) ([+-]) (\d+)/);
        assert.equal(Number(row["option" + row.correctAnswer]), op === "+" ? +a + +b : a - b);
      }
    }
  }
});

test("approval uses the current reviewed registration and rejects stale or conflicting roles", async (t) => {
  await signIn();
  const upsert = t.mock.method(db.educatorAllowlist, "upsert");
  assert.equal((await registrations.PATCH(request({ ...registration, updatedAt: new Date(0) }))).status, 409);
  assert.equal(upsert.mock.callCount(), 0);
  const response = await registrations.PATCH(request({ ...registration, email: "other@example.test", role: "teacher" }));
  assert.equal(response.status, 200);
  assert.deepEqual(upsert.mock.calls[0].arguments[0].create, {
    kind: "email", role: "parent", value: registration.email, fullName: registration.fullName, active: true,
  });
  t.mock.method(db.educatorAllowlist, "findFirst", async () => ({ id: "teacher" }));
  assert.equal((await registrations.PATCH(request(registration))).status, 422);
  assert.equal(upsert.mock.callCount(), 1);
});

test("dashboard and approval queue agree on active domain rules and email overrides", async (t) => {
  await signIn();
  const rules = [{ kind: "domain", role: "parent", value: "example.test", active: true }];
  t.mock.method(db.educatorAllowlist, "findMany", async () => rules);
  const pending = async () => (await (await me.GET()).json()).pending;
  const approved = async () => (await (await registrations.GET()).json()).entries[0].approved;
  assert.equal(await pending(), 0);
  assert.equal(await approved(), true);
  rules.push({ kind: "email", role: "teacher", value: registration.email, active: true });
  assert.equal(await pending(), 1);
  assert.equal(await approved(), false);
  rules[1].active = false;
  assert.equal(await approved(), true);
});

const story = {
  title: "A summer walk", grade: 4, age: 9, passage: "The clouds crossed the sky. ".repeat(18),
  questions: [example, example, example],
};
const context = { params: Promise.resolve({ id: "item" }) };

test("passage edits validate quiz content and clear credit fields when the video is removed", async (t) => {
  await signIn();
  t.mock.property(db, "readingPassage", {
    create: async ({ data }) => data,
    update: async ({ data, where }) => ({ ...data, id: where.id }),
    findMany: async () => [story], count: async () => 1,
  });
  for (const change of [
    { grade: 0 }, { age: 19 }, { questions: [example] }, { youtubeVideoId: "invalid" },
    { youtubeVideoId: "abcdefghijk", youtubeCreditUrl: "javascript:example" },
    { questions: [example, example, { ...example, optionB: " " }] },
    { questions: [example, example, { ...example, correctAnswer: "E" }] },
  ]) assert.equal((await passages.POST(request({ ...story, ...change }))).status, 400);
  const result = await (await passages.POST(request({ ...story, youtubeVideoId: "abcdefghijk", youtubeCredit: "Artist" }))).json();
  assert.equal(result.passage.youtubeCredit, "Artist");
  assert.equal(result.passage.questions[0].correctAnswer, "B");
  const updated = await (await passage.PUT(request({ ...story, youtubeCredit: "Artist" }), context)).json();
  assert.equal(updated.passage.id, "item");
  assert.equal(updated.passage.youtubeCredit, null);
  assert.equal((await (await passages.GET(new Request("https://example.test/?page=4"))).json()).page, 1);
  assert.deepEqual(Object.keys(await (await passages.GET(new Request("https://example.test/?take=50"))).json()), ["passages"]);
});

test("AI Reading saves complete batches only and distinguishes provider failures from admin expiry", async (t) => {
  await signIn();
  const writes = [];
  t.mock.property(db, "readingPassage", { createMany: async ({ data }) => {
    writes.push(data);
    return { count: data.length };
  } });
  const generate = async (body) => generateReading.POST(request(body));
  globalThis.adminTest.generate = () => ({ text: JSON.stringify([story, { ...story, questions: [] }]) });
  assert.equal((await generate({ count: 2 })).status, 502);
  globalThis.adminTest.generate = () => { throw Object.assign(new Error("provider"), { status: 401 }); };
  assert.equal((await generate({})).status, 502);
  globalThis.adminTest.generate = () => ({ text: "" });
  assert.equal((await generate({ allowFallback: false })).status, 502);
  assert.equal((await generate({ questionCount: 6 })).status, 400);
  assert.equal(writes.length, 0);
  assert.equal((await (await generate({ count: 2, questionCount: 5 })).json()).fallbackUsed, true);
  assert.equal(writes[0][0].questions.length, 5);
  for (const row of writes[0]) {
    const words = row.passage.split(/\s+/).length;
    assert.ok(words >= 80 && words <= 150);
    for (const q of row.questions.slice(0, 3)) assert.ok(row.passage.includes(q["option" + q.correctAnswer]));
  }
  globalThis.adminTest.generate = () => ({ text: JSON.stringify({ items: [story, story] }) });
  assert.deepEqual(await (await generate({ count: 2, grade: 6 })).json(), { ok: true, created: 2, fallbackUsed: false });
  assert.equal(writes[1][1].grade, 6);
  assert.equal(writes[1][1].subject, "Reading");
  for (const q of writes[1][1].questions) assert.equal(q["option" + q.correctAnswer], "9");
});

test("manual admin tests validate the selection and keep question order, code and owner on edits", async (t) => {
  await signIn();
  const questionIds = ["e", "d", "c", "b", "a"];
  const record = { id: "item", accessCode: "01234567", creatorEmail: "teacher@example.test", questionIds, title: "Unit one" };
  let created;
  t.mock.property(db, "test", {
    findUnique: async ({ where }) => where.id ? record : null,
    create: async ({ data }) => (created = { id: "new", ...data }),
    update: async ({ data }) => ({ ...record, ...data }),
    findMany: async () => [{ ...record, _count: { submissions: 3 } }], count: async () => 1,
  });
  t.mock.method(db.question, "findMany", async ({ where }) =>
    where.grade === 5 ? [] : questionIds.map((id) => ({ ...example, id })));
  for (const body of [{ questionIds: [] }, { questionIds: [...questionIds, "a"] }, { grade: 5, questionIds }]) {
    assert.equal((await adminTests.POST(request(body))).status, 400);
  }
  assert.equal((await adminTests.POST(request(record))).status, 200);
  assert.deepEqual(created.questionIds, questionIds);
  assert.equal(created.creatorEmail, null);
  assert.match(created.accessCode, /^\d{8}$/);
  const ids = questionIds.toReversed();
  const edit = await (await adminTest.PUT(request({ questionIds: ids, accessCode: "99999999", creatorEmail: null }), context)).json();
  assert.deepEqual(edit.test.questionIds, ids);
  assert.equal(edit.test.creatorEmail, record.creatorEmail);
  assert.equal(edit.test.accessCode, record.accessCode);
  const list = await (await adminTests.GET(new Request("https://example.test/?page=1"))).json();
  assert.equal(list.tests[0].submissions, 3);
  assert.equal(list.tests[0].questionCount, 5);
  assert.equal(list.tests[0].questionIds, undefined);
});

test("AI admin tests generate the full count in batches and keep educator limits separate", async (t) => {
  await signIn();
  globalThis.adminTest.generate = () => ({ text: JSON.stringify(Array(20).fill(example)) });
  let saved;
  t.mock.property(db, "test", {
    findUnique: async () => null, create: async ({ data }) => (saved = { id: "new", ...data }),
  });
  t.mock.property(db, "question", {
    createManyAndReturn: async ({ data }) => data.map((_, i) => ({ id: "generated-" + i })),
  });
  const result = await adminTests.POST(request({ count: 25, forceGenerate: true, allowFallback: false }));
  assert.equal(result.status, 200);
  assert.equal(saved.questionIds.length, 25);
  assert.equal(new Set(saved.questionIds).size, 25);
  assert.equal(saved.creatorEmail, null);
});

test("admin results include ordered questions and link to the saved review for a teacher test", async (t) => {
  await signIn();
  const submission = { id: "attempt", name: "Casey", score: 1, total: 2 };
  t.mock.method(db.test, "findFirst", async ({ where, select }) => {
    assert.deepEqual(where, { id: "item" });
    assert.equal(select.submissions.take, 200);
    return {
      title: "Fractions", accessCode: "01234567", questionIds: ["b", "a"],
      submissions: [submission], _count: { submissions: 1 },
    };
  });
  t.mock.method(db.question, "findMany", async () => [{ ...example, id: "a" }, { ...example, id: "b" }]);
  const snapshot = { ...example, id: "b", question: "Which fraction is one half?" };
  t.mock.method(db.testSubmission, "findFirst", async ({ where }) => {
    assert.deepEqual(where, { id: submission.id });
    return { ...submission, review: [snapshot], answers: { b: "B" }, test: { title: "Fractions" } };
  });
  const response = await results.GET(null, context);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const data = await response.json();
  assert.deepEqual(data.questions.map((q) => q.id), ["b", "a"]);
  assert.equal(data.submissions[0].id, submission.id);
  assert.equal(data.totalSubmissions, 1);
  const detail = await report.GET(null, { params: { id: submission.id } });
  assert.match(detail.headers.get("cache-control"), /no-store/);
  assert.deepEqual((await detail.json()).review, [snapshot]);
});

test("admin login requires an independent session signing key", async () => {
  for (const key of ["", credentials.password, "shared-key"]) {
    process.env.ADMIN_SESSION_SECRET = key;
    process.env.EDUCATOR_SESSION_SECRET = "shared-key";
    assert.equal((await login.POST(request(credentials))).status, 503);
    assert.equal(jar.has("admin_session"), false);
  }
});
