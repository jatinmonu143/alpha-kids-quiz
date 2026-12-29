import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { contentFields, reviewItems, reviewModel, unsafeText } from "@/lib/content-safety";
import { readJson, reply } from "@/lib/family";

export async function GET(req) {
  if (!await isAdminRequest()) return reply({ error: "Unauthorized" }, 401);
  const params = new URL(req.url).searchParams;
  const kind = params.get("kind");
  const state = params.get("state");
  const model = reviewModel(prisma, kind);
  if (!model || !["pending", "reported", "blocked"].includes(state)) return reply({ error: "Unknown queue" }, 400);
  return reply({ items: await reviewItems(model, state, params.get("after")) });
}

export async function POST(req) {
  if (!await isAdminRequest()) return reply({ error: "Unauthorized" }, 401);
  const body = await readJson(req);
  const model = reviewModel(prisma, body?.kind);
  if (!model || typeof body.id !== "string" || !Number.isInteger(body.revision) ||
      !["approved", "blocked"].includes(body.state)) return reply({ code: "BAD_REVIEW" }, 400);
  const where = { id: body.id, revision: body.revision };
  const row = await model.findFirst({ where });
  if (!row) return reply({ code: "REVIEW_CHANGED" }, 409);
  if (body.state === "approved" && unsafeText(contentFields(row))) return reply({ code: "CONTENT_SAFETY" }, 400);
  const result = await model.updateMany({
    where, data: { reviewState: body.state, reports: [], revision: { increment: 1 } },
  });
  return result.count ? reply({ ok: true }) : reply({ code: "REVIEW_CHANGED" }, 409);
}
