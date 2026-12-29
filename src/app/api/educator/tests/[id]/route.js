import { NextResponse } from "next/server";
import { getEducatorSession } from "@/lib/auth";
import { testResults } from "@/lib/test-report";

export async function GET(_req, { params }) {
  const educator = await getEducatorSession();
  if (!educator) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  return testResults({ id: (await params).id, creatorEmail: educator.email });
}
