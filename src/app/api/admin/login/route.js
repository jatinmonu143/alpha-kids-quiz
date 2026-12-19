import { NextResponse } from "next/server";
import { isAdminEnvValid, setAdminSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";

export async function POST(req) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit({
    key: `rl:admin_login:${ip}`,
    limit: 10,
    windowSeconds: 10 * 60,
  });
  if (!rl.allowed) {
    const retryAfter = Math.max(1, Math.ceil((rl.reset - Date.now()) / 1000));
    return NextResponse.json(
      {
        error: "Too many login attempts. Please wait a bit and try again.",
        retryAfterSeconds: retryAfter,
      },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  if (!isAdminEnvValid()) {
    return NextResponse.json(
      { error: "Admin env vars are missing (ADMIN_USERNAME/ADMIN_PASSWORD)." },
      { status: 500 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const username = body.username || "";
  const password = body.password || "";

  if (username !== process.env.ADMIN_USERNAME || password !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: "Invalid admin credentials." }, { status: 401 });
  }

  await setAdminSession();
  return NextResponse.json({ ok: true });
}
