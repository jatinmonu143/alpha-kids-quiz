import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const subject = "Reading";
    const grade = Math.max(1, Math.min(12, Number(searchParams.get("grade") || 4)));
    const take = Math.max(1, Math.min(50, Number(searchParams.get("take") || 20)));

    const passages = await prisma.readingPassage.findMany({
      where: { subject, grade, reviewState: "approved" },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        title: true,
        subject: true,
        grade: true,
        age: true,
        youtubeVideoId: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ passages });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}
