import { NextResponse } from "next/server";
import { clearEducatorSession } from "@/lib/auth";

export async function POST() {
  await clearEducatorSession();
  return NextResponse.json({ ok: true });
}
