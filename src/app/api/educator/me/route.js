import { NextResponse } from "next/server";
import { getEducatorSession } from "@/lib/auth";
import { educatorProfile } from "@/lib/educator";

export async function GET() {
  const session = await getEducatorSession();
  return NextResponse.json({ educator: session ? await educatorProfile(session) : null },
    { headers: { "Cache-Control": "private, no-store" } });
}
