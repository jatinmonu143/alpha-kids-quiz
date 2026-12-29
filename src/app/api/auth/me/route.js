import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/auth";

export async function GET() {
  const student = await getCurrentStudent();
  return NextResponse.json({
    student: student && {
      id: student.id,
      name: student.name,
      ...(student.parentEmail ? { managed: true } : { email: student.email }),
      stars: student.stars,
      level: student.level,
    },
    // Public configuration only. The same defaults are used in the web quiz.
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    quiz: {
      count: Number(process.env.NEXT_PUBLIC_QUIZ_QUESTION_COUNT) || 10,
      seconds: Number(process.env.NEXT_PUBLIC_QUIZ_TIMER_SECONDS) || 20,
      grade: Number(process.env.NEXT_PUBLIC_DEFAULT_GRADE) || 4,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
