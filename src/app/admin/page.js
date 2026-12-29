import Link from "next/link";
import { redirect } from "next/navigation";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { isAdminRequest } from "@/lib/auth";

export const metadata = {
  title: "Admin Panel | AI Kids Quiz Learning",
  description: "Admin dashboard to manage questions, tests, and AI generators.",
  keywords: ["admin", "manage questions", "tests", "AI generator"],
};

export default async function AdminHome() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">Admin Panel</h1>
        <p className="max-w-2xl text-white/90 text-sm lg:text-lg">
          Manage questions and generate new content with AI.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/admin/review" className="rounded-xl bg-slate-900 px-5 py-3 font-bold text-white">Review content</Link>
        <Link href="/admin/monitoring" className="justify-self-start rounded-xl bg-slate-900 px-5 py-3 font-bold text-white">Service monitoring</Link>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-6">
          <div className="text-2xl">🧩</div>
          <div className="mt-2 text-lg font-extrabold">Questions</div>
          <p className="mt-1 text-sm text-slate-700">Add, edit, delete quiz questions.</p>
          <Link href="/admin/questions" className="mt-4 inline-block">
            <Button variant="dark">Manage</Button>
          </Link>
        </Card>
        <Card className="p-6">
          <div className="text-2xl">🗂️</div>
          <div className="mt-2 text-lg font-extrabold">Topics</div>
          <p className="mt-1 text-sm text-slate-700">Create SEO topics for the question bank.</p>
          <Link href="/admin/topics" className="mt-4 inline-block">
            <Button variant="dark">Manage</Button>
          </Link>
        </Card>
        <Card className="p-6">
          <div className="text-2xl">🤖</div>
          <div className="mt-2 text-lg font-extrabold">AI Quiz Generator</div>
          <p className="mt-1 text-sm text-slate-700">Generate MCQs for Age 9.</p>
          <Link href="/admin/ai-generator" className="mt-4 inline-block">
            <Button variant="dark">Generate</Button>
          </Link>
        </Card>
        <Card className="p-6">
          <div className="text-2xl">📚</div>
          <div className="mt-2 text-lg font-extrabold">AI Reading</div>
          <p className="mt-1 text-sm text-slate-700">Generate reading passages and comprehension questions.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/admin/ai-reading">
              <Button variant="ghost" className="text-slate-900">
                Reading
              </Button>
            </Link>
          </div>
        </Card>
        <Card className="p-6">
          <div className="text-2xl">📝</div>
          <div className="mt-2 text-lg font-extrabold">Tests</div>
          <p className="mt-1 text-sm text-slate-700">
            Create term tests with unique 8-digit access codes.
          </p>
          <Link href="/admin/tests" className="mt-4 inline-block">
            <Button variant="dark">Manage</Button>
          </Link>
        </Card>
        <Card className="p-6">
          <div className="text-2xl">👩‍🏫</div>
          <div className="mt-2 text-lg font-extrabold">Teacher/Parent Access</div>
          <p className="mt-1 text-sm text-slate-700">
            Approve adult accounts and verify parents or guardians.
          </p>
          <Link href="/admin/educators" className="mt-4 inline-block">
            <Button variant="dark">Manage</Button>
          </Link>
        </Card>
      </div>

      <form
        action={async () => {
          "use server";
          const { clearAdminSession } = await import("@/lib/auth");
          await clearAdminSession();
        }}
      >
        <Button variant="danger" type="submit">
          Logout Admin
        </Button>
      </form>
    </div>
  );
}
