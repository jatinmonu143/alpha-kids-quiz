import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";
import { trackServerEvent } from "@/lib/analytics-server";

const flows = {
  student: {
    path: "/api/auth/google",
    stateCookie: "google_oauth_state",
    verifierCookie: "google_oauth_verifier",
    event: ANALYTICS_EVENTS.STUDENT_LOGIN_STARTED,
  },
  educator: {
    path: "/api/educator/google",
    stateCookie: "educator_google_oauth_state",
    verifierCookie: "educator_google_oauth_verifier",
    event: ANALYTICS_EVENTS.EDUCATOR_LOGIN_STARTED,
  },
};

export function googleOAuthUrls(req, role) {
  const requestUrl = new URL(req.url);
  const host = req.headers.get("host")?.toLowerCase() || requestUrl.host;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  // Next can normalize 127.0.0.1 to localhost. Keep the browser's actual loopback host.
  const local = process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const site = local
    ? new URL(`${requestUrl.protocol}//${host}`)
    : new URL(siteUrl || req.url);
  const { path } = flows[role];
  return {
    baseUrl: site.origin,
    redirectUri: `${site.origin}${path}/callback`,
    // Host-only cookies must be issued on the host that will receive Google's callback.
    startRedirect: siteUrl && host !== site.host ? `${site.origin}${path}/start` : null,
  };
}

export async function startGoogleLogin(req, role) {
  const { startRedirect, redirectUri } = googleOAuthUrls(req, role);
  const deleting = role === "student" && new URL(req.url).searchParams.get("purpose") === "delete";
  if (startRedirect) return NextResponse.redirect(startRedirect + (deleting ? "?purpose=delete" : ""));

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json({ error: "Missing GOOGLE_CLIENT_ID" }, { status: 500 });
  }

  const state = (deleting ? "delete." : "") + randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });

  const response = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  response.headers.set("Cache-Control", "no-store");
  const options = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 10,
  };
  const { stateCookie, verifierCookie, event } = flows[role];
  response.cookies.set(stateCookie, state, options);
  response.cookies.set(verifierCookie, verifier, options);
  if (!deleting) await trackServerEvent(event, { provider: "google" });
  return response;
}

export async function consumeGoogleVerifier(role, state) {
  const { stateCookie, verifierCookie } = flows[role];
  const store = await cookies();
  const verifier = store.get(verifierCookie)?.value;
  // A stale callback must not clear a newer sign-in attempt.
  if (!state || state !== store.get(stateCookie)?.value || !verifier) return null;

  store.delete(stateCookie);
  store.delete(verifierCookie);
  return verifier;
}
