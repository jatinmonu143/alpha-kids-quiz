import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { OAuth2Client } from "google-auth-library";

// Run real handlers and cookie/session logic with isolated database and Google boundaries.
const cookieJar = new Map();
const attempts = new Map();
const sessions = new Map();
const student = { id: "s1", email: "kid@example.test", name: "Ada", stars: 90, level: 1 };
let leaderboardWrites = 0;
const db = {
  $transaction: (work) => work(db),
  student: {
    findUnique: async () => student,
    upsert: async ({ where }) => {
      assert.equal(where.email, student.email);
      return student;
    },
    update: async ({ data }) => {
      if (data.stars) student.stars += data.stars.increment;
      if (data.level) student.level = data.level;
      return student;
    },
  },
  session: {
    create: async ({ data }) => sessions.set(data.token, data),
    findUnique: async ({ where }) => {
      const row = sessions.get(where.token);
      return row ? { ...row, student } : null;
    },
    deleteMany: async ({ where }) => sessions.delete(where.token),
  },
  question: {
    findMany: async ({ where }) => {
      if (where.subject !== "Math" || where.grade !== 4) return [];
      return where.id.in.filter((id) => ["q1", "q2"].includes(id))
        .map((id) => ({ id, correctAnswer: "B" }));
    },
  },
  testSubmission: { findMany: async () => [] },
  quizAttempt: {
    createMany: async ({ data: [row], skipDuplicates }) => {
      assert.equal(skipDuplicates, true);
      if (attempts.has(row.id)) return { count: 0 };
      attempts.set(row.id, row);
      return { count: 1 };
    },
    findUniqueOrThrow: async ({ where }) => attempts.get(where.id),
    create: async ({ data }) => attempts.set("web", data),
  },
  badge: { findMany: async () => [] },
  leaderboard: {
    create: async () => { leaderboardWrites++; },
    findMany: async () => [],
  },
};
globalThis.mobileTest = { db, cookieJar };
const stubs = {
  "next/headers": "export const cookies = () => ({ get: key => globalThis.mobileTest.cookieJar.get(key), set: (key,value,options) => globalThis.mobileTest.cookieJar.set(key,{value,options}) })",
  "@/lib/prisma": "export const prisma = globalThis.mobileTest.db",
  "@/lib/analytics-server": "export const trackServerEvent = async () => {}",
  "@/lib/ratelimit": "export const checkRateLimit = async () => ({allowed:true}), getClientIp = () => 'local'",
};

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (stubs[specifier]) return { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".js", import.meta.url).href, context);
    return next(specifier, context);
  },
});
const { POST: login } = await import("../src/app/api/auth/google/mobile/route.js");
const { GET: me } = await import("../src/app/api/auth/me/route.js");
const { POST: logout } = await import("../src/app/api/auth/logout/route.js");
const { POST: submit } = await import("../src/app/api/quiz/submit/route.js");
const { GET: today } = await import("../src/app/api/daily-challenge/today/route.js");
const { POST: daily } = await import("../src/app/api/daily-challenge/submit/route.js");
const { GET: passage } = await import("../src/app/api/comprehension/passage/route.js");
const { POST: reading } = await import("../src/app/api/comprehension/submit/route.js");
const { GET: rewards } = await import("../src/app/api/rewards/route.js");
const { dailyStats } = await import("../src/lib/gamification.js");
const { GET: dashboard } = await import("../src/app/api/dashboard/route.js");
const { GET: leaderboard } = await import("../src/app/api/leaderboard/route.js");
hooks.deregister();

const request = (body) => new Request("https://quiz.example.test/", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const quiz = {
  subject: "Math", grade: 4, attemptId: "a".repeat(32), score: 100,
  answers: [{ id: "q1", selected: "B" }, { id: "q2", selected: null }],
};

test("missing, rejected and unverified identities cannot start a session", async (t) => {
  t.mock.property(process, "env", { GOOGLE_CLIENT_ID: "web-client" });
  const verifier = t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => {
    throw new Error("Invalid token");
  });
  assert.equal((await login(request({ email: student.email }))).status, 400);
  assert.equal((await login(request({ idToken: "rejected" }))).status, 401);
  verifier.mock.mockImplementation(async () => ({
    getPayload: () => ({ sub: "1", email: student.email, email_verified: false }),
  }));
  assert.equal((await login(request({ idToken: "unverified" }))).status, 401);
  assert.equal(sessions.size, 0);
  assert.equal((await submit(request(quiz))).status, 401);
});

test("verified Google student, session restore, server scoring, retries and logout", async (t) => {
  t.mock.property(process, "env", { GOOGLE_CLIENT_ID: "web-client", NEXT_PUBLIC_QUIZ_TIMER_SECONDS: "30" });
  const verifier = t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({
    getPayload: () => ({ sub: "1", email: "Kid@example.test", email_verified: true, name: "Ada" }),
  }));
  const response = await login(request({ idToken: "from-sdk", email: "ignored@example.test" }));
  assert.equal(response.status, 200);
  assert.deepEqual(verifier.mock.calls[0].arguments, [{ audience: "web-client", idToken: "from-sdk" }]);
  assert.deepEqual((await response.json()).student, student);
  const cookie = cookieJar.get("kid_session");
  assert.equal(cookie.options.httpOnly, true);
  assert.equal(sessions.get(cookie.value).studentId, student.id);
  const profile = await (await me()).json();
  assert.deepEqual(profile.student, student);
  assert.equal(profile.quiz.seconds, 30);
  assert.equal(profile.googleClientId, "web-client");

  for (const invalid of [{grade: 5}, {attemptId:"bad"}, {answers:[]},
    {answers:[quiz.answers[0],quiz.answers[0]]}, {answers:[{id:"q1",selected:"X"}]}]) {
    assert.equal((await submit(request({ ...quiz, ...invalid }))).status, 400);
  }
  for (let i = 0; i < 2; i++) {
    const saved = await submit(request(quiz));
    const { ok, score, total, percent, starsEarned } = await saved.json();
    assert.deepEqual({ ok, score, total, percent, starsEarned }, { ok:true, score:1, total:2, percent:50, starsEarned:10 });
  }
  assert.equal(attempts.size, 1);
  assert.equal(student.stars, 100);
  assert.equal(student.level, 2);
  assert.equal(leaderboardWrites, 0);
  assert.equal((await logout()).status, 200);
  assert.equal(sessions.size, 0);
  assert.equal((await (await me()).json()).student, null);
  assert.equal((await submit(request(quiz))).status, 401);
});

test("legacy web quiz submission stays compatible", async () => {
  const result = await submit(request({ subject:"Math", name:"Student", score:4, total:5 }));
  assert.equal((await result.json()).percent, 80);
  assert.equal(attempts.get("web").studentId, null);
  assert.equal(leaderboardWrites, 1);
});

test("daily streaks use consecutive UTC days and compare percentages across grades", () => {
  const attempts = ["2026-03-01", "2026-03-01", "2026-02-28", "2026-02-25"]
    .map((date, i) => ({ date, score: 1, total: i + 2 }));
  assert.deepEqual(dailyStats(attempts, "2026-03-01"), { streak: 2, best: 50 });
  assert.deepEqual(dailyStats(attempts, "2026-03-02"), { streak: 2, best: 50 });
  assert.deepEqual(dailyStats(attempts, "2026-03-03"), { streak: 0, best: 50 });
  assert.deepEqual(dailyStats([], "2026-03-01"), { streak: 0, best: null });
});

test("reading, daily attempts and the rewards profile share one student", async (t) => {
  assert.equal((await rewards()).status, 401);
  assert.equal((await daily(request(quiz))).status, 401);
  assert.equal((await reading(request(quiz))).status, 401);
  const kid = { ...student, stars: 90, level: 1 };
  t.mock.method(db.session, "findUnique", async () => ({ student: kid, expiresAt: new Date(Date.now() + 60000) }));
  cookieJar.set("kid_session", { value: "reading" });
  t.mock.method(db.student, "update", async ({ data }) => {
    kid.stars += data.stars?.increment ?? 0;
    kid.level = data.level ?? kid.level;
    return kid;
  });
  const badges = ["Reading Hero", "Star Learner", "Math Wizard"].map((name, id) => ({ name, id, icon: "🏆" }));
  const owned = new Set();
  db.studentBadge = { createMany: async ({ data: [{ badgeId }] }) => {
    if (owned.has(badgeId)) return { count: 0 };
    owned.add(badgeId);
    return { count: 1 };
  } };
  t.mock.method(db.badge, "findMany", async ({ where }) => where ?
    badges.filter((b) => where.name.in.includes(b.name)) :
    badges.map((b) => ({ ...b, students: owned.has(b.id) ? [{}] : [] })));
  db.readingPassage = { findUnique: async () => ({
    id: "story", grade: 4, youtubeVideoId: "abc123def45",
    questions: [{ correctAnswer: "b", explanation: "A detail." }, { id: "other", correctAnswer: "A" }],
  }) };
  const detail = await (await passage(new Request("https://quiz.test/?id=story"))).json();
  assert.equal(detail.questions[0].id, "story_0");
  assert.equal(detail.questions[0].explanation, "A detail.");
  assert.equal(detail.passage.youtubeVideoId, "abc123def45");
  const body = { ...quiz, passageId: "story", answers: [{ id: "story_0", selected: "B" }, { id: "other", selected: "A" }] };
  assert.equal((await reading(request({ ...body, answers: [body.answers[0]] }))).status, 400);
  assert.equal((await reading(request({ ...body, grade: 8 }))).status, 400);
  const first = await (await reading(request(body))).json();
  assert.equal(first.starsEarned, 20);
  assert.equal(first.stars, 110);
  assert.equal(first.level, 2);
  assert.equal(first.newBadges.length, 2);
  assert.equal((await (await reading(request(body))).json()).replay, true);
  assert.equal(kid.stars, 110);
  const web = await reading(request({ passageId: "story", score: 2, answers: { story_0: "B" } }));
  assert.equal((await web.json()).score, 1);
  assert.equal(kid.stars, 120);

  const rows = ["q1", "q2", "q3"].map((id, i) => ({ id, grade: i === 2 ? 5 : 4, correctAnswer: "B" }));
  db.dailyChallenge = { findUnique: async () => ({ questionIds: rows.map((r) => r.id) }) };
  t.mock.method(db.question, "findMany", async ({ where }) =>
    rows.filter((r) => where.id.in.includes(r.id) && (!where.grade || r.grade === where.grade)));
  db.quizAttempt.findMany = async ({ where }) => Array.from(attempts.values())
    .filter((r) => r.studentId === where.studentId && r.mode === where.mode);
  db.quizAttempt.findFirst = async (args) => (await db.quizAttempt.findMany(args))[0];
  const initial = await (await today()).json();
  assert.equal(initial.attempted, false);
  const submitToday = (extra) => daily(request({ ...quiz, date: initial.date, ...extra }));
  assert.equal((await submitToday({ date: "2001-01-01" })).status, 409);
  assert.equal((await submitToday({ answers: [quiz.answers[0]] })).status, 400);
  assert.equal((await submitToday({ grade: 5 })).status, 400);
  assert.equal((await submitToday({ answers: [quiz.answers[0], quiz.answers[0]] })).status, 400);
  const completed = await (await submitToday()).json();
  assert.equal(completed.score, 1);
  assert.equal(completed.total, 2);
  assert.equal(completed.streak, 1);
  assert.equal(completed.best, 50);
  assert.equal((await (await submitToday()).json()).replay, true);
  assert.equal((await submitToday({ attemptId: "b".repeat(32) })).status, 409);
  assert.equal((await daily(request({ score: 5, total: 5, grade: 4 }))).status, 409);
  const repeat = await (await today()).json();
  assert.equal(repeat.attempted, true);
  assert.equal(repeat.prevScore, 1);
  assert.equal(repeat.prevTotal, 2);
  const profile = await (await rewards()).json();
  assert.equal(profile.stars, 130);
  assert.equal(profile.nextLevel, 300);
  assert.equal(profile.badges.filter((b) => b.earned).length, 2);
  assert.equal(profile.streak, 1);
});

test("dashboard restricts history to the session and issues certificates only for eligible quizzes", async (t) => {
  cookieJar.clear();
  assert.equal((await dashboard()).status, 401);
  const kid = { ...student, id: "history", name: "Leela" };
  cookieJar.set("kid_session", { value: "history" });
  t.mock.method(db.session, "findUnique", async () => ({ student: kid, expiresAt: new Date(Date.now() + 60000) }));
  const date = "2025-11-29";
  const createdAt = new Date(date);
  const attempt = { name: "Lee", mode: "quiz", subject: "Math", score: 4, total: 5, date, createdAt };
  t.mock.method(db.badge, "findMany", async ({ select }) => {
    assert.deepEqual(select.students.where, { studentId: kid.id });
    return [{ name: "Math Wizard", icon: "🏆", rule: "80%", students: [{ createdAt }] }];
  });
  const findMany = async ({ where, take, orderBy }) => {
    assert.equal(where.studentId, kid.id);
    if (where.mode === "daily") return [];
    assert.deepEqual(orderBy, { createdAt: "desc" });
    assert.equal(take, 20);
    return [attempt, { ...attempt, score: 3 }, { ...attempt, mode: "daily" },
      { ...attempt, mode: "comprehension" }, { ...attempt, total: 0 }];
  };
  t.mock.property(db, "quizAttempt", { ...db.quizAttempt, findMany });
  const response = await dashboard();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const result = await response.json();
  assert.equal(result.email, undefined);
  assert.equal(result.name, kid.name);
  assert.equal(result.badges[0].earnedAt, createdAt.toISOString());
  assert.deepEqual(result.attempts[0].certificate, { name: "Lee", subject: "Math", percent: 80, date });
  assert.ok(result.attempts.slice(1).every((a) => a.certificate === null));
});

test("quiz submission and retries retain the saved certificate fields", async (t) => {
  const kid = { ...student, id: "certificate", stars: 0 };
  cookieJar.set("kid_session", { value: "certificate" });
  t.mock.method(db.session, "findUnique", async () => ({ student: kid, expiresAt: new Date(Date.now() + 60000) }));
  t.mock.method(db.student, "update", async () => kid);
  const body = { ...quiz, answers: [{ id: "q1", selected: "B" }] };
  const first = await (await submit(request(body))).json();
  assert.deepEqual(first.certificate, { name: kid.name, subject: "Math", percent: 100, date: new Date().toISOString().slice(0, 10) });
  kid.name = "Changed";
  const replay = await (await submit(request(body))).json();
  assert.deepEqual(replay.certificate, first.certificate);
  const low = await (await submit(request({ ...quiz, attemptId: "c".repeat(32) }))).json();
  assert.equal(low.certificate, null);
});

test("leaderboard is public, limited to 20 and keeps the web tie-breaker", async (t) => {
  cookieJar.clear();
  const row = { studentName: "Ava", subject: "Math", score: 100, createdAt: "2026-11-20T15:45:00Z" };
  t.mock.method(db.leaderboard, "findMany", async ({ take, orderBy }) => {
    assert.equal(take, 20);
    assert.deepEqual(orderBy, [{ score: "desc" }, { createdAt: "desc" }]);
    return [{ ...row, id: "internal" }];
  });
  const result = await (await leaderboard()).json();
  assert.match(result.scores[0].studentName, /^[A-Za-z]+ [0-9]{3}$/);
  assert.deepEqual(result.scores, [{ ...row, studentName: result.scores[0].studentName }]);
  assert.equal(JSON.stringify(result).includes("Ava"), false);
  assert.deepEqual(await (await leaderboard()).json(), result);
  row.subject = "Private name";
  assert.equal((await (await leaderboard()).json()).scores[0].subject, "Quiz");
});
