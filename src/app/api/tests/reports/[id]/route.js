import { getCurrentStudent } from "@/lib/auth";
import { testReport } from "@/lib/test-report";

export async function GET(_req, { params }) {
  const student = await getCurrentStudent();
  return testReport((await params).id, student && { studentId: student.id });
}
