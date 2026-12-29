import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { testResults } from "@/lib/test-report";

export async function GET(_req, { params }) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return testResults({ id: (await params).id });
}
