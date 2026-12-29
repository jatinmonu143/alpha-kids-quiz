import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/auth";
import { studentRewards } from "@/lib/gamification";

export async function GET() {
  const student = await getCurrentStudent();
  if (!student) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  return NextResponse.json(await studentRewards(student), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
