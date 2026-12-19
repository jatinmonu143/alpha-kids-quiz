import { redirect } from "next/navigation";
import Link from "next/link";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { isAdminRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Test Details | Admin | AI Kids Quiz Learning",
  description: "View test details, access code, and included questions.",
  keywords: ["test details", "admin", "access code", "questions"],
};

export default async function AdminTestViewPage({ params }) {
  if (!(await isAdminRequest())) redirect("/admin/login");
  const resolvedParams = params && typeof params.then === "function" ? await params : params;
  const id = resolvedParams?.id;
  if (!id) redirect("/admin/tests");
  const test = await prisma.test.findUnique({ where: { id } });
  if (!test) redirect("/admin/tests");

  const ids = Array.isArray(test.questionIds) ? test.questionIds : [];
  const questions = await prisma.question.findMany({ where: { id: { in: ids } } });
  const byId = new Map(questions.map((q) => [q.id, q]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">{test.title}</h1>
        <p className="text-white/90 text-sm lg:text-lg">
          {test.term} · {test.subject} · Grade {test.grade} · {test.difficulty}
        </p>
      </div>

      <Card className="p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-sm font-bold text-white">Access Code</div>
            <div className="mt-1 font-mono text-3xl font-extrabold">{test.accessCode}</div>
            <div className="mt-1 text-sm text-gray-100">
              Students go to <span className="font-mono">/test</span> and enter this code.
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/tests/${test.id}/edit`}>
              <Button variant="ghost" className="text-slate-900">
                Edit Test
              </Button>
            </Link>
            <Link href={`/admin/tests/${test.id}/results`}>
              <Button variant="dark">View Results</Button>
            </Link>
            <form
              action={async () => {
                "use server";
                // Avoid crashing if already deleted in another tab/session.
                await prisma.test.deleteMany({ where: { id: test.id } });
              }}
            >
              <Button variant="danger" type="submit">
                Delete Test
              </Button>
            </form>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="text-xl font-extrabold">Questions ({ordered.length})</div>
        <div className="mt-4 grid gap-3">
          {ordered.map((q, i) => (
            <div key={q.id} className="rounded-lg border border-white/60 bg-white/60 p-4">
              <div className="text-xs font-bold text-slate-900">Q{i + 1}</div>
              <div className="mt-1 font-extrabold text-black">{q.question}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
