import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { unsafeText } from "../src/lib/content-safety.js";

const context = globalThis.childSafetyTest = { db: {}, cookies: new Map() };
const db = context.db;
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (id === "@/lib/prisma") return { shortCircuit: true,
      url: "data:text/javascript,export const prisma=globalThis.childSafetyTest.db" };
    if (id === "next/headers") return { shortCircuit: true,
      url: "data:text/javascript,export const cookies=()=>globalThis.childSafetyTest.cookies" };
    if (id.startsWith("@/")) return next(new URL("../src/" + id.slice(2) + ".js", import.meta.url).href, ctx);
    return next(id, ctx);
  },
});
const api = async path => import("../src/app/api/" + path + "/route.js");
const mail = await api("auth/email");
const profile = await api("auth/profile");
const family = await api("educator/children");
const guardians = await api("admin/guardians");
const content = await api("content-report");
const review = await api("admin/review");
const { setAdminSession, hashPassword } = await import("../src/lib/auth.js");
const { testList, testQuestions } = await import("../src/lib/tests.js");
hooks.deregister();

const request = body => new Request("https://example.test/api", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const email = "guardian@example.test";
let codes;
let messages;
beforeEach(t => {
  t.mock.property(process, "env", {
    ADMIN_USERNAME: "example", ADMIN_PASSWORD: "fixture", ADMIN_SESSION_SECRET: "admin-secret",
    EDUCATOR_SESSION_SECRET: "other-secret", RESEND_API_KEY: "test", AUTH_EMAIL_FROM: "local@example.test",
  });
  context.cookies.clear();
  codes = new Map();
  messages = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://api.resend.com/emails");
    messages.push(JSON.parse(opts.body));
    return Response.json({ id: "stub" });
  });
  db.$transaction = fn => fn(db);
  db.accountToken = {
    create: async ({ data }) => codes.set(data.digest, data),
    findUnique: async ({ where }) => codes.get(where.digest),
    deleteMany: async ({ where }) => {
      const entry = codes.get(where.digest);
      if (!entry || (where.purpose && entry.purpose !== where.purpose) ||
          (where.email && entry.email !== where.email) ||
          (where.expiresAt?.gt && entry.expiresAt <= where.expiresAt.gt)) return { count: 0 };
      codes.delete(where.digest);
      return { count: 1 };
    },
  };
  db.educatorAllowlist = {
    findMany: async () => [{ kind: "email", role: "parent" }],
    findFirst: async () => null,
  };
});

async function login() {
  const input = { purpose: "login", email };
  const sent = await mail.POST(request(input));
  assert.deepEqual(await sent.json(), { ok: true });
  const code = messages.at(-1).text.match(/\b\d{8}\b/)[0];
  assert.equal((await mail.POST(request({ ...input, code, purpose: "delete" }))).status, 401);
  const confirm = () => mail.POST(request({ ...input, code }));
  assert.equal((await confirm()).status, 200);
  assert.equal((await confirm()).status, 401);
  context.cookies.set("educator_session", { value: context.cookies.get("educator_session") });
}

test("mail is fail-closed and sign-in codes are single-use and bound to their purpose", async () => {
  await login();
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].to, [email]);
  delete process.env.RESEND_API_KEY;
  assert.equal((await mail.POST(request({ email, purpose: "delete" }))).status, 503);
  assert.equal(messages.length, 1);
});

test("parent role alone does not authorize profile creation and consent is versioned", async () => {
  await login();
  const body = { action: "create", consent: true, policy: "family-v1" };
  assert.equal((await family.POST(request(body))).status, 403);
  assert.equal((await guardians.POST(request({}))).status, 401);
  db.educatorAllowlist.findFirst = async () => ({ id: "verified" });
  assert.equal((await family.POST(request({ ...body, policy: "expired" }))).status, 400);
  assert.equal((await family.POST(request({ ...body, consent: false }))).status, 400);
  let saved;
  db.student = {
    count: async () => 0,
    create: async ({ data }) => {
      saved = data;
      return { id: "child", name: data.name, profileCode: data.profileCode };
    },
  };
  const result = await (await family.POST(request({ ...body, parentEmail: "other@example.test", name: "private" }))).json();
  assert.equal(saved.parentEmail, email);
  assert.match(saved.email, /@child\.invalid$/);
  assert.match(result.child.profileCode, /^\d{10}$/);
  assert.match(result.pin, /^\d{6}$/);
  assert.notEqual(saved.password, result.pin);
  assert.notEqual(saved.name, "private");
  db.student.deleteMany = async ({ where }) => {
    assert.deepEqual(where, { id: "other", parentEmail: email });
    return { count: 0 };
  };
  assert.equal((await family.POST(request({ action: "remove", id: "other", confirmation: "DELETE" }))).status, 404);
  db.educatorAllowlist.findMany = async () => [{ kind: "email", role: "teacher" }];
  assert.equal((await family.GET()).status, 403);
});

test("PIN lockout blocks a correct PIN during the cooldown", async () => {
  const child = { id: "id", parentEmail: email, profileCode: "1234567890", password: await hashPassword("123456"),
    consentAt: new Date(), consentPolicy: "family-v1", pinFailures: 4 };
  db.student = {
    findUnique: async () => child,
    updateMany: async ({ where, data }) => {
      if (data.pinFailures.increment) child.pinFailures += data.pinFailures.increment;
      else {
        assert.equal(where.pinFailures.gte, 5);
        assert.equal(child.pinFailures, 5);
        Object.assign(child, data);
      }
      return { count: 1 };
    },
  };
  for (const pin of ["111111", "123456"]) {
    const res = await profile.POST(request({ profileCode: child.profileCode, pin }));
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { code: "PROFILE_LOGIN" });
    assert.ok(child.lockedUntil > new Date());
  }
});

test("reports discard personal input and stale approval cannot publish changed content", async () => {
  const input = { id: "q1", kind: "question", reason: "unsafe" };
  assert.equal((await content.POST(request({ ...input, email }))).status, 400);
  let fields;
  db.question = { updateMany: async ({ data }) => { fields = data; return { count: 1 }; }, findFirst: async () => null };
  assert.equal((await content.POST(request(input))).status, 200);
  assert.deepEqual(fields, { reports: { push: "unsafe" }, revision: { increment: 1 } });
  const approve = () => review.POST(request({ kind: "question", id: "q1", revision: 1, state: "approved" }));
  assert.equal((await approve()).status, 401);
  await setAdminSession();
  context.cookies.set("admin_session", { value: context.cookies.get("admin_session") });
  assert.equal((await approve()).status, 409);
  db.question.findFirst = async () => ({ question: "contact " + email });
  assert.equal((await approve()).status, 400);
  assert.equal(unsafeText({ passage: "Visit https://example.test" }), true);
  assert.equal(unsafeText({ question: "What is 5 + 6?" }), false);
});

test("suspending a guardian revokes only sessions for their family", async () => {
  await setAdminSession();
  context.cookies.set("admin_session", { value: context.cookies.get("admin_session") });
  const input = { id: "rule", email, verified: true };
  assert.equal((await guardians.POST(request(input))).status, 400);
  let revocations = 0;
  db.educatorAllowlist.updateMany = async ({ where, data }) => {
    assert.deepEqual(where, { id: input.id, value: email, active: true, role: "parent", kind: "email" });
    assert.equal(data.guardianVerifiedAt, null);
    return { count: 1 };
  };
  db.session = { deleteMany: async ({ where }) => {
    assert.deepEqual(where, { student: { parentEmail: email } });
    revocations++;
  } };
  assert.equal((await guardians.POST(request({ ...input, verified: false }))).status, 200);
  assert.equal(revocations, 1);
});

test("test listings and student play agree about questions still awaiting review", async () => {
  const tests = [
    { id: "ready", questionIds: ["1"], _count: { submissions: 0 } },
    { id: "pending", questionIds: ["1", "2"], _count: { submissions: 0 } },
  ];
  const rows = [{ id: "1", reviewState: "approved" }, { id: "2", reviewState: "pending" }];
  db.question = { findMany: async ({ where }) => {
    assert.equal(where.reviewState, "approved");
    assert.deepEqual(where.id.in, ["1", "2"]);
    return rows.filter(q => q.reviewState === where.reviewState);
  } };
  assert.deepEqual((await testList(tests)).map(t => t.pendingReview), [false, true]);
  assert.deepEqual((await testQuestions(tests[1], { forPlay: true })).map(q => q.id), ["1"]);
  rows[1].reviewState = "approved";
  assert.deepEqual((await testList(tests)).map(t => t.pendingReview), [false, false]);
});
