import { DELETE_COOKIE, DELETE_TTL, issueAccountToken } from "@/lib/account-tokens";
import { NextResponse } from "next/server";
import { consumeGoogleVerifier, googleOAuthUrls } from "@/lib/google-oauth";
import { signInGoogleStudent } from "@/lib/student-google";

export async function GET(req) {
  const { baseUrl, redirectUri } = googleOAuthUrls(req, "student");
  const state = new URL(req.url).searchParams.get("state") || "";
  const deleting = state.startsWith("delete.");
  const failure = (error) => NextResponse.redirect(deleting
    ? `${baseUrl}/delete-account?error=verification`
    : `${baseUrl}/login?error=${encodeURIComponent(error)}`);
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: "Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET" },
        { status: 500 }
      );
    }

    const url = new URL(req.url);
    const code = url.searchParams.get("code") || "";
    const error = url.searchParams.get("error");
    if (error) return failure("cancelled");
    if (!code || !state) return failure("missing_code");

    const verifier = await consumeGoogleVerifier("student", state);
    if (!verifier) {
      return failure("invalid_state");
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
    const tokenText = await tokenRes.text();
    let token = {};
    try {
      token = tokenText ? JSON.parse(tokenText) : {};
    } catch (_) {
      token = { error: tokenText };
    }
    if (!tokenRes.ok) {
      return failure("token_exchange_failed");
    }

    const accessToken = String(token?.access_token || "");
    if (!accessToken) return failure("missing_access_token");

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const profileText = await profileRes.text();
    let profile = {};
    try {
      profile = profileText ? JSON.parse(profileText) : {};
    } catch (_) {
      profile = { error: profileText };
    }
    if (!profileRes.ok) {
      return failure("profile_fetch_failed");
    }

    if (!profile?.email?.trim() || profile.email_verified !== true) {
      return failure("missing_email");
    }
    // The state (including its intent) was checked against the HttpOnly cookie.
    // Verification neither creates an account nor deletes anything on GET.
    if (deleting) {
      const token = await issueAccountToken(profile.email, "delete", DELETE_TTL);
      const response = NextResponse.redirect(`${baseUrl}/delete-account`);
      response.headers.set("Cache-Control", "private, no-store");
      response.cookies.set(DELETE_COOKIE, token, {
        path: "/", httpOnly: true, sameSite: "lax",
        secure: process.env.NODE_ENV === "production", maxAge: DELETE_TTL,
      });
      return response;
    }
    await signInGoogleStudent(profile);
    return NextResponse.redirect(`${baseUrl}/`);
  } catch (_) {
    return failure("server_error");
  }
}
