import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { savePassage } from "@/lib/admin-reading";

export async function GET(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const take = Math.max(1, Math.min(200, parseInt(params.get("take"), 10) || 50));
  const search = params.get("search")?.trim().slice(0, 100);
  const where = search ? { title: { contains: search, mode: "insensitive" } } : {};
  const total = params.has("page") ? await prisma.readingPassage.count({ where }) : null;
  const pages = Math.max(1, Math.ceil(total / take));
  const page = Math.max(1, Math.min(pages, parseInt(params.get("page"), 10) || 1));
  const passages = await prisma.readingPassage.findMany({
    where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take, skip: (page - 1) * take,
  });
  return NextResponse.json({ passages, ...(total !== null && { total, page, pages }) },
    { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return savePassage(req);
}
