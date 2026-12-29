import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/auth";
import { reviewItems, reviewModel } from "@/lib/content-safety";
import { prisma } from "@/lib/prisma";
import ReviewActions from "./review-actions";

export const metadata = { title: "Review content | AlphaKidsQuiz" };

export default async function ReviewPage({ searchParams }) {
  if (!await isAdminRequest()) redirect("/admin/login");
  const params = await searchParams;
  const kind = params?.kind === "passage" ? "passage" : "question";
  const state = ["blocked", "reported"].includes(params?.state) ? params.state : "pending";
  const after = typeof params?.after === "string" ? params.after : "";
  const rows = await reviewItems(reviewModel(prisma, kind), state, after);
  const href = changes => "/admin/review?" + new URLSearchParams({ kind, state, ...changes });
  const options = {
    kind: { question: "Questions", passage: "Stories" },
    state: { pending: "Pending", reported: "Reported", blocked: "Blocked" },
  };
  return (
    <div className="grid gap-5 text-white">
      <h1 className="text-3xl font-extrabold">Review content</h1>
      <p>Check the text, answers, age suitability and personal information before approving. Blocking an item also stops students from joining tests that use it.</p>
      {Object.entries(options).map(([field, labels]) => (
        <nav key={field} className="flex flex-wrap gap-2" aria-label={field}>
          {Object.entries(labels).map(([key, label]) => (
            <Link key={key} href={href({ [field]: key })}
              className={"rounded-full px-4 py-2 font-bold " + ([kind, state].includes(key) ? "bg-amber-300 text-slate-900" : "bg-slate-900")}>
              {label}
            </Link>
          ))}
        </nav>
      ))}
      {!rows.length && <p>No items in this queue.</p>}
      {rows.map(row => (
        <article key={row.id} className="grid gap-3 whitespace-pre-wrap break-words rounded-2xl bg-white p-5 text-slate-900 shadow-sm">
          <h2 className="text-lg font-bold">{row.subject} · Grade {row.grade} · {row.state}</h2>
          {!!row.reports.length && <strong>Reported for {row.reports.join(", ")}</strong>}
          {kind === "passage" && <><h3 className="font-bold">{row.title}</h3><p>{row.passage}</p></>}
          {(kind === "passage" ? row.questions : [row]).map((q, i) => (
            <div key={i} className="grid gap-1">
              <strong>{q.question}</strong>
              {["A", "B", "C", "D"].map(letter => <p key={letter}>{letter}. {q["option" + letter]}</p>)}
              <p className="font-semibold">Answer · {q.correctAnswer}</p>
              {q.explanation && <p>{q.explanation}</p>}
            </div>
          ))}
          <ReviewActions key={row.revision} kind={kind} id={row.id} revision={row.revision} blocked={row.state === "blocked"} />
        </article>
      ))}
      {rows.length === 20 && <Link className="font-bold underline" href={href({ after: rows.at(-1).id })}>Next page</Link>}
      {after && <Link className="font-bold underline" href={href({})}>First page</Link>}
    </div>
  );
}
