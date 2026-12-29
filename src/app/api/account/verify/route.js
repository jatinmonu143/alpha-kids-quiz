import { NextResponse } from "next/server";
import { verifyMobileGoogle } from "@/lib/google-mobile";
import { DELETE_TTL, issueAccountToken } from "@/lib/account-tokens";

// A separate exchange allows someone with a pending registration to remove it
// without first obtaining educator access or creating a student account.
export async function POST(req) {
  const verified = await verifyMobileGoogle(req);
  if (!verified.profile) return verified;
  const email = verified.profile.email.trim().toLowerCase();
  const token = await issueAccountToken(email, "delete", DELETE_TTL);
  return NextResponse.json({ email, token }, { headers: { "Cache-Control": "private, no-store" } });
}
