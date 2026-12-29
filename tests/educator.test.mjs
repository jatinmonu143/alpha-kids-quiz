import { makeTokenStore } from "./account-token-store.mjs";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test, beforeEach } from "node:test";
import { OAuth2Client } from "google-auth-library";

const jar = new Map();
const saved = new Map();
const owner = "owner@example.test";
const bank = Array.from({ length: 5 }, (_, i) => ({
  id: "q" + i, subject: "Math", grade: 4, difficulty: "Easy", question: "Question " + i,
  optionA: "A", optionB: "B", optionC: "C", optionD: "D", correctAnswer: "C",
  explanation: "Reason " + i,
}));
const details = {
  title: "Term test", term: "1st Term", subject: "Math", grade: 4, difficulty: "Mixed",
};
const exam = { ...details, id: "t1", creatorEmail: owner, accessCode: "01234567", questionIds: ["q2", "q0"] };
const approved = new Map([[owner, "parent"], ["teacher@example.test", "teacher"]]);
const db = {
  accountToken: makeTokenStore(),
  $transaction: (work) => work(db),
  educatorAllowlist: {
    findMany: async ({ where }) => {
      assert.ok(where.active);
      const role = approved.get(where.OR[0].value);
      return role ? [{ kind: "email", role }] : [];
    },
  },
  educatorRegistration: {
    findUnique: async () => ({ fullName: "Sam" }),
    upsert: async ({ create }) => create,
  },
  educatorDailyUsage: {
    findUnique: async () => ({ aiQuestions: 3 }),
    upsert: async ({ create }) => create,
  },
  session: {
    findUnique: async ({ where }) => ({ student: { id: where.token, name: "Alex", stars: 0 }, expiresAt: new Date(Date.now() + 10000) }),
  },
  quizAttempt: { findMany: async () => [] },
  badge: { findMany: async () => [] },
  test: {
    create: async ({ data }) => ({ id: "created", ...data }),
    findUnique: async ({ where, select }) => where.accessCode !== exam.accessCode ? null :
      select ? { ...details, questionIds: exam.questionIds } : exam,
    findMany: async ({ where }) => where.creatorEmail === owner ?
      [{ ...details, id: exam.id, questionIds: exam.questionIds, _count: { submissions: saved.size } }] : [],
    findFirst: async ({ where }) => where.creatorEmail === owner && where.id === exam.id ?
      { ...details, accessCode: exam.accessCode, questionIds: exam.questionIds,
        submissions: Array.from(saved.values()), _count: { submissions: saved.size } } : null,
  },
  question: {
    findMany: async ({ where }) => bank.filter((q) => !where.id || where.id.in.includes(q.id)),
    createManyAndReturn: async ({ data }) => data.map((_, i) => ({ id: "ai-" + i })),
  },
  testSubmission: {
    create: async ({ data }) => {
      saved.set("web", { id: "web", ...data });
      return saved.get("web");
    },
    createMany: async ({ data: [row], skipDuplicates }) => {
      assert.ok(skipDuplicates);
      if (saved.has(row.id)) return { count: 0 };
      saved.set(row.id, row);
      return { count: 1 };
    },
    findUniqueOrThrow: async ({ where }) => saved.get(where.id),
    findMany: async ({ where }) => Array.from(saved.values()).filter((s) => s.studentId === where.studentId),
    findFirst: async ({ where }) => {
      const row = saved.get(where.id);
      if (!row || !(where.test?.creatorEmail === owner || (where.studentId && where.studentId === row.studentId))) return null;
      return { ...row, test: details };
    },
  },
};

globalThis.educatorTest = { db, jar };
const stubs = {
  "next/headers": "export const cookies = () => ({ get: key => globalThis.educatorTest.jar.get(key), set: (key,value,options) => globalThis.educatorTest.jar.set(key,{value,options}) })",
  "@/lib/prisma": "export const prisma = globalThis.educatorTest.db",
  "@/lib/analytics-server": "export const trackServerEvent = async () => {}",
  "@/lib/ratelimit": "export const checkRateLimit = async () => ({allowed:true}), getClientIp = () => 'local'",
  "@/lib/ai": "export const generateJsonArrayWithAI = (req) => globalThis.educatorTest.generate(req), parseJsonFromAIText = JSON.parse",
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (stubs[specifier]) return { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".js", import.meta.url).href, context);
    return next(specifier, context);
  },
});
const { setEducatorSession } = await import("../src/lib/auth.js");
const { POST: login } = await import("../src/app/api/educator/google/mobile/route.js");
const { POST: register } = await import("../src/app/api/educator/register/route.js");
const { GET: list, POST: create } = await import("../src/app/api/educator/tests/route.js");
const { GET: detail } = await import("../src/app/api/educator/tests/[id]/route.js");
const { GET: report } = await import("../src/app/api/educator/reports/[id]/route.js");
const { GET: join } = await import("../src/app/api/tests/[code]/route.js");
const { POST: submit } = await import("../src/app/api/tests/[code]/submit/route.js");
const { GET: mine } = await import("../src/app/api/tests/reports/[id]/route.js");
const { GET: dashboard } = await import("../src/app/api/dashboard/route.js");
hooks.deregister();

const request = (body) => new Request("https://example.test/", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const params = (id) => ({ params: Promise.resolve({ id, code: id }) });
const send = (body) => submit(request(body), params(exam.accessCode));
const attempt = { name: "Alex", attemptId: "d".repeat(32), answers: { q0: null, q2: "C" }, score: 99 };
const signIn = (email = owner) => setEducatorSession({ role: approved.get(email), email });

beforeEach((t) => {
  jar.clear();
  saved.clear();
  t.mock.property(process, "env", { EDUCATOR_SESSION_SECRET: "isolated-test", GOOGLE_CLIENT_ID: "web" });
});

test("registration and an unapproved Google token do not grant access, roles come from the allowlist", async (t) => {
  const profile = { email: "unknown@example.test", email_verified: true, sub: "g1" };
  const registration = { email: profile.email, role: "teacher", mobile: "1234567", fullName: "Sam" };
  assert.equal((await register(request(registration))).status, 200);
  assert.equal((await list()).status, 401);
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async ({ audience }) => {
    assert.equal(audience, "web");
    return { getPayload: () => profile };
  });
  const auth = () => login(request({ idToken: "mock-token", role: "teacher", email: owner }));
  assert.equal((await auth()).status, 403);
  profile.email = owner;
  profile.email_verified = false;
  assert.equal((await auth()).status, 401);
  profile.email_verified = true;
  assert.deepEqual((await (await auth()).json()).educator, { role: "parent", email: owner, name: "Sam" });
  const cookie = jar.get("educator_session");
  assert.equal(cookie.options.maxAge, 43200);
  assert.ok(!jar.has("kid_session"));
  assert.equal((await list()).status, 200);
  t.mock.method(db.educatorAllowlist, "findMany", async () => []);
  assert.equal((await list()).status, 401);
});

test("server expires signed educator sessions even when a device keeps the cookie", async (t) => {
  await signIn();
  const future = Date.now() + 43201000;
  t.mock.method(Date, "now", () => future);
  assert.equal((await create(request({}))).status, 401);
});

test("bank and manually selected tests are owned by the verified account", async (t) => {
  await signIn();
  const insert = t.mock.method(db.test, "create");
  assert.equal((await create(request({ count: 10 }))).status, 400);
  for (const questionIds of [undefined, bank.map((q) => q.id)]) {
    const created = await create(request({ creatorEmail: "spoof", count: 5, questionIds }));
    assert.equal(created.status, 200);
    assert.match((await created.json()).accessCode, /^\d{8}$/);
    assert.equal(insert.mock.calls.at(-1).arguments[0].data.creatorEmail, owner);
  }
});

test("AI-only mode uses every new batch, fill mode only generates missing items, provider errors preserve login", async (t) => {
  await signIn();
  const insert = t.mock.method(db.test, "create");
  const sizes = [];
  globalThis.educatorTest.generate = ({ prompt }) => {
    const size = Number(/Generate exactly (\d+)/.exec(prompt)[1]);
    sizes.push(size);
    return { text: JSON.stringify(Array.from({ length: size }, (_, i) => ({ ...bank[0], question: "New " + i }))) };
  };
  const generate = (count, forceGenerate) => create(request({ count, autoGenerate: true, forceGenerate }));
  assert.equal((await generate(98, true)).status, 429);
  assert.equal((await generate(23, true)).status, 200);
  const ids = insert.mock.calls[0].arguments[0].data.questionIds;
  assert.equal(ids.length, 23);
  assert.ok(ids.every((id) => id.startsWith("ai-")));
  assert.equal((await generate(8, false)).status, 200);
  assert.deepEqual(sizes, [20, 3, 3]);
  globalThis.educatorTest.generate = () => { throw Object.assign(new Error("provider"), { status: 401 }); };
  assert.equal((await generate(5, true)).status, 502);
  assert.equal((await list()).status, 200);
  globalThis.educatorTest.generate = () => ({ text: "" });
  assert.equal((await (await generate(5, true)).json()).fallbackUsed, true);
});

test("code lookup preserves order, hides creator and guest results, accepts existing web submissions", async () => {
  const response = await (await join(null, params("01234567"))).json();
  assert.equal(response.test.creatorEmail, undefined);
  for (const question of response.questions) {
    assert.equal(question.correctAnswer, undefined);
    assert.equal(question.explanation, undefined);
    assert.equal(question.explanationMode, undefined);
    assert.equal(question.optionA, "A");
    assert.equal(question.optionAMode, "text");
  }
  assert.deepEqual(response.questions.map((q) => q.id), ["q2", "q0"]);
  assert.equal((await join(null, params("1234567"))).status, 400);
  assert.equal((await join(null, params("12345678"))).status, 404);
  const web = await (await send({ name: "Alex", score: 100, answers: { q0: "A" } })).json();
  assert.equal(web.score, 0);
  assert.equal(web.review, undefined);
  assert.equal(saved.get("web").studentId, null);
  assert.equal((await report(null, params(web.id))).status, 401);
  jar.set("kid_session", { value: "alex" });
  assert.equal((await mine(null, params(web.id))).status, 404);
  assert.equal((await send({ ...attempt, studentId: "another" })).status, 401);
});

test("mobile scoring, retry and answer review are limited to the submitting student and test creator", async () => {
  jar.set("kid_session", { value: "alex" });
  assert.equal((await send({ ...attempt, answers: { q2: "D" } })).status, 409);
  assert.equal((await send({ ...attempt, answers: { q2: "Z", q0: null } })).status, 400);
  const first = await (await send(attempt)).json();
  assert.equal(first.score, 1);
  assert.equal(first.total, 2);
  assert.equal(first.review[0].correctAnswer, "C");
  assert.deepEqual(await (await send(attempt)).json(), first);
  assert.equal(saved.size, 1);
  assert.equal((await send({ ...attempt, answers: { q0: "C", q2: "C" } })).status, 409);
  assert.equal((await (await dashboard()).json()).tests.length, 1);
  assert.equal((await mine(null, params(first.id))).status, 200);
  jar.set("kid_session", { value: "other" });
  assert.equal((await mine(null, params(first.id))).status, 404);
  assert.deepEqual((await (await dashboard()).json()).tests, []);
  await signIn("teacher@example.test");
  assert.deepEqual((await (await list()).json()).tests, []);
  assert.equal((await detail(null, params(exam.id))).status, 404);
  assert.equal((await report(null, params(first.id))).status, 404);
  await signIn();
  assert.equal((await (await list()).json()).tests[0].submissions, 1);
  assert.equal((await (await detail(null, params(exam.id))).json()).submissions.length, 1);
  const result = await (await report(null, params(first.id))).json();
  assert.equal(result.review[0].explanation, "Reason 2");
  assert.deepEqual(result.answers, attempt.answers);
});
