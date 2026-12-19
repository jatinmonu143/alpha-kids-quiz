import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/auth";

export async function GET() {
  const student = await getCurrentStudent();
  if (!student) return NextResponse.json({ student: null });
  return NextResponse.json({
    student: {
      id: student.id,
      name: student.name,
      email: student.email,
      stars: student.stars,
      level: student.level,
    },
  });
}

