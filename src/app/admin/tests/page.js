import { redirect } from "next/navigation";
import Link from "next/link";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { isAdminRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Tests | Admin | AI Kids Quiz Learning",
  description: "Create term tests and view test results.",
  keywords: ["admin tests", "term test", "access code", "results"],
};

export default async function AdminTestsPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");

  let tests = [];
  let dbError = "";
  try {
    if (!prisma?.test) {
      throw new Error(
        "Prisma Client is out of date (Test model missing). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`)."
      );
    }
    tests = await prisma.test.findMany({ orderBy: { createdAt: "desc" } });
  } catch (e) {
    dbError = e?.message || "Failed to load tests.";
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Tests</h1>
        <p className="text-white/90 text-sm">Create term tests and view results.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/admin/tests/new-ai">
          <Button variant="dark">Create AI Test</Button>
        </Link>
        <Link href="/admin/tests/new-manual">
          <Button variant="ghost" className="text-slate-900">
            Create Manual Test
          </Button>
        </Link>
      </div>

      <Card className="p-6">
        {dbError ? (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {dbError}
          </div>
        ) : null}
        {tests.length ? (
          <div className="grid gap-3">
            {tests.map((t) => (
              <div
                key={t.id}
                className="rounded-lg border border-white/60 bg-white/60 p-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    {t.term} · {t.subject} · Grade {t.grade} · {t.difficulty}
                  </div>
                  <div className="mt-1 font-extrabold text-black">{t.title}</div>
                  <div className="mt-1 text-sm text-slate-700">
                    Code: <span className="font-mono font-bold">{t.accessCode}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/admin/tests/${t.id}`}
                    className="inline-flex items-center justify-center rounded-lg px-4 py-2 uppercase text-sm lg:text-base font-semibold shadow-sm transition active:scale-[0.98] focus:outline-none focus:ring-4 focus:ring-white/40 bg-gray-900 text-white hover:bg-white/30 border border-white/20"
                  >
                    View
                  </Link>
                  <Link
                    href={`/admin/tests/${t.id}/edit`}
                    className="inline-flex items-center justify-center rounded-lg px-4 py-2 uppercase text-sm lg:text-base font-semibold shadow-sm transition active:scale-[0.98] focus:outline-none focus:ring-4 focus:ring-white/40 bg-gray-900 text-white hover:bg-white/30 border border-white/20"
                  >
                    Edit
                  </Link>
                  <Link
                    href={`/admin/tests/${t.id}/results`}
                    className="inline-flex items-center justify-center rounded-lg px-4 py-2 uppercase text-sm lg:text-base font-semibold shadow-sm transition active:scale-[0.98] focus:outline-none focus:ring-4 focus:ring-white/40 bg-gray-900 text-white hover:bg-white/30 border border-white/20"
                  >
                    Results
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white/40 p-6 text-slate-700">
            No tests yet. Create one to get an 8-digit access code.
          </div>
        )}
      </Card>
    </div>
  );
}
