import Link from "next/link";
import { policies, privacyEmail } from "@/lib/policies";

export default function PolicyPage({ kind }) {
  const { title, sections } = policies[kind];
  return (
    <article className="mx-auto grid max-w-3xl gap-5">
      <header className="text-white">
        <p className="font-bold">AlphaKidsQuiz</p>
        <h1 className="text-3xl font-extrabold">{title}</h1>
      </header>
      <div className="grid gap-6 rounded-2xl bg-white/95 p-6 text-slate-800 shadow-lg md:p-9">
        {sections.map(([heading, text]) => (
          <section key={heading}>
            <h2 className="mb-1 text-lg font-extrabold text-indigo-900">{heading}</h2>
            <p className="leading-7">{text}</p>
          </section>
        ))}
        {privacyEmail && <a className="break-all text-indigo-800 underline" href={`mailto:${privacyEmail}`}>{privacyEmail}</a>}
        <Link href="/delete-account" className="justify-self-start rounded-xl bg-slate-900 px-5 py-3 font-bold text-white">
          Delete account
        </Link>
      </div>
    </article>
  );
}
