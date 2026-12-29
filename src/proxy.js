import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, policyFor } from "@/lib/ratelimit";
import { countEvent } from "@/lib/monitoring";

export async function proxy(req, event) {
  const target = process.env.APP_ENV || "development";
  const requested = req.headers.get("x-akq-environment");
  const origin = req.headers.get("origin");
  if (requested && requested !== target) {
    return NextResponse.json({ code: "WRONG_ENVIRONMENT" }, { status: 409 });
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin &&
      origin !== process.env.NEXT_PUBLIC_SITE_URL && origin !== req.nextUrl.origin) {
    return NextResponse.json({ code: "INVALID_ORIGIN" }, { status: 403 });
  }
  const policy = policyFor(req.nextUrl.pathname, req.method);
  if (!policy) return NextResponse.next();
  const result = await checkRateLimit({ ...policy, key: policy.group + ":" + getClientIp(req) });
  if (result.degraded) event.waitUntil(countEvent("limiter_degraded"));
  const seconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  const res = result.allowed ? NextResponse.next() : NextResponse.json({
    error: `Too many requests. Try again in ${seconds} seconds.`,
    code: "RATE_LIMIT", retryAfterSeconds: seconds,
  }, { status: 429, headers: { "Retry-After": String(seconds), "Cache-Control": "no-store" } });
  res.headers.set("X-RateLimit-Limit", String(policy.limit));
  res.headers.set("X-RateLimit-Remaining", String(result.remaining));
  res.headers.set("X-RateLimit-Reset", String(Math.ceil(result.reset / 1000)));
  if (!result.allowed) event.waitUntil(countEvent("throttled", policy.area));
  return res;
}

export const config = { matcher: ["/api/:path*"] };
