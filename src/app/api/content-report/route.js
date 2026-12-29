import { prisma } from "@/lib/prisma";
import { reviewModel } from "@/lib/content-safety";
import { readJson, reply } from "@/lib/family";

export async function POST(req) {
  const data = await readJson(req);
  const model = reviewModel(prisma, data?.kind);
  if (!model || Object.keys(data).length !== 3 || typeof data.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(data.id) ||
      !["unsafe", "incorrect", "personal", "other"].includes(data.reason)) return reply({ code: "BAD_REPORT" }, 400);
  // Store only unique categories on the content. No reporter identifiers.
  await model.updateMany({
    where: { id: data.id, reviewState: { not: "blocked" }, NOT: { reports: { has: data.reason } } },
    data: { reports: { push: data.reason }, revision: { increment: 1 } },
  });
  return reply({ ok: true });
}
