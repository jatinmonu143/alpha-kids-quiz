import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

// Avoid exhausting Prisma connections in dev with Next.js HMR.
export const prisma =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.__prisma = prisma;
