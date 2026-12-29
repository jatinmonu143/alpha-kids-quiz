import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

function ensureModel() {
  if (!prisma?.educatorRegistration) {
    return NextResponse.json(
      {
        error:
          "Prisma Client is out of date (EducatorRegistration missing). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`).",
      },
      { status: 500 }
    );
  }
  return null;
}

function normalizeRole(role) {
  const v = String(role || "").trim().toLowerCase();
  return v === "teacher" || v === "parent" ? v : "";
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function normalizeName(name) {
  return String(name || "").trim().replace(/\s+/g, " ");
}

function normalizeMobile(mobile) {
  return String(mobile || "").trim();
}

function isValidEmail(email) {
  return Boolean(email && email.includes("@") && email.includes("."));
}

export async function POST(req) {
  try {
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const body = await req.json().catch(() => ({}));
    const role = normalizeRole(body.role);
    const fullName = normalizeName(body.fullName);
    const email = normalizeEmail(body.email);
    const mobile = normalizeMobile(body.mobile);

    if (!role) return NextResponse.json({ error: "Select a role." }, { status: 400 });
    if (!fullName) return NextResponse.json({ error: "Full name is required." }, { status: 400 });
    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!mobile || mobile.length < 6) {
      return NextResponse.json({ error: "Enter a valid mobile number." }, { status: 400 });
    }

    const registration = await prisma.educatorRegistration.upsert({
      where: { email },
      update: { fullName, mobile, role, status: "pending", approvedAt: null },
      create: { fullName, mobile, role, email },
      select: { id: true, fullName: true, mobile: true, email: true, role: true },
    });

    await trackServerEvent(ANALYTICS_EVENTS.EDUCATOR_REGISTRATION_SUBMITTED, {
      role,
    });

    return NextResponse.json({ ok: true, registration });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}
