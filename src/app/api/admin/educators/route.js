import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";

function ensureModel() {
  if (!prisma?.educatorAllowlist) {
    return NextResponse.json(
      {
        error:
          "Prisma Client is out of date (EducatorAllowlist missing). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`).",
      },
      { status: 500 }
    );
  }
  return null;
}

function normalizeRole(role) {
  const v = String(role || "").trim().toLowerCase();
  return v === "teacher" || v === "parent" ? v : "";
}

function normalizeKind(kind) {
  const v = String(kind || "").trim().toLowerCase();
  return v === "email" || v === "domain" ? v : "";
}

function normalizeValue(kind, value) {
  let v = String(value || "").trim().toLowerCase();
  if (!v) return "";
  if (kind === "domain") {
    v = v.replace(/^@+/, "");
  }
  return v;
}

function normalizeName(name) {
  return String(name || "").trim().replace(/\s+/g, " ");
}

export async function GET() {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const entries = await prisma.educatorAllowlist.findMany({
      orderBy: [{ role: "asc" }, { kind: "asc" }, { value: "asc" }],
    });
    return NextResponse.json({ entries }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const body = await req.json().catch(() => ({}));
    const role = normalizeRole(body.role);
    const kind = normalizeKind(body.kind);
    const value = normalizeValue(kind, body.value);
    const fullName = normalizeName(body.fullName);

    if (!role) return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    if (!kind) return NextResponse.json({ error: "Invalid type." }, { status: 400 });
    if (!value) return NextResponse.json({ error: "Value is required." }, { status: 400 });
    if (kind === "email" && !value.includes("@")) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (kind === "domain" && !value.includes(".")) {
      return NextResponse.json({ error: "Enter a valid domain." }, { status: 400 });
    }

    const entry = await prisma.educatorAllowlist.upsert({
      where: { kind_value_role: { kind, value, role } },
      update: {
        active: true,
        fullName: kind === "email" && fullName ? fullName : undefined,
      },
      create: {
        kind,
        value,
        role,
        active: true,
        fullName: kind === "email" && fullName ? fullName : undefined,
      },
    });

    return NextResponse.json({ ok: true, entry });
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

    await prisma.educatorAllowlist.deleteMany({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const body = await req.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    const role = normalizeRole(body.role);
    const kind = normalizeKind(body.kind);
    const value = normalizeValue(kind, body.value);
    const fullName = normalizeName(body.fullName);

    if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
    if (!role) return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    if (!kind) return NextResponse.json({ error: "Invalid type." }, { status: 400 });
    if (!value) return NextResponse.json({ error: "Value is required." }, { status: 400 });
    if (kind === "email" && !value.includes("@")) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (kind === "domain" && !value.includes(".")) {
      return NextResponse.json({ error: "Enter a valid domain." }, { status: 400 });
    }

    const entry = await prisma.educatorAllowlist.update({
      where: { id },
      data: {
        role,
        kind,
        value,
        guardianVerifiedAt: null,
        fullName: kind === "email" && fullName ? fullName : null,
        active: true,
      },
    });

    return NextResponse.json({ ok: true, entry });
  } catch (e) {
    if (e.code === "P2002") return NextResponse.json({ error: "Access rule already exists." }, { status: 409 });
    return NextResponse.json({ error: "Failed to update access." }, { status: 500 });
  }
}
