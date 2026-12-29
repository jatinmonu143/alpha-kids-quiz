import { NextResponse } from "next/server";
import { consumeGoogleVerifier, googleOAuthUrls } from "@/lib/google-oauth";
import {
  getEducatorRoleForEmail,
  isEducatorAllowlistConfigured,
  setEducatorSession,
} from "@/lib/auth";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function GET(req) {
  const { baseUrl, redirectUri } = googleOAuthUrls(req, "educator");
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
    const state = url.searchParams.get("state") || "";
    const error = url.searchParams.get("error");
    if (error)
      return NextResponse.redirect(`${baseUrl}/educator/login?error=${encodeURIComponent(error)}`);
    if (!code || !state)
      return NextResponse.redirect(`${baseUrl}/educator/login?error=missing_code`);

    const verifier = await consumeGoogleVerifier("educator", state);
    if (!verifier) {
      return NextResponse.redirect(`${baseUrl}/educator/login?error=invalid_state`);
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
      return NextResponse.redirect(
        `${baseUrl}/educator/login?error=${encodeURIComponent(
          token?.error_description || "token_exchange_failed"
        )}`
      );
    }

    const accessToken = String(token?.access_token || "");
    if (!accessToken)
      return NextResponse.redirect(`${baseUrl}/educator/login?error=missing_access_token`);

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
      return NextResponse.redirect(`${baseUrl}/educator/login?error=profile_fetch_failed`);
    }

    const email = String(profile?.email || "").trim().toLowerCase();
    if (!email || profile.email_verified !== true) return NextResponse.redirect(`${baseUrl}/educator/login?error=missing_email`);

    let role = null;
    try {
      role = await getEducatorRoleForEmail(email);
    } catch (_) {
      return NextResponse.redirect(`${baseUrl}/educator/login?error=allowlist_db_missing`);
    }
    if (!role) {
      const configured = await isEducatorAllowlistConfigured();
      const code = configured ? "unauthorized" : "allowlist_missing";
      return NextResponse.redirect(`${baseUrl}/educator/login?error=${code}`);
    }

    await setEducatorSession({ role, email });
    await trackServerEvent(ANALYTICS_EVENTS.EDUCATOR_LOGIN_SUCCESS, {
      provider: "google",
      role,
    });
    return NextResponse.redirect(`${baseUrl}/educator`);
  } catch (_) {
    return NextResponse.redirect(`${baseUrl}/educator/login?error=server_error`);
  }
}
