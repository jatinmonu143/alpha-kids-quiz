import Link from "next/link";
import { notFound } from "next/navigation";
import Card from "@/components/Card";
import JsonLd from "@/components/JsonLd";
import { prisma } from "@/lib/prisma";
import { slugToSubject, subjectToSlug } from "@/lib/seo";

export async function generateMetadata({ params }) {
  const resolved = params && typeof params.then === "function" ? await params : params;
  const subject = slugToSubject(resolved?.subject);
  if (!subject) {
    return { title: "Not Found | AI Kids Quiz Learning" };
  }
  return {
    title: `${subject} Question Bank | AI Kids Quiz Learning`,
    description: `Browse ${subject} topics by grade.`,
  };
}

export default async function SubjectQuestionsPage({ params }) {
  const resolved = params && typeof params.then === "function" ? await params : params;
  const subject = slugToSubject(resolved?.subject);
  if (!subject) notFound();

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  let topics = [];
  if (prisma?.topic) {
    topics = await prisma.topic.findMany({
      where: { subject, published: true },
      select: { grade: true },
    });
  }

  const gradeCounts = topics.reduce((acc, t) => {
    acc[t.grade] = (acc[t.grade] || 0) + 1;
    return acc;
  }, {});
  const grades = Object.keys(gradeCounts)
    .map((g) => Number(g))
    .sort((a, b) => a - b);

  return (
    <div className="grid gap-6">
      <JsonLd
        id="schema-subject"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: `${subject} Question Bank`,
            url: `${baseUrl}/questions/${subjectToSlug(subject)}`,
            description: `Browse ${subject} topics by grade.`,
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
              {
                "@type": "ListItem",
                position: 2,
                name: subject,
                item: `${baseUrl}/questions/${subjectToSlug(subject)}`,
              },
            ],
          },
        ]}
      />

      <nav aria-label="Breadcrumb" className="text-xs text-white/80">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link className="hover:text-white" href="/questions">
              Questions
            </Link>
          </li>
          <li>/</li>
          <li className="text-white">{subject}</li>
        </ol>
      </nav>

      <div className="text-white">
        <h1 className="text-3xl font-extrabold">{subject} Question Bank</h1>
        <p className="text-white/90 text-sm">Choose a grade to view topics.</p>
      </div>

      {grades.length === 0 ? (
        <Card className="p-6 text-white">
          <div className="text-lg font-extrabold">Topics coming soon</div>
          <p className="text-white/80 text-sm">
            There are no published topics for this subject yet.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {grades.map((grade) => (
            <Link key={grade} href={`/questions/${subjectToSlug(subject)}/grade-${grade}`}>
              <Card className="p-6">
                <div className="text-sm font-semibold text-white/80">
                  {gradeCounts[grade]} topics
                </div>
                <div className="mt-2 text-xl font-extrabold text-white">Grade {grade}</div>
                <div className="mt-1 text-white/90 text-sm">Explore topics</div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
