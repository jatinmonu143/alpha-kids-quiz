import { NextResponse } from "next/server";
import { signInGoogleStudent } from "@/lib/student-google";
import { verifyMobileGoogle } from "@/lib/google-mobile";

export async function POST(req) {
  const verified = await verifyMobileGoogle(req);
  if (!verified.profile) return verified;
  const { profile } = verified;
  try {
    const student = await signInGoogleStudent(profile);
    return NextResponse.json({ student }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to start the student session." }, { status: 500 });
  }
}
