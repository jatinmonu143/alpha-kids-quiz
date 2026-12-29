import { NextResponse } from "next/server";
import { getEducatorRoleForEmail, isEducatorEnvValid, setEducatorSession } from "@/lib/auth";
import { educatorProfile } from "@/lib/educator";
import { verifyMobileGoogle } from "@/lib/google-mobile";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function POST(req) {
  if (!isEducatorEnvValid()) {
    return NextResponse.json({ error: "Educator sign-in is unavailable." }, { status: 503 });
  }
  const verified = await verifyMobileGoogle(req);
  if (!verified.profile) return verified;
  const email = verified.profile.email.trim().toLowerCase();
  const role = await getEducatorRoleForEmail(email);
  if (!role) {
    return NextResponse.json({ error: "Account not approved." }, { status: 403 });
  }
  const educator = await educatorProfile({ role, email });
  await setEducatorSession({ role, email });
  await trackServerEvent(ANALYTICS_EVENTS.EDUCATOR_LOGIN_SUCCESS, { provider: "google", role });
  return NextResponse.json({ educator }, { headers: { "Cache-Control": "no-store" } });
}
