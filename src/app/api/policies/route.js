import { policies, privacyEmail } from "@/lib/policies";

export function GET() {
  return Response.json({ ...policies, privacyEmail });
}
