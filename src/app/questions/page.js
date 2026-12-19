import Link from "next/link";
import Card from "@/components/Card";
import JsonLd from "@/components/JsonLd";
import { prisma } from "@/lib/prisma";
import { SUBJECTS } from "@/lib/game";
import { subjectToSlug } from "@/lib/seo";

export const metadata = {
  title: "Question Bank | AI Kids Quiz Learning",
  description: "Browse question bank topics by subject and grade.",
  keywords: ["question bank", "topics", "grades", "subjects"],
};

export default async function QuestionsIndexPage() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  let topics = [];
  if (prisma?.topic) {
    topics = await prisma.topic.findMany({
      where: { published: true },
      select: { subject: true },
    });
  }

  const counts = topics.reduce((acc, t) => {
    acc[t.subject] = (acc[t.subject] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="grid gap-6">
      <JsonLd
        id="schema-questions"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Question Bank | AI Kids Quiz Learning",
            url: `${baseUrl}/questions`,
            description: "Browse question bank topics by subject and grade.",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: "Questions",
                item: `${baseUrl}/questions`,
              },
            ],
          },
        ]}
      />

      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Question Bank</h1>
        <p className="text-white/90 text-sm">
          Pick a subject to explore grade-wise topic pages.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {SUBJECTS.map((subject) => {
          const slug = subjectToSlug(subject.id);
          const count = counts[subject.id] || 0;
          return (
            <Link key={subject.id} href={`/questions/${slug}`}>
              <Card className="p-6">
                <div className="text-sm font-semibold text-white/80">{count} topics</div>
                <div className="mt-2 text-xl font-extrabold text-white">{subject.id}</div>
                <div className="mt-1 text-white/90 text-sm">
                  Explore question topics by grade.
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
