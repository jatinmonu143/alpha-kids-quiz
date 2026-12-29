import { NextResponse } from "next/server";
import { SUBJECTS } from "@/lib/game";
import { prisma } from "@/lib/prisma";
import { listedTopics, MIN_QUESTIONS } from "@/lib/public-topics";
import { normalizeQuestionFieldModes, QUESTION_FIELD_NAMES } from "@/lib/question-fields";

const pageSize = 10;
const fields = Object.fromEntries(
  QUESTION_FIELD_NAMES.flatMap((name) => [[name, true], [name + "Mode", true]])
);

function response(body, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

// Mirror the four public /questions pages. Never fetch the admin bank or
// accept a question ID from a caller to look up an answer.
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const subject = params.get("subject");
  const grade = Number(params.get("grade"));
  const slug = params.get("slug");
  const page = Number(params.get("page") ?? 1);
  if (
    (subject !== null && !SUBJECTS.some((s) => s.id === subject)) ||
    (params.has("grade") && (!subject || !Number.isInteger(grade) || grade < 1 || grade > 12)) ||
    (slug !== null && (!grade || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))) ||
    (params.has("page") && (!slug || !Number.isInteger(page) || page < 1 || page > 1000000))
  ) return response({ error: "Invalid question bank selection." }, 400);

  try {
    if (!subject) {
      const rows = await prisma.topic.groupBy({
        by: ["subject"], where: { published: true }, _count: true,
      });
      return response({
        subjects: SUBJECTS.map(({ id }) => ({
          subject: id, count: rows.find((r) => r.subject === id)?._count ?? 0,
        })),
      });
    }
    if (!grade) {
      const rows = await prisma.topic.groupBy({
        by: ["grade"], where: { published: true, subject }, _count: true,
        orderBy: { grade: "asc" },
      });
      return response({ grades: rows.map((r) => ({ grade: r.grade, count: r._count })) });
    }
    if (!slug) {
      const topics = await listedTopics(prisma, subject, grade);
      return response({
        topics: topics.map(({ title, slug, intro, _count }) => ({
          title, slug, intro, count: _count.questions,
        })),
      });
    }
    const topic = await prisma.topic.findFirst({
      where: { subject, grade, slug, published: true },
      select: {
        title: true, intro: true, _count: { select: { questions: { where: { reviewState: "approved" } } } },
        questions: {
          where: { reviewState: "approved" },
          select: { id: true, difficulty: true, correctAnswer: true, ...fields },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          skip: (page - 1) * pageSize, take: pageSize,
        },
      },
    });
    if (!topic) return response({ error: "Topic unavailable." }, 404);
    const total = topic._count.questions;
    return response({
      title: topic.title, intro: topic.intro, total, page, pageSize,
      comingSoon: total < MIN_QUESTIONS,
      questions: topic.questions.map((q) => ({ ...q, ...normalizeQuestionFieldModes(q) })),
    });
  } catch {
    return response({ error: "Could not load the question bank." }, 500);
  }
}
