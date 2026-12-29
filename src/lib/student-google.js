import { setStudentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

// Both Google entry points use the same student record and kid_session cookie.
export async function signInGoogleStudent(profile) {
  const email = profile.email.trim().toLowerCase();
  const name = String(profile.name || profile.given_name || "Student").trim().slice(0, 60) || "Student";
  const existing = await prisma.student.findUnique({ where: { email }, select: { id: true } });
  const student = await prisma.student.upsert({
    where: { email },
    update: { name },
    create: { email, name, password: null },
    select: { id: true, name: true, email: true, stars: true, level: true },
  });
  await setStudentSession(student.id);
  await trackServerEvent(ANALYTICS_EVENTS.STUDENT_LOGIN_SUCCESS, {
    provider: "google",
    is_new_account: !existing,
  });
  return student;
}
