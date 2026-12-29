import { makeTokenStore } from "./account-token-store.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { test, beforeEach } from "node:test";
import { OAuth2Client } from "google-auth-library";

const origin = "https://quiz.example.test";
const jar = new Map();
const students = new Map();
const sessions = new Map();
const rules = new Map([["teacher@example.test", "teacher"], ["parent@example.test", "parent"]]);
const db = {
  $transaction: (fn) => fn(db),
  accountToken: makeTokenStore(),
  educatorRegistration: null,
  educatorDailyUsage: null,
  test: null,
  student: {
    findUnique: async ({ where }) => students.get(where.email),
    delete: async ({ where }) => {
      const student = [...students.values()].find(s => s.id === where.id);
      students.delete(student.email);
      for (const [key, value] of sessions) if (value.studentId === student.id) sessions.delete(key);
    },
    upsert: async ({ create }) => {
      const student = { ...create, id: "s1", stars: 0, level: 1 };
      students.set(create.email, student);
      return student;
    },
  },
  session: {
    create: async ({ data }) => sessions.set(data.token, data),
    findUnique: async ({ where }) => {
      const record = sessions.get(where.token);
      return record && { ...record, student: [...students.values()].find(s => s.id === record.studentId) };
    },
    deleteMany: async ({ where }) => sessions.delete(where.token),
  },
  educatorAllowlist: {
    findMany: async ({ where }) => {
      const role = rules.get(where.OR[0].value);
      return role ? [{ role, kind: "email" }] : [];
    },
    count: async () => rules.size,
    findFirst: async () => null,
  },
};
globalThis.loginFixture = { jar, db };
const stubs = {
  "next/headers": "const jar = globalThis.loginFixture.jar; export const cookies = () => ({get:k=>jar.get(k),set:(k,value,options)=>jar.set(k,{value,options}),delete:k=>jar.delete(k)})",
  "@/lib/prisma": "export const prisma = globalThis.loginFixture.db",
  "@/lib/analytics-server": "export const trackServerEvent = async () => {}",
};
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (stubs[specifier]) return { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".js", import.meta.url).href, context);
    return next(specifier, context);
  },
});
const endpoints = {};
for (const prefix of ["auth", "educator"]) {
  const route = (path) => import("../src/app/api/" + prefix + "/" + path + "/route.js");
  endpoints[prefix] = {
    start: (await route("google/start")).GET,
    callback: (await route("google/callback")).GET,
    login: (await route("google/mobile")).POST,
    me: (await route("me")).GET,
    logout: (await route("logout")).POST,
  };
}
const { DELETE: remove, POST: cancelDeletion } = await import("../src/app/api/account/route.js");
const { POST: verify } = await import("../src/app/api/account/verify/route.js");
const { tokenDigest, issueAccountToken } = await import("../src/lib/account-tokens.js");
hooks.deregister();

beforeEach((t) => {
  jar.clear();
  db.accountToken = makeTokenStore();
  students.clear();
  sessions.clear();
  t.mock.property(process, "env", {
    NEXT_PUBLIC_SITE_URL: origin, NODE_ENV: "production", GOOGLE_CLIENT_ID: "web-client",
    GOOGLE_CLIENT_SECRET: "test-only", EDUCATOR_SESSION_SECRET: "only-for-tests",
  });
});

async function begin(prefix, query = "") {
  const callback = origin + "/api/" + prefix + "/google/callback";
  const response = await endpoints[prefix].start(new Request(origin + "/api/" + prefix + "/google/start" + query));
  for (const item of response.cookies.getAll()) {
    assert.ok(item.secure && item.httpOnly);
    jar.set(item.name, item);
  }
  const url = new URL(response.headers.get("location"));
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("client_id"), "web-client");
  assert.equal(url.searchParams.get("redirect_uri"), callback);
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  const cookie = (prefix === "auth" ? "" : "educator_") + "google_oauth_";
  const state = url.searchParams.get("state");
  assert.ok(state && state === jar.get(cookie + "state").value);
  const verifier = jar.get(cookie + "verifier").value;
  assert.equal(url.searchParams.get("code_challenge"), createHash("sha256").update(verifier).digest("base64url"));
  return { callback, verifier, request: () => new Request(callback + "?code=test-code&state=" + state) };
}

function google(t, flow, profile) {
  return t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "https://oauth2.googleapis.com/token") {
      assert.equal(init.body.get("redirect_uri"), flow.callback);
      assert.equal(init.body.get("code_verifier"), flow.verifier);
      assert.equal(init.body.get("code"), "test-code");
      return Response.json({ access_token: "test-only" });
    }
    assert.equal(url, "https://openidconnect.googleapis.com/v1/userinfo");
    assert.equal(init.headers.Authorization, "Bearer test-only");
    return Response.json(profile);
  });
}

for (const role of ["student", "teacher", "parent"]) {
  const student = role === "student";
  const prefix = student ? "auth" : "educator";
  const api = endpoints[prefix];
  const key = student ? "student" : "educator";
  const cookie = student ? "kid_session" : "educator_session";
  const email = role + "@example.test";
  const profile = { email, email_verified: true, name: "Test", sub: "google-test-" + role };
  for (const mode of ["web", "mobile"]) {
    test(mode + " Google login, session and logout for " + role, async (t) => {
      if (mode === "web") {
        const flow = await begin(prefix);
        const provider = google(t, flow, profile);
        const response = await api.callback(flow.request());
        assert.equal(response.headers.get("location"), origin + (student ? "/" : "/educator"));
        assert.equal(provider.mock.callCount(), 2);
        const replay = await api.callback(flow.request());
        assert.equal(new URL(replay.headers.get("location")).searchParams.get("error"), "invalid_state");
        assert.equal(provider.mock.callCount(), 2);
      } else {
        t.mock.method(OAuth2Client.prototype, "verifyIdToken", async ({ audience, idToken }) => {
          assert.equal(audience, "web-client");
          assert.equal(idToken, "from-test-sdk");
          return { getPayload: () => profile };
        });
        const result = await api.login(new Request(origin + "/api/" + prefix + "/google/mobile", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ idToken: "from-test-sdk", role: "other", email: "ignored@example.test" }),
        }));
        assert.equal(result.status, 200);
      }
      const account = (await (await api.me()).json())[key];
      assert.equal(account.email, email);
      if (!student) assert.equal(account.role, role);
      assert.equal(jar.get(cookie).options.secure, true);
      assert.equal(jar.get(cookie).options.httpOnly, true);
      assert.equal(jar.has(student ? "educator_session" : "kid_session"), false);
      await api.logout();
      assert.equal((await (await api.me()).json())[key], null);
    });
  }
}

for (const prefix of ["auth", "educator"]) {
  test(prefix + " web callback rejects an unverified email", async (t) => {
    const flow = await begin(prefix);
    google(t, flow, { email: "teacher@example.test", email_verified: false });
    const response = await endpoints[prefix].callback(flow.request());
    assert.equal(new URL(response.headers.get("location")).searchParams.get("error"), "missing_email");
    assert.equal(jar.has("kid_session") || jar.has("educator_session"), false);
    assert.equal(students.size, 0);
  });
}
test("Google web sign-in denies unapproved educator accounts", async (t) => {
  const flow = await begin("educator");
  google(t, flow, { email: "unapproved@example.test", email_verified: true });
  const response = await endpoints.educator.callback(flow.request());
  assert.equal(new URL(response.headers.get("location")).searchParams.get("error"), "unauthorized");
  assert.equal(jar.has("educator_session"), false);
});

const email = "student@example.test";
function deletion(body = {}, headers = {}) {
  return remove(new Request(origin + "/api/account", {
    method: "DELETE", headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ scope: "student", email, confirmation: "DELETE", ...body }),
  }));
}

test("web deletion verifies without creating a profile and binds the confirmation to that address", async (t) => {
  const flow = await begin("auth", "?purpose=delete");
  google(t, flow, { email, email_verified: true });
  const result = await endpoints.auth.callback(flow.request());
  assert.equal(result.headers.get("location"), origin + "/delete-account");
  assert.equal(students.size, 0);
  assert.equal(jar.has("kid_session"), false);
  const cookie = result.cookies.get("account_delete");
  assert.ok(cookie.secure && cookie.httpOnly && cookie.maxAge === 300);
  jar.set(cookie.name, cookie);
  students.set(email, { id: "mine", email });
  students.set("other@example.test", { id: "another" });
  assert.equal((await deletion({ email: "other@example.test" })).status, 401);
  assert.equal((await deletion({ confirmation: "" })).status, 400);
  assert.equal((await deletion({ scope: "admin" })).status, 400);
  assert.equal((await deletion({}, { origin: "https://different.example.test" })).status, 403);
  assert.equal((await deletion({}, { "content-type": "text/plain" })).status, 415);
  assert.equal(students.size, 2);
  assert.equal((await (await deletion()).json()).found, true);
  assert.equal(students.has(email), false);
  assert.equal(students.has("other@example.test"), true);
  jar.set(cookie.name, cookie);
  assert.equal((await deletion()).status, 401);
});

test("mobile deletion rejects expired, wrong-purpose and replayed grants and leaves other sessions alone", async (t) => {
  const profile = { sub: "google-id", email, email_verified: false };
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({ getPayload: () => profile }));
  const request = () => verify(new Request(origin + "/api/account/verify", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: "mock", email: "ignored@example.test" }),
  }));
  assert.equal((await request()).status, 401);
  profile.email_verified = true;
  const grant = await (await request()).json();
  assert.equal(grant.email, email);
  const use = (token) => deletion({}, { authorization: "Bearer " + token });
  const record = await db.accountToken.findUnique({ where: { digest: tokenDigest(grant.token) } });
  record.expiresAt = new Date(0);
  assert.equal((await use(grant.token)).status, 401);
  assert.equal((await use(await issueAccountToken(email, "teacher", 30))).status, 401);
  students.set(email, { id: "mine", email });
  sessions.set("mine", { studentId: "mine" });
  sessions.set("other", { studentId: "another" });
  const { token } = await (await request()).json();
  assert.equal((await (await use(token)).json()).studentId, "mine");
  assert.deepEqual([...sessions.keys()], ["other"]);
  assert.equal((await use(token)).status, 401);
});

test("removing an educator revokes all devices, preserves the student, domain rules and other learners' reports", async (t) => {
  const owner = "teacher@example.test";
  students.set(owner, { email: owner, id: "same-person" });
  const grant = await issueAccountToken(owner, "delete", 300);
  const handles = await Promise.all(["parent", "teacher"].map(role => issueAccountToken(owner, role, 600)));
  const other = await issueAccountToken(email, "teacher", 600);
  const deleted = [];
  const personal = { deleteMany: async ({ where }) => {
    deleted.push(where);
    return { count: 1 };
  } };
  for (const name of ["educatorRegistration", "educatorDailyUsage", "educatorAllowlist"]) {
    t.mock.property(db, name, personal);
  }
  t.mock.property(db, "student", { ...db.student, deleteMany: async ({ where }) => {
    assert.deepEqual(where, { parentEmail: owner });
    return { count: 0 };
  } });
  const renamed = [];
  t.mock.property(db, "test", { updateMany: async (args) => {
    renamed.push(args);
    return { count: 1 };
  } });
  const response = await deletion({ scope: "educator", email: owner }, { authorization: "Bearer " + grant });
  assert.equal(response.status, 200);
  assert.deepEqual(deleted, [{ email: owner }, { email: owner }, { kind: "email", value: owner }]);
  assert.deepEqual(renamed, [{ where: { creatorEmail: owner }, data: { creatorEmail: null, title: "Class test" } }]);
  assert.equal(students.size, 1);
  for (const handle of handles) assert.equal(await db.accountToken.findUnique({ where: { digest: tokenDigest(handle) } }), undefined);
  assert.ok(await db.accountToken.findUnique({ where: { digest: tokenDigest(other) } }));
});

test("cancelling web deletion revokes the grant without logging out the student", async () => {
  const token = await issueAccountToken(email, "delete", 300);
  jar.set("kid_session", { value: "active" });
  jar.set("account_delete", { value: token });
  students.set(email, { id: "mine", email });
  const cancelled = await cancelDeletion(new Request(origin + "/api/account", {
    method: "POST", headers: { "x-cancel-deletion": "1" },
  }));
  assert.equal(cancelled.status, 200);
  assert.equal(jar.has("account_delete"), false);
  assert.equal(jar.get("kid_session").value, "active");
  assert.equal((await deletion({}, { authorization: "Bearer " + token })).status, 401);
  assert.equal(students.size, 1);
});

test("educator sign-in fails closed instead of signing with the admin password", async () => {
  process.env.ADMIN_PASSWORD = "admin-test";
  delete process.env.EDUCATOR_SESSION_SECRET;
  assert.equal((await endpoints.educator.login(new Request(origin))).status, 503);
  assert.equal(jar.has("educator_session"), false);
});
