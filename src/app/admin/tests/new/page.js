import { redirect } from "next/navigation";
import Link from "next/link";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { isAdminRequest } from "@/lib/auth";

export const metadata = {
  title: "Create Test | Admin | AI Kids Quiz Learning",
  description: "Choose how to create a new test (AI or manual).",
  keywords: ["create test", "admin", "AI test", "manual test"],
};

export default async function NewTestChooserPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Create Test</h1>
        <p className="text-white/90 text-sm">Choose how you want to create the test.</p>
      </div>

      <Card className="p-6">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-3xl border border-white/60 bg-white/60 p-5">
            <div className="text-xl font-extrabold text-black">🤖 Create AI Test</div>
            <div className="mt-1 text-sm text-slate-700">
              Generates new questions using AI (OpenAI or Gemini) then creates the test.
            </div>
            <div className="mt-4">
              <Link href="/admin/tests/new-ai">
                <Button variant="dark">Create AI Test</Button>
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-white/60 bg-white/60 p-5">
            <div className="text-xl font-extrabold text-black">📝 Create Manual Test</div>
            <div className="mt-1 text-sm text-slate-700">
              Uses your existing question bank. Optional: auto-generate only if missing.
            </div>
            <div className="mt-4">
              <Link href="/admin/tests/new-manual">
                <Button variant="ghost" className="text-slate-900">
                  Create Manual Test
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
