import { timingSafeEqual } from "node:crypto";
import { alertsFor, operationsSummary } from "@/lib/monitoring";

export const dynamic = "force-dynamic";
const reply = (body, status) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req) {
  const token = process.env.MONITORING_TOKEN;
  const presented = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + token);
  if (!token || token.trim().length < 32 || presented.length !== expected.length ||
      !timingSafeEqual(presented, expected)) return reply({ ok: false }, 401);
  try {
    const today = await operationsSummary(1);
    return reply({ environment: today.environment, day: today.through, alerts: alertsFor(today.events) }, 200);
  } catch {
    return reply({ ok: false }, 503);
  }
}
