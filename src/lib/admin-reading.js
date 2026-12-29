import { contentFields, unsafeText } from "@/lib/content-safety";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const clean = (value) => typeof value === "string" ? value.trim() : "";
const invalid = (error) => NextResponse.json({ error }, { status: 400 });

export function readingQuestion(raw) {
  const fields = ["question", "optionA", "optionB", "optionC", "optionD"];
  const values = Object.fromEntries(fields.map((key) => [key, clean(raw?.[key])]));
  const correctAnswer = clean(raw?.correctAnswer).toUpperCase();
  if (!/^[A-D]$/.test(correctAnswer) || !Object.values(values).every(Boolean)) return null;
  return { ...values, correctAnswer };
}

export async function savePassage(req, id = null) {
  const body = await req.json().catch(() => null);
  const title = clean(body?.title);
  const passage = clean(body?.passage);
  if (!title || !passage) return invalid("Title and passage are required.");
  const age = Number(body.age ?? 9);
  const grade = Number(body.grade ?? 4);
  if (!Number.isInteger(grade) || grade < 1 || grade > 12 ||
      !Number.isInteger(age) || age < 5 || age > 18) return invalid("Invalid age or grade.");
  if (!Array.isArray(body.questions) || body.questions.length < 3 || body.questions.length > 5) {
    return invalid("Provide three to five questions.");
  }
  const questions = body.questions.map(readingQuestion);
  if (questions.some((q) => !q)) return invalid("Every question needs four options and a correct answer.");
  const youtubeVideoId = clean(body.youtubeVideoId) || null;
  const youtubeCredit = youtubeVideoId ? clean(body.youtubeCredit) || null : null;
  const youtubeCreditUrl = youtubeVideoId ? clean(body.youtubeCreditUrl) || null : null;
  if (youtubeVideoId && !/^[\w-]{11}$/.test(youtubeVideoId)) return invalid("Use an 11-character YouTube video ID.");
  if (youtubeCreditUrl) {
    const url = URL.parse(youtubeCreditUrl);
    if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) {
      return invalid("Use a valid video credit URL.");
    }
  }
  const data = {
    title, passage, age, grade, subject: "Reading", questions,
    youtubeVideoId, youtubeCredit, youtubeCreditUrl,
  };
  if (unsafeText(contentFields(data))) return NextResponse.json({ code: "CONTENT_SAFETY", error: "Remove unsafe text or contact information." }, { status: 400 });
  try {
    const saved = id ? await prisma.readingPassage.update({ where: { id }, data: { ...data, revision: { increment: 1 } } })
      : await prisma.readingPassage.create({ data });
    return NextResponse.json({ ok: true, passage: saved });
  } catch (e) {
    if (e.code === "P2025") return NextResponse.json({ error: "Passage not found." }, { status: 404 });
    return NextResponse.json({ error: "Unable to save passage." }, { status: 500 });
  }
}
