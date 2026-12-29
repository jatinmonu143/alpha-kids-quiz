import { testList } from "@/lib/tests";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { createTest } from "@/lib/create-test";

export async function GET(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const headers = { "Cache-Control": "private, no-store" };
  const orderBy = [{ createdAt: "desc" }, { id: "desc" }];
  if (!params.has("page")) {
    return NextResponse.json({ tests: await prisma.test.findMany({ orderBy }) }, { headers });
  }
  const search = params.get("search")?.trim().slice(0, 100);
  const filter = { contains: search, mode: "insensitive" };
  const where = search ? { OR: [{ title: filter }, { subject: filter }, { accessCode: filter }] } : {};
  const pageSize = 15;
  const total = await prisma.test.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, parseInt(params.get("page"), 10) || 1));
  const tests = await prisma.test.findMany({
    where, orderBy, take: pageSize, skip: (page - 1) * pageSize,
    include: { _count: { select: { submissions: true } } },
  });
  return NextResponse.json({
    tests: await testList(tests),
    page, pages, total,
  }, { headers });
}

export async function POST(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return createTest(req, null);
}
