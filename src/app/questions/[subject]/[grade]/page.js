import Link from "next/link";
import { notFound } from "next/navigation";
import Card from "@/components/Card";
import JsonLd from "@/components/JsonLd";
import { prisma } from "@/lib/prisma";
import { parseGradeSegment, slugToSubject, subjectToSlug, topicPath } from "@/lib/seo";

const MIN_QUESTIONS = 5;

export async function generateMetadata({ params }) {
  const resolved = params && typeof params.then === "function" ? await params : params;
  const subject = slugToSubject(resolved?.subject);
  const grade = parseGradeSegment(resolved?.grade);
  if (!subject || !grade) {
    return { title: "Not Found | AI Kids Quiz Learning" };
  }
  return {
    title: `${subject} Grade ${grade} Topics | AI Kids Quiz Learning`,
    description: `Browse ${subject} Grade ${grade} question topics with answers.`,
  };
}

export default async function GradeQuestionsPage({ params }) {
  const resolved = params && typeof params.then === "function" ? await params : params;
  const subject = slugToSubject(resolved?.subject);
  const grade = parseGradeSegment(resolved?.grade);
  if (!subject || !grade) notFound();

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
  let topics = [];
  if (prisma?.topic) {
    topics = await prisma.topic.findMany({
      where: { subject, grade, published: true },
      include: { _count: { select: { questions: true } } },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    });
  }

  const visible = topics.filter((t) => t._count.questions >= MIN_QUESTIONS);

  return (
    <div className="grid gap-6">
      <JsonLd
        id="schema-grade"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: `${subject} Grade ${grade} Topics`,
            url: `${baseUrl}/questions/${subjectToSlug(subject)}/grade-${grade}`,
            description: `Browse ${subject} Grade ${grade} question topics with answers.`,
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
              {
                "@type": "ListItem",
                position: 3,
                name: `Grade ${grade}`,
                item: `${baseUrl}/questions/${subjectToSlug(subject)}/grade-${grade}`,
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
          <li>
            <Link
              className="hover:text-white"
              href={`/questions/${subjectToSlug(subject)}`}
            >
              {subject}
            </Link>
          </li>
          <li>/</li>
          <li className="text-white">Grade {grade}</li>
        </ol>
      </nav>

      <div className="text-white">
        <h1 className="text-3xl font-extrabold">
          {subject} Grade {grade} Topics
        </h1>
        <p className="text-white/90 text-sm">Choose a topic to view questions.</p>
      </div>

      {visible.length === 0 ? (
        <Card className="p-6 text-white">
          <div className="text-lg font-extrabold">Topics coming soon</div>
          <p className="text-white/80 text-sm">
            There are no published topics with enough questions yet.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((topic) => (
            <Link
              key={topic.id}
              href={topicPath(subject, grade, topic.slug)}
            >
              <Card className="p-6">
                <div className="text-sm font-semibold text-white/80">
                  {topic._count.questions} questions
                </div>
                <div className="mt-2 text-xl font-extrabold text-white">{topic.title}</div>
                {topic.intro ? (
                  <div className="mt-1 text-white/90 text-sm">{topic.intro}</div>
                ) : null}
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
