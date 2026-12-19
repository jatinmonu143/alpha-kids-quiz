import { NextResponse } from "next/server";
import { consumeGoogleVerifier, googleOAuthUrls } from "@/lib/google-oauth";
import { prisma } from "@/lib/prisma";
import { setStudentSession } from "@/lib/auth";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function GET(req) {
  const { baseUrl, redirectUri } = googleOAuthUrls(req, "student");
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
    if (error) return NextResponse.redirect(`${baseUrl}/login?error=${encodeURIComponent(error)}`);
    if (!code || !state) return NextResponse.redirect(`${baseUrl}/login?error=missing_code`);

    const verifier = await consumeGoogleVerifier("student", state);
    if (!verifier) {
      return NextResponse.redirect(`${baseUrl}/login?error=invalid_state`);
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
        `${baseUrl}/login?error=${encodeURIComponent(token?.error_description || "token_exchange_failed")}`
      );
    }

    const accessToken = String(token?.access_token || "");
    if (!accessToken) return NextResponse.redirect(`${baseUrl}/login?error=missing_access_token`);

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
      return NextResponse.redirect(`${baseUrl}/login?error=profile_fetch_failed`);
    }

    const email = String(profile?.email || "").trim().toLowerCase();
    const name = String(profile?.name || profile?.given_name || "Student").trim().slice(0, 60);
    if (!email) return NextResponse.redirect(`${baseUrl}/login?error=missing_email`);

    const existingStudent = await prisma.student.findUnique({
      where: { email },
      select: { id: true },
    });

    const student = await prisma.student.upsert({
      where: { email },
      update: { name },
      create: { email, name, password: null },
    });

    await setStudentSession(student.id);
    await trackServerEvent(ANALYTICS_EVENTS.STUDENT_LOGIN_SUCCESS, {
      provider: "google",
      is_new_account: !existingStudent,
    });
    return NextResponse.redirect(`${baseUrl}/`);
  } catch (_) {
    return NextResponse.redirect(`${baseUrl}/login?error=server_error`);
  }
}
