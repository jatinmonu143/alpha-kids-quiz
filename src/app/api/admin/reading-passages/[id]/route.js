import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { savePassage } from "@/lib/admin-reading";

export async function PUT(req, { params }) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  return savePassage(req, id);
}

export async function DELETE(_req, { params }) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  const removed = await prisma.readingPassage.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true, deleted: removed.count });
}
