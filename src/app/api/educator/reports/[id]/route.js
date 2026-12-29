import { getEducatorSession } from "@/lib/auth";
import { testReport } from "@/lib/test-report";

export async function GET(_req, { params }) {
  const educator = await getEducatorSession();
  return testReport((await params).id, educator && { test: { creatorEmail: educator.email } });
}
