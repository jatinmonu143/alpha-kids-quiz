"use client";

import { useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";

export default function AiQuizGeneratorClient() {
  const [subject, setSubject] = useState("Math");
  const [difficulty, setDifficulty] = useState("Easy");
  const [age, setAge] = useState(9);
  const [grade, setGrade] = useState(4);
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/ai/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, difficulty, age, grade, count }),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch (_) {
        data = { error: raw || "Generation failed" };
      }
      if (!res.ok) throw new Error(data?.error || "Generation failed");
      setMsg(
        `Saved ${data.created} questions for ${subject}.` +
          (data.fallbackUsed ? " (Fallback mode used)" : "")
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">AI Quiz Question Generator</h1>
        <p className="text-white/90 text-sm">Generate MCQs for kids age 9 in JSON format.</p>
      </div>

      <Card className="p-6">
        {msg ? (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800 text-sm">
            {msg}
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {error}
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-5">
          <label className="grid gap-1 text-sm font-semibold">
            Subject
            <select
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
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
            Difficulty
            <select
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              {["Easy", "Medium", "Hard"].map((d) => (
                <option key={d} value={d}>
                  {d}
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
            Number of Questions
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              type="number"
              min={1}
              max={100}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="mt-4">
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <Button disabled={busy} variant="primary" onClick={generate}>
            {busy ? "Generating..." : "Generate & Save"}
            </Button>
          </div>
          <div className="mt-2 text-xs text-slate-600">
            AI model is configured from server env (<span className="font-mono">AI_PROVIDER</span> and provider model env vars).
          </div>
        </div>

        <div className="mt-4 text-xs text-slate-700">
          Tip: Set your API key in <span className="font-mono">.env.local</span> as{" "}
          <span className="font-mono">OPENAI_API_KEY</span>.
        </div>
      </Card>
    </div>
  );
}
