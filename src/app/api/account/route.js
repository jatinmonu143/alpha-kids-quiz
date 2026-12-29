import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { DELETE_COOKIE, tokenDigest } from "@/lib/account-tokens";
import { prisma } from "@/lib/prisma";
import { deleteAccount } from "@/lib/delete-account";
import { getCurrentStudent, getEducatorSession } from "@/lib/auth";

const reply = (body, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function DELETE(req) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.NEXT_PUBLIC_SITE_URL) {
    return reply({ error: "Invalid origin." }, 403);
  }
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return reply({ error: "Expected JSON." }, 415);
  }
  const body = await req.json().catch(() => null);
  if (body?.confirmation !== "DELETE" || !["student", "educator"].includes(body.scope) ||
      typeof body.email !== "string") {
    return reply({ error: "Confirm which profile to delete." }, 400);
  }
  try {
    const jar = await cookies();
    const auth = req.headers.get("authorization");
    const token = auth === null ? jar.get(DELETE_COOKIE)?.value : /^Bearer ([0-9a-f]{64})$/.exec(auth)?.[1];
    if (!token) return reply({ error: "Verify your account again." }, 401);
    const student = body.scope === "student";
    const current = auth === null && (student ? await getCurrentStudent() : await getEducatorSession());
    const result = await deleteAccount({ token, scope: body.scope, expectedEmail: body.email });
    if (!result) return reply({ error: "Verify your account again." }, 401);
    if (auth === null) {
      jar.delete(DELETE_COOKIE);
      if (current?.email === body.email) jar.delete(student ? "kid_session" : "educator_session");
    }
    return reply({ ok: true, ...result, clearedStudent: Boolean(student && current?.email === body.email) });
  } catch {
    return reply({ error: "Could not confirm deletion. Verify again and retry." }, 500);
  }
}

// Cancel a browser confirmation on a shared device. This never touches an
// account or its regular sign-in sessions.
export async function POST(req) {
  if (req.headers.get("x-cancel-deletion") !== "1") {
    return reply({ error: "Invalid request." }, 400);
  }
  const jar = await cookies();
  const token = jar.get(DELETE_COOKIE)?.value;
  if (token) {
    await prisma.accountToken.deleteMany({ where: { digest: tokenDigest(token), purpose: "delete" } });
    jar.delete(DELETE_COOKIE);
  }
  return reply({ ok: true });
}
