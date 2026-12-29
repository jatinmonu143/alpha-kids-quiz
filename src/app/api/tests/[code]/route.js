import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { testQuestions, testFields } from "@/lib/tests";

export async function GET(_req, { params }) {
  try {
    const resolvedParams = params && typeof params.then === "function" ? await params : params;
    const raw = resolvedParams?.code;
    const code = decodeURIComponent(
      Array.isArray(raw) ? raw.join("") : String(raw || "")
    ).trim();
    const digits = code.replace(/\D/g, "");
    if (!/^\d{8}$/.test(digits)) {
      return NextResponse.json({ error: "Invalid test code." }, { status: 400 });
    }

    const test = await prisma.test.findUnique({
      where: { accessCode: digits }, select: { ...testFields, questionIds: true },
    });
    if (!test) return NextResponse.json({ error: "Test not found." }, { status: 404 });
    const { questionIds, ...details } = test;
    const questions = await testQuestions(test, { forPlay: true });
    if (!questions.length || questions.length !== questionIds.length) {
      return NextResponse.json({ error: "Test questions unavailable." }, { status: 409 });
    }
    return NextResponse.json({ test: details, questions }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Test unavailable." }, { status: 500 });
  }
}
