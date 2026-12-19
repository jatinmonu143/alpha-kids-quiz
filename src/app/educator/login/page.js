import Link from "next/link";
import { redirect } from "next/navigation";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { isEducatorRequest } from "@/lib/auth";

export const metadata = {
  title: "Teacher/Parent Login | AI Kids Quiz Learning",
  description: "Login for teachers and parents to generate student tests.",
  keywords: ["teacher login", "parent login", "create test", "student tests"],
};

function errorMessage(code) {
  if (!code) return "";
  if (code === "unauthorized") return "This Google account is not approved for teacher/parent access.";
  if (code === "allowlist_missing")
    return "Teacher/Parent allowlist is not configured. Ask your admin to set it up.";
  if (code === "allowlist_db_missing")
    return "Teacher/Parent allowlist database is missing. Run Prisma migrations.";
  if (code === "missing_email") return "Google account did not return an email address.";
  if (code === "invalid_state") return "Security check failed. Please try again.";
  if (code === "missing_code") return "Login failed. Please try again.";
  if (code === "profile_fetch_failed") return "Failed to load Google profile.";
  if (code === "token_exchange_failed") return "Google login failed during token exchange.";
  if (code === "server_error") return "Server error. Please try again.";
  return `Login error: ${code}`;
}

export default async function EducatorLoginPage({ searchParams }) {
  if (await isEducatorRequest()) redirect("/educator");
  const resolved = searchParams && typeof searchParams.then === "function" ? await searchParams : searchParams;
  const error = resolved?.error ? String(resolved.error) : "";

  return (
    <div className="mx-auto max-w-lg grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Teacher/Parent Login</h1>
        <p className="text-white/90 text-sm">Sign in with your approved Google account.</p>
      </div>

      <Card className="p-6">
        {error ? (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {errorMessage(error)}
          </div>
        ) : null}

        <form action="/api/educator/google/start" method="get">
          <Button type="submit" variant="primary" className="w-full">
            Continue with Google
          </Button>
        </form>

        <p className="mt-3 text-xs text-white/80">
          Only approved teacher/parent accounts can generate student tests.
        </p>
        <p className="mt-2 text-xs text-white/80">
          Need access?{" "}
          <Link href="/educator/register" className="underline">
            Register your details
          </Link>
          .
        </p>
      </Card>
    </div>
  );
}
