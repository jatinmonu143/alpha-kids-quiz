import { databaseTarget, environment } from "@/lib/deployment.mjs";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

// Avoid exhausting Prisma connections in dev with Next.js HMR.
export const prisma =
  globalForPrisma.__prisma ??
  new PrismaClient({
    ...(environment() !== "development" && { datasourceUrl: databaseTarget().url }),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : [],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.__prisma = prisma;
