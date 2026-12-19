import { redirect } from "next/navigation";
import Card from "@/components/Card";
import Button from "@/components/Button";
import JsonLd from "@/components/JsonLd";
import { getCurrentStudent } from "@/lib/auth";

export const metadata = {
  title: "Student Login | AI Kids Quiz Learning",
  description: "Sign in with Google to save your stars, level, and progress.",
  keywords: ["student login", "google login", "kids learning", "progress"],
};

export default async function LoginPage({ searchParams }) {
  const student = await getCurrentStudent();
  if (student) redirect("/");

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const resolved = searchParams && typeof searchParams.then === "function" ? await searchParams : searchParams;
  const error = resolved?.error ? String(resolved.error) : "";

  return (
    <div className="mx-auto max-w-lg grid gap-6">
      <JsonLd
        id="schema-login"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Student Login | AI Kids Quiz Learning",
            url: `${baseUrl}/login`,
            description: "Sign in with Google to save your progress.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              { "@type": "ListItem", position: 2, name: "Login", item: `${baseUrl}/login` },
            ],
          },
        ]}
      />

      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Student Login</h1>
        <p className="text-white/90 text-sm">Sign in to save stars, level, and badges.</p>
      </div>

      <Card className="p-6">
        {error ? (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {error === "invalid_state"
              ? "We couldn't verify this sign-in. Please try again in the same browser with cookies enabled."
              : `Login error: ${error}`}
          </div>
        ) : null}

        <form action="/api/auth/google/start" method="get">
          <Button type="submit" variant="primary" className="w-full">
            Continue with Google
          </Button>
        </form>
      </Card>
    </div>
  );
}

