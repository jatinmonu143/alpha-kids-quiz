import { redirect } from "next/navigation";
import Card from "@/components/Card";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import { getEducatorSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Test Details | Teacher/Parent | AI Kids Quiz Learning",
  description: "View test access code and included questions.",
  keywords: ["test details", "teacher", "parent", "access code"],
};

export default async function EducatorTestViewPage({ params }) {
  const educator = await getEducatorSession();
  if (!educator) redirect("/educator/login");
  const resolvedParams = params && typeof params.then === "function" ? await params : params;
  const id = resolvedParams?.id;
  if (!id) redirect("/educator/tests/new");
  const test = await prisma.test.findFirst({ where: { id, creatorEmail: educator.email } });
  if (!test) redirect("/educator/tests/new");

  const ids = Array.isArray(test.questionIds) ? test.questionIds : [];
  const questions = await prisma.question.findMany({ where: { id: { in: ids } } });
  const byId = new Map(questions.map((q) => [q.id, q]));
  const ordered = ids.map((qid) => byId.get(qid)).filter(Boolean);

  const ready = ordered.length > 0 && ordered.length === ids.length && ordered.every(q => q.reviewState === "approved");
  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">{test.title}</h1>
        <p className="text-white/90 text-sm lg:text-lg">
          {test.term} · {test.subject} · Grade {test.grade} · {test.difficulty}
        </p>
      </div>

      <Card className="p-6">
        {ready ? <div>
          <div className="text-sm font-bold text-white">Access Code</div>
          <div className="mt-1 font-mono text-3xl font-extrabold">{test.accessCode}</div>
          <a className="break-all font-bold underline" href={`/test/${test.accessCode}`}>Test link · /test/{test.accessCode}</a>
          <div className="mt-1 text-sm text-gray-100">
            Students go to <span className="font-mono">/test</span> and enter this code.
          </div>
        </div> : <p className="font-bold">An administrator must approve all questions before students can join.</p>}
      </Card>

      <Card className="p-6">
        <div className="text-xl font-extrabold">Questions ({ordered.length})</div>
        <div className="mt-4 grid gap-3">
          {ordered.map((q, i) => (
            <div key={q.id} className="rounded-lg border border-white/60 bg-white/60 p-4">
              <div className="text-xs font-bold text-slate-900">Q{i + 1}</div>
              <MathFieldDisplay
                value={q.question || ""}
                mode={q.questionMode}
                className="mt-1 font-extrabold text-black"
                minHeight="2rem"
                style={{ fontSize: "inherit", fontWeight: "inherit" }}
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
