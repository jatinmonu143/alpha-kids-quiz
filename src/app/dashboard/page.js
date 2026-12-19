import { redirect } from "next/navigation";
import Card from "@/components/Card";
import Button from "@/components/Button";
import JsonLd from "@/components/JsonLd";
import { prisma } from "@/lib/prisma";
import { getCurrentStudent } from "@/lib/auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Student Dashboard | AI Kids Quiz Learning",
  description: "View your progress, stars, level, badges, and recent attempts.",
  keywords: ["student dashboard", "progress", "stars", "level", "badges"],
};

export default async function StudentDashboardPage() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const [attempts, badges] = await Promise.all([
    prisma.quizAttempt.findMany({
      where: { studentId: student.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.studentBadge.findMany({
      where: { studentId: student.id },
      include: { badge: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <div className="grid gap-6">
      <JsonLd
        id="schema-dashboard"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Student Dashboard | AI Kids Quiz Learning",
            url: `${baseUrl}/dashboard`,
            description: "View your progress, stars, level, badges, and recent attempts.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              { "@type": "ListItem", position: 2, name: "Dashboard", item: `${baseUrl}/dashboard` },
            ],
          },
        ]}
      />

      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Welcome, {student.name}</h1>
        <p className="text-white/90 text-sm">Track your learning progress and achievements.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-6">
          <div className="text-sm font-extrabold text-white/90">Stars</div>
          <div className="mt-2 text-4xl font-extrabold">⭐ {student.stars}</div>
        </Card>
        <Card className="p-6">
          <div className="text-sm font-extrabold text-white/90">Level</div>
          <div className="mt-2 text-4xl font-extrabold">🏅 {student.level}</div>
        </Card>
        <Card className="p-6">
          <div className="text-sm font-extrabold text-white/90">Badges</div>
          <div className="mt-2 text-4xl font-extrabold">🎖️ {badges.length}</div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xl font-extrabold">Recent Attempts</div>
              <div className="text-white/90 text-sm">Your last 20 quiz/daily submissions.</div>
            </div>
          </div>

          <div className="mt-4 grid gap-2">
            {attempts.length ? (
              attempts.map((a) => {
                const percent = a.total ? Math.round((a.score / a.total) * 100) : 0;
                return (
                  <div
                    key={a.id}
                    className="rounded-lg border border-white/50 bg-white/60 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900">
                        {a.mode === "daily" ? "Daily Challenge" : "Quiz"} · {a.subject}
                      </div>
                      <div className="text-[11px] text-slate-900/80">
                        {new Date(a.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-slate-900 font-extrabold shrink-0">
                      {a.score}/{a.total} ({percent}%)
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="rounded-lg border border-dashed border-white/50 bg-white/40 p-5 text-white/90">
                No attempts yet. Start with a quiz!
              </div>
            )}
          </div>
        </Card>

        <Card className="p-6">
          <div>
            <div className="text-xl font-extrabold">Badges</div>
            <div className="text-white/90 text-sm">Rewards you’ve earned.</div>
          </div>

          <div className="mt-4 grid gap-2">
            {badges.length ? (
              badges.map((b) => (
                <div
                  key={b.id}
                  className="rounded-lg border border-white/50 bg-white/60 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-900">{b.badge?.name || "Badge"}</div>
                    <div className="text-[11px] text-slate-900/80">
                      {new Date(b.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-2xl">{b.badge?.icon || "🏆"}</div>
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-dashed border-white/50 bg-white/40 p-5 text-white/90">
                No badges yet. Keep playing to earn your first one!
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
