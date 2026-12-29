import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { registrationAccess } from "@/lib/admin-access";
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

    const [requests, allowed] = await Promise.all([
      prisma.educatorRegistration.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true, fullName: true, mobile: true, email: true,
          role: true, createdAt: true, updatedAt: true,
        },
      }),
      prisma.educatorAllowlist.findMany({
        where: { active: true }, select: { kind: true, role: true, active: true, value: true },
      }),
    ]);
    const access = registrationAccess(allowed);
    const entries = requests.map((request) => ({ ...request, approved: access(request) === request.role }));
    return NextResponse.json({ entries }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to load registrations." }, { status: 500 });
  }
}

// Approve only the version the admin reviewed. The server supplies the role and email.
export async function PATCH(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string" || !body.id || !Number.isFinite(Date.parse(body.updatedAt))) {
    return NextResponse.json({ error: "Missing registration or review date." }, { status: 400 });
  }

  const approved = await prisma.$transaction(async (tx) => {
    const registration = await tx.educatorRegistration.findUnique({ where: { id: body.id } });
    if (!registration || registration.updatedAt.toISOString() !== body.updatedAt) return false;
    // An active teacher email takes precedence over a parent rule for the same account.
    if (registration.role === "parent" && await tx.educatorAllowlist.findFirst({
      where: { active: true, kind: "email", role: "teacher", value: registration.email },
      select: { id: true },
    })) return "conflict";
    const changed = await tx.educatorRegistration.updateMany({
      where: { id: body.id, updatedAt: new Date(body.updatedAt), role: { in: ["teacher", "parent"] } },
      data: { status: "approved", approvedAt: new Date() },
    });
    if (!changed.count) return false;
    const key = { kind: "email", value: registration.email.trim().toLowerCase(), role: registration.role };
    const fields = { fullName: registration.fullName, active: true };
    await tx.educatorAllowlist.upsert({
      where: { kind_value_role: key }, update: fields, create: { ...key, ...fields },
    });
    return true;
  });
  if (approved === "conflict") {
    return NextResponse.json({ error: "Review the existing teacher email rule before granting parent access." }, { status: 422 });
  }
  if (!approved) {
    return NextResponse.json({ error: "Request changed. Refresh and review it again." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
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

    const deleted = await prisma.educatorRegistration.deleteMany({
      where: { id, ...(body.updatedAt ? { updatedAt: new Date(body.updatedAt) } : {}) },
    });
    if (!deleted.count) return NextResponse.json({ error: "Request changed. Refresh the list." }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}
