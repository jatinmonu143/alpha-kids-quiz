import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";

function policyFor(req) {
  const url = req.nextUrl;
  const path = url.pathname || "";
  const method = (req.method || "GET").toUpperCase();

  // Only rate-limit write requests by default.
  const isWrite = method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";
  if (!isWrite) return null;

  // Tight policies for high-abuse endpoints.
  if (path.startsWith("/api/admin/login")) return { limit: 10, windowSeconds: 10 * 60 };
  if (path.includes("/submit")) return { limit: 20, windowSeconds: 5 * 60 };
  if (path.startsWith("/api/admin/ai/")) return { limit: 30, windowSeconds: 10 * 60 };

  // General write policy for other API routes.
  return { limit: 60, windowSeconds: 60 };
}

export async function middleware(req) {
  const policy = policyFor(req);
  if (!policy) return NextResponse.next();

  const ip = getClientIp(req);
  const url = req.nextUrl;
  const key = `rl:${req.method}:${url.pathname}:${ip}`;

  const { allowed, remaining, reset } = await checkRateLimit({
    key,
    limit: policy.limit,
    windowSeconds: policy.windowSeconds,
  });

  if (allowed) {
    const res = NextResponse.next();
    res.headers.set("X-RateLimit-Remaining", String(remaining));
    return res;
  }

  const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
  return NextResponse.json(
    {
      error: "Too many requests. Please wait a bit and try again.",
      retryAfterSeconds: retryAfter,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfter),
        "X-RateLimit-Remaining": "0",
      },
    }
  );
}

export const config = {
  matcher: ["/api/:path*"],
};
