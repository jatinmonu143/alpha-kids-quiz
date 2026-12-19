import { startGoogleLogin } from "@/lib/google-oauth";

export async function GET(req) {
  return startGoogleLogin(req, "educator");
}
