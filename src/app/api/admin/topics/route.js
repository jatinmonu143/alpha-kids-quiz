import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";

function ensureModel() {
  if (!prisma?.topic) {
    return NextResponse.json(
      {
        error:
          "Prisma Client is out of date (Topic missing). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`).",
      },
      { status: 500 }
    );
  }
  return null;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeSlug(value, fallback) {
  const base = String(value || "").trim() || String(fallback || "").trim();
  return base
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeGrade(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return 4;
  return Math.max(1, Math.min(12, Math.round(num)));
}

function normalizeBool(value) {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return Boolean(value);
}

function normalizeSort(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return 0;
  return Math.round(num);
}

export async function GET() {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const topics = await prisma.topic.findMany({
      orderBy: [
        { subject: "asc" },
        { grade: "asc" },
        { sortOrder: "asc" },
        { title: "asc" },
      ],
    });
    return NextResponse.json({ topics });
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
    const subject = normalizeText(body.subject);
    const grade = normalizeGrade(body.grade);
    const title = normalizeText(body.title);
    const slug = normalizeSlug(body.slug, title);
    const intro = normalizeText(body.intro);
    const metaTitle = normalizeText(body.metaTitle);
    const metaDescription = normalizeText(body.metaDescription);
    const published = normalizeBool(body.published);
    const sortOrder = normalizeSort(body.sortOrder);

    if (!subject) return NextResponse.json({ error: "Subject is required." }, { status: 400 });
    if (!title) return NextResponse.json({ error: "Title is required." }, { status: 400 });
    if (!slug) return NextResponse.json({ error: "Slug is required." }, { status: 400 });

    const topic = await prisma.topic.create({
      data: {
        subject,
        grade,
        title,
        slug,
        intro: intro || null,
        metaTitle: metaTitle || null,
        metaDescription: metaDescription || null,
        published,
        sortOrder,
      },
    });

    return NextResponse.json({ ok: true, topic });
  } catch (e) {
    if (e.code === "P2002") return NextResponse.json({ error: "That topic slug is already in use." }, { status: 409 });
    return NextResponse.json({ error: e?.message || "Create failed." }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const body = await req.json().catch(() => ({}));
    const id = normalizeText(body.id);
    const subject = normalizeText(body.subject);
    const grade = normalizeGrade(body.grade);
    const title = normalizeText(body.title);
    const slug = normalizeSlug(body.slug, title);
    const intro = normalizeText(body.intro);
    const metaTitle = normalizeText(body.metaTitle);
    const metaDescription = normalizeText(body.metaDescription);
    const published = normalizeBool(body.published);
    const sortOrder = normalizeSort(body.sortOrder);

    if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
    if (!subject) return NextResponse.json({ error: "Subject is required." }, { status: 400 });
    if (!title) return NextResponse.json({ error: "Title is required." }, { status: 400 });
    if (!slug) return NextResponse.json({ error: "Slug is required." }, { status: 400 });

    const topic = await prisma.topic.update({
      where: { id },
      data: {
        subject,
        grade,
        title,
        slug,
        intro: intro || null,
        metaTitle: metaTitle || null,
        metaDescription: metaDescription || null,
        published,
        sortOrder,
      },
    });

    return NextResponse.json({ ok: true, topic });
  } catch (e) {
    if (e.code === "P2002") return NextResponse.json({ error: "That topic slug is already in use." }, { status: 409 });
    return NextResponse.json({ error: e?.message || "Update failed." }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const body = await req.json().catch(() => ({}));
    const id = normalizeText(body.id);
    if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });

    await prisma.topic.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Delete failed." }, { status: 500 });
  }
}
