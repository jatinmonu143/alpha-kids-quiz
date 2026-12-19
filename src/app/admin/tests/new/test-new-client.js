"use client";

import { useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";

export default function NewTestClient({
  defaultMode = "manual",
  postUrl = "/api/admin/tests",
  redirectBase = "/admin/tests",
  redirectOnCreate = true,
}) {
  const [term, setTerm] = useState("1st Term");
  const [title, setTitle] = useState("Term Test");
  const [subject, setSubject] = useState("Math");
  const [age, setAge] = useState(9);
  const [grade, setGrade] = useState(4);
  const [difficulty, setDifficulty] = useState("Mixed");
  const [count, setCount] = useState(10);
  const isAiPage = defaultMode === "ai";
  const [generationMode, setGenerationMode] = useState(isAiPage ? "all" : "missing");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const effectiveMode = isAiPage ? "all" : generationMode;

  const modeDescription =
    effectiveMode === "none"
      ? "Uses your existing question bank only. No AI questions will be generated."
      : effectiveMode === "missing"
        ? "Uses your question bank first, then fills any gaps with AI (or fallback)."
        : "Generates all questions with AI (or fallback) and then creates the test.";

  const actionLabel =
    effectiveMode === "all"
      ? "Generate & Create Test"
      : effectiveMode === "missing"
        ? "Create Test (Fill Missing)"
        : "Create Test";

  async function create() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const useAutoGenerate = isAiPage ? true : generationMode !== "none";
      const useForceGenerate = isAiPage ? true : generationMode === "all";
      const res = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term,
          title,
          subject,
          age,
          grade,
          difficulty,
          count,
          autoGenerate: useAutoGenerate,
          forceGenerate: useForceGenerate,
        }),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch (_) {
        data = { error: raw || "Create failed" };
      }
      if (!res.ok) throw new Error(data?.error || "Create failed");
      setMsg(`Created test. Access code: ${data.accessCode}`);
      if (redirectOnCreate && redirectBase) {
        setTimeout(() => {
          window.location.href = `${redirectBase}/${data.id}`;
        }, 600);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Create Test</h1>
        <p className="text-white/90 text-sm">Term-based tests with an 8-digit code.</p>
      </div>

      <Card className="p-6">
        {msg ? (
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800 text-sm">
            {msg}
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {error}
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">
            Term
            <select
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            >
              {["1st Term", "2nd Term", "3rd Term", "Final Term"].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Title
            <input
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Subject
            <select
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            >
              {SUBJECT_PICKER_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Age
            <NumberStepper value={age} onChange={setAge} min={5} max={18} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Grade
            <NumberStepper value={grade} onChange={setGrade} min={1} max={12} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Difficulty
            <select
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              {["Mixed", "Easy", "Medium", "Hard"].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Number of Questions
            <input
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              type="number"
              min={5}
              max={100}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            />
          </label>
        </div>

        {isAiPage ? (
          <div className="mt-4 rounded-2xl border border-white/50 bg-white/50 px-4 py-3 text-sm font-semibold text-slate-800">
            Question Source: Generate all questions with AI
          </div>
        ) : (
          <div className="mt-4 grid gap-2 rounded-2xl border border-white/50 bg-white/50 px-4 py-3 text-sm font-semibold text-slate-800">
            <div className="text-slate-900">Question Source</div>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="generation-mode"
                value="none"
                checked={effectiveMode === "none"}
                onChange={() => setGenerationMode("none")}
                className="h-4 w-4 accent-slate-900"
              />
              Use question bank only (no AI)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="generation-mode"
                value="missing"
                checked={effectiveMode === "missing"}
                onChange={() => setGenerationMode("missing")}
                className="h-4 w-4 accent-slate-900"
              />
              Fill missing with AI (recommended)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="generation-mode"
                value="all"
                checked={effectiveMode === "all"}
                onChange={() => setGenerationMode("all")}
                className="h-4 w-4 accent-slate-900"
              />
              Generate all questions with AI
            </label>
          </div>
        )}

        <div className="mt-4 grid gap-2">
          <Button variant="dark" disabled={busy} onClick={create}>
            {busy ? "Creating..." : actionLabel}
          </Button>
          <div className="text-xs text-slate-700">{modeDescription}</div>
          {effectiveMode !== "none" ? (
            <div className="text-xs text-slate-600">
              AI model is configured from server env (<span className="font-mono">AI_PROVIDER</span> and provider model env vars).
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
