import { NextResponse } from "next/server";
import { topScores } from "@/lib/leaderboard";

export async function GET() {
  const rows = await topScores();
  return NextResponse.json({
    scores: rows.map(({ studentName, subject, score, createdAt }) => ({
      studentName, subject, score, createdAt,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}
