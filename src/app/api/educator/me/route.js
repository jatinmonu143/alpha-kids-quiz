import { NextResponse } from "next/server";
import { getEducatorSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const educator = await getEducatorSession();
  if (!educator) return NextResponse.json({ educator: null });
  let name = "";
  if (prisma?.educatorRegistration) {
    const registration = await prisma.educatorRegistration.findUnique({
      where: { email: educator.email },
      select: { fullName: true },
    });
    name = registration?.fullName || "";
  }
  if (!name && prisma?.educatorAllowlist) {
    const allowlist = await prisma.educatorAllowlist.findFirst({
      where: { kind: "email", value: educator.email, role: educator.role },
      select: { fullName: true },
    });
    name = allowlist?.fullName || "";
  }
  return NextResponse.json({
    educator: {
      email: educator.email,
      role: educator.role,
      name,
    },
  });
}
