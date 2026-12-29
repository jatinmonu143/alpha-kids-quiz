import { OAuth2Client } from "google-auth-library";
import { NextResponse } from "next/server";

const google = new OAuth2Client();

export async function verifyMobileGoogle(req) {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) {
    return NextResponse.json({ error: "Google sign-in is unavailable." }, { status: 503 });
  }
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return NextResponse.json({ error: "Expected JSON." }, { status: 415 });
  }
  const body = await req.json().catch(() => null);
  const idToken = body?.idToken;
  if (typeof idToken !== "string" || !idToken || idToken.length > 8192) {
    return NextResponse.json({ error: "Missing or invalid ID token." }, { status: 400 });
  }

  let profile;
  try {
    const ticket = await google.verifyIdToken({ idToken, audience });
    profile = ticket.getPayload();
  } catch {
    return NextResponse.json({ error: "Google sign-in could not be verified." }, { status: 401 });
  }
  if (!profile?.sub || !profile.email?.trim() || profile.email_verified !== true) {
    return NextResponse.json({ error: "A verified Google email is required." }, { status: 401 });
  }
  return { profile };
}
