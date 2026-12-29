import { NextResponse } from "next/server";
import { isAdminEnvValid, setAdminSession } from "@/lib/auth";

export async function POST(req) {
  if (!isAdminEnvValid()) {
    return NextResponse.json(
      { error: "Admin sign-in is unavailable. Check the server credentials and session secret." },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const username = body?.username || "";
  const password = body?.password || "";

  if (username !== process.env.ADMIN_USERNAME || password !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: "Invalid admin credentials." }, { status: 401 });
  }

  await setAdminSession();
  return NextResponse.json({ ok: true });
}
