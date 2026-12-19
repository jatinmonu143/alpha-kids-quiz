import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";

function ensureModel() {
  if (!prisma?.educatorRegistration) {
    return NextResponse.json(
      {
        error:
          "Prisma Client is out of date (EducatorRegistration missing). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`).",
      },
      { status: 500 }
    );
  }
  return null;
}

export async function GET() {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const entries = await prisma.educatorRegistration.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        mobile: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ entries });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const body = await req.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });

    await prisma.educatorRegistration.deleteMany({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}
