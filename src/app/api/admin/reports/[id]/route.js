import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { testReport } from "@/lib/test-report";

export async function GET(_req, { params }) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return testReport((await params).id, {});
}
