import Link from "next/link";
import { notFound } from "next/navigation";
import Card from "@/components/Card";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import JsonLd from "@/components/JsonLd";
import { prisma } from "@/lib/prisma";
import { MIN_QUESTIONS } from "@/lib/public-topics";
import { parseGradeSegment, slugToSubject, subjectToSlug } from "@/lib/seo";

export async function generateMetadata({ params }) {
  const resolved = params && typeof params.then === "function" ? await params : params;
  const subject = slugToSubject(resolved?.subject);
  const grade = parseGradeSegment(resolved?.grade);
  if (!subject || !grade) return { title: "Not Found | AI Kids Quiz Learning" };

  if (!prisma?.topic) {
    return {
      title: `${subject} Grade ${grade} Questions | AI Kids Quiz Learning`,
      description: `Practice ${subject} questions for Grade ${grade}.`,
    };
  }

  const topic = await prisma.topic.findFirst({
    where: { subject, grade, slug: resolved?.slug, published: true },
  });

  if (!topic) return { title: "Not Found | AI Kids Quiz Learning" };

  return {
    title:
      topic.metaTitle ||
      `${subject} Grade ${grade} ${topic.title} Questions (with Answers)`,
    description:
      topic.metaDescription ||
      topic.intro ||
      `Practice ${subject} Grade ${grade} ${topic.title} questions with answers.`,
  };
}

export default async function TopicQuestionsPage({ params }) {
  const resolved = params && typeof params.then === "function" ? await params : params;
  const subject = slugToSubject(resolved?.subject);
  const grade = parseGradeSegment(resolved?.grade);
  if (!subject || !grade) notFound();

  if (!prisma?.topic) notFound();

  const topic = await prisma.topic.findFirst({
    where: { subject, grade, slug: resolved?.slug, published: true },
  });
  if (!topic) notFound();

  const questions = await prisma.question.findMany({
    where: { topicId: topic.id, reviewState: "approved" },
    orderBy: { createdAt: "asc" },
  });

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL;

  return (
    <div className="grid gap-6">
      <JsonLd
        id="schema-topic"
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: topic.title,
            url: `${baseUrl}/questions/${subjectToSlug(subject)}/grade-${grade}/${topic.slug}`,
            description:
              topic.intro ||
              `Practice ${subject} Grade ${grade} ${topic.title} questions with answers.`,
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
              {
                "@type": "ListItem",
                position: 4,
                name: topic.title,
                item: `${baseUrl}/questions/${subjectToSlug(subject)}/grade-${grade}/${topic.slug}`,
              },
            ],
          },
          questions.length
            ? {
                "@context": "https://schema.org",
                "@type": "ItemList",
                name: `${topic.title} Questions`,
                itemListElement: questions.slice(0, 50).map((q, index) => ({
                  "@type": "ListItem",
                  position: index + 1,
                  name: q.question,
                })),
              }
            : null,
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
          <li>
            <Link
              className="hover:text-white"
              href={`/questions/${subjectToSlug(subject)}/grade-${grade}`}
            >
              Grade {grade}
            </Link>
          </li>
          <li>/</li>
          <li className="text-white">{topic.title}</li>
        </ol>
      </nav>

      <div className="text-white">
        <h1 className="text-3xl font-extrabold">{topic.title}</h1>
        <p className="text-white/90 text-sm">
          {subject} · Grade {grade}
        </p>
        {topic.intro ? (
          <p className="mt-2 text-white/90 text-sm">{topic.intro}</p>
        ) : null}
      </div>

      {questions.length < MIN_QUESTIONS ? (
        <Card className="p-6 text-white">
          <div className="text-lg font-extrabold">More questions coming soon</div>
          <p className="text-white/80 text-sm">
            We are adding more questions to this topic.
          </p>
        </Card>
      ) : null}

      <div className="grid gap-4">
        {questions.map((q, idx) => (
          <Card key={q.id} className="p-6">
            <div className="text-xs font-bold text-gray-900">
              Question {idx + 1} · {q.difficulty}
            </div>
            <MathFieldDisplay
              value={q.question || ""}
              mode={q.questionMode}
              className="mt-2 text-lg font-extrabold text-black"
              minHeight="2rem"
              style={{ fontSize: "inherit", fontWeight: "inherit" }}
            />
            <div className="mt-3 grid gap-2 text-sm text-gray-900 md:grid-cols-2">
              <div className="flex items-baseline gap-1">
                <span>A)</span>
                <MathFieldDisplay
                  value={q.optionA || ""}
                  mode={q.optionAMode}
                  inline
                  className="pointer-events-none select-none"
                  style={{ fontSize: "inherit", fontWeight: "inherit" }}
                />
              </div>
              <div className="flex items-baseline gap-1">
                <span>B)</span>
                <MathFieldDisplay
                  value={q.optionB || ""}
                  mode={q.optionBMode}
                  inline
                  className="pointer-events-none select-none"
                  style={{ fontSize: "inherit", fontWeight: "inherit" }}
                />
              </div>
              <div className="flex items-baseline gap-1">
                <span>C)</span>
                <MathFieldDisplay
                  value={q.optionC || ""}
                  mode={q.optionCMode}
                  inline
                  className="pointer-events-none select-none"
                  style={{ fontSize: "inherit", fontWeight: "inherit" }}
                />
              </div>
              <div className="flex items-baseline gap-1">
                <span>D)</span>
                <MathFieldDisplay
                  value={q.optionD || ""}
                  mode={q.optionDMode}
                  inline
                  className="pointer-events-none select-none"
                  style={{ fontSize: "inherit", fontWeight: "inherit" }}
                />
              </div>
            </div>
            <div className="mt-3 text-sm font-bold text-black">
              Answer:{" "}
              <span className="rounded-full bg-slate-900/5 px-3 py-1">
                {q.correctAnswer}
              </span>
            </div>
            {q.explanation ? (
              <div className="mt-3 rounded-lg border border-white/50 bg-white/70 p-3">
                <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Explanation
                </div>
                <MathFieldDisplay
                  value={q.explanation || ""}
                  mode={q.explanationMode}
                  className="mt-1 text-sm font-semibold text-slate-900"
                  minHeight="1.5rem"
                  style={{ fontSize: "inherit", fontWeight: "inherit" }}
                />
              </div>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  );
}
