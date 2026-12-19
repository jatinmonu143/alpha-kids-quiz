import Link from "next/link";
import { redirect } from "next/navigation";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { isEducatorRequest } from "@/lib/auth";

export const metadata = {
  title: "Teacher/Parent Portal | AI Kids Quiz Learning",
  description: "Generate student tests and share access codes with your class.",
  keywords: ["teacher portal", "parent portal", "create test", "student tests"],
};

export default async function EducatorHome() {
  if (!(await isEducatorRequest())) redirect("/educator/login");

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">Teacher/Parent Portal</h1>
        <p className="max-w-2xl text-white/90 text-sm lg:text-lg">
          Generate student tests and share the access code with learners.
        </p>
      </div>

      <Card className="p-6">
        <div className="text-2xl">📝</div>
        <div className="mt-2 text-lg font-extrabold">Create Student Test</div>
        <p className="mt-1 text-sm text-slate-700">
          Build a term test with an 8-digit access code (AI or question bank).
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/educator/tests/new">
            <Button variant="dark">Create Test</Button>
          </Link>
          <Link href="/educator/tests/new-ai">
            <Button variant="ghost" className="text-slate-900">
              AI Generate
            </Button>
          </Link>
        </div>
      </Card>

      <form
        action={async () => {
          "use server";
          const { clearEducatorSession } = await import("@/lib/auth");
          await clearEducatorSession();
        }}
      >
        <Button variant="danger" type="submit">
          Logout
        </Button>
      </form>
    </div>
  );
}
