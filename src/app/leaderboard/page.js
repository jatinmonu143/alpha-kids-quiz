import Card from "@/components/Card";
import { prisma } from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import JsonLd from "@/components/JsonLd";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Leaderboard | AI Kids Quiz Learning",
  description:
    "See top quiz scores and celebrate student progress on the leaderboard.",
  keywords: ["leaderboard", "top scores", "kids quiz", "rankings"],
};

const getTopLeaderboard = unstable_cache(
  async () => {
    return prisma.leaderboard.findMany({
      orderBy: [{ score: "desc" }, { createdAt: "desc" }],
      take: 20,
    });
  },
  ["leaderboard-top-20"],
  { revalidate: 30 }
);

export default async function LeaderboardPage() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const rows = await getTopLeaderboard();

  return (
    <div className="grid gap-6">
      <JsonLd
        id="schema-leaderboard"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Leaderboard | AI Kids Quiz Learning",
            url: `${baseUrl}/leaderboard`,
            description: "See top quiz scores and celebrate student progress on the leaderboard.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
              {
                "@type": "ListItem",
                position: 2,
                name: "Leaderboard",
                item: `${baseUrl}/leaderboard`,
              },
            ],
          },
        ]}
      />
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Leaderboard</h1>
        <p className="text-white/90 text-sm">Top scores (sorted by highest %).</p>
      </div>

      <Card className="p-2">
        <div className="grid gap-2">
          {rows.length ? (
            rows.map((r, i) => (
              <div
                key={r.id}
                className="rounded-lg border border-white/60 bg-white/60 p-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-slate-900 text-white flex items-center justify-center font-extrabold">
                    {i + 1}
                  </div>
                  <div>
                    <div className="font-extrabold text-black">{r.studentName}</div>
                    <div className="text-xs text-gray-900">
                      {r.subject} · {new Date(r.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-black">{r.score}%</div>
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white/40 p-6 text-slate-700">
              No scores yet. Play a quiz to be the first!
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
