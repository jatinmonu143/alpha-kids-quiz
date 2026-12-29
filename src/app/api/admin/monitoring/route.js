import { isAdminRequest } from "@/lib/auth";
import { operationsSummary } from "@/lib/monitoring";

export async function GET() {
  if (!await isAdminRequest()) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(await operationsSummary(), { headers: { "Cache-Control": "private, no-store" } });
}
