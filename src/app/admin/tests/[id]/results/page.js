import { redirect } from "next/navigation";
import Card from "@/components/Card";
import { isAdminRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Test Results | Admin | AI Kids Quiz Learning",
  description: "View student submissions and scores for a test.",
  keywords: ["test results", "admin", "submissions", "scores"],
};

export default async function AdminTestResultsPage({ params }) {
  if (!(await isAdminRequest())) redirect("/admin/login");

  const resolvedParams = params && typeof params.then === "function" ? await params : params;
  const id = resolvedParams?.id;
  if (!id) redirect("/admin/tests");
  const test = await prisma.test.findUnique({ where: { id } });
  if (!test) redirect("/admin/tests");

  const submissions = await prisma.testSubmission.findMany({
    where: { testId: test.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">Results</h1>
        <p className="text-white/90 text-sm lg:text-lg">
          {test.title} · Code <span className="font-mono">{test.accessCode}</span>
        </p>
      </div>

      <Card className="p-6">
        {submissions.length ? (
          <div className="grid gap-2">
            {submissions.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-white/60 bg-white/60 p-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <div className="font-extrabold text-black">{s.name}</div>
                  <div className="text-xs text-slate-900">
                    {new Date(s.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-black">
                  {s.score}/{s.total}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white/40 p-6 text-slate-700">
            No submissions yet.
          </div>
        )}
      </Card>
    </div>
  );
}
