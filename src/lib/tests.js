import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export async function generateUniqueTestCode() {
  // 8-digit numeric code, unpredictable (crypto-backed) and unique (DB constraint).
  for (let i = 0; i < 20; i += 1) {
    const num = crypto.randomInt(0, 100_000_000);
    const code = String(num).padStart(8, "0");
    const existing = await prisma.test.findUnique({ where: { accessCode: code } });
    if (!existing) return code;
  }
  throw new Error("Failed to generate a unique test code. Try again.");
}

