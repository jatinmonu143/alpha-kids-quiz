"use client";

import { useEffect, useMemo, useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";

function safeJson(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return { error: raw || "Request failed" };
  }
}

export default function ManualTestClient() {
  const [term, setTerm] = useState("1st Term");
  const [title, setTitle] = useState("Manual Term Test");
  const [subject, setSubject] = useState("Math");
  const [grade, setGrade] = useState(4);
  const [difficulty, setDifficulty] = useState("Mixed");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const [pool, setPool] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);

  const [addQuestion, setAddQuestion] = useState(null);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState("");

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  async function loadPool() {
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/questions", { cache: "no-store" });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Failed to load questions");
      setPool(Array.isArray(data.questions) ? data.questions : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPool();
  }, []);

  const filteredPool = useMemo(() => {
    const expectedDifficulty = difficulty === "Mixed" ? null : difficulty;
    return pool.filter((q) => {
      if (q.subject !== subject) return false;
      if (Number(q.grade) !== Number(grade)) return false;
      if (expectedDifficulty && q.difficulty !== expectedDifficulty) return false;
      return true;
    });
  }, [pool, subject, grade, difficulty]);

  function toggleQuestion(id) {
    setSelectedIds((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return Array.from(s);
    });
  }

  async function createTest() {
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term,
          title,
          subject,
          grade,
          difficulty,
          questionIds: selectedIds,
          autoGenerate: false,
          forceGenerate: false,
          allowFallback: false,
        }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Create failed");
      setMsg(`Created test. Access code: ${data.accessCode}`);
      setTimeout(() => {
        window.location.href = `/admin/tests/${data.id}`;
      }, 600);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function createQuestion() {
    if (!addQuestion) return;
    setAddBusy(true);
    setAddError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addQuestion),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Create failed");
      const created = data.question;
      setPool((prev) => [created, ...prev]);
      setSelectedIds((prev) => (prev.includes(created.id) ? prev : [created.id, ...prev]));
      setMsg("Question added and selected.");
      setAddQuestion(null);
    } catch (e) {
      setAddError(e.message);
    } finally {
      setAddBusy(false);
    }
  }

  if (loading) {
    return <div className="text-white font-extrabold text-2xl">Loading questions...</div>;
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Create Manual Test</h1>
        <p className="text-white/90 text-sm">Pick the exact questions you want (no AI).</p>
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
              onChange={(e) => {
                setSubject(e.target.value);
                setSelectedIds([]);
              }}
            >
              {SUBJECT_PICKER_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Grade
            <NumberStepper
              value={grade}
              onChange={(v) => {
                setGrade(v);
                setSelectedIds([]);
              }}
              min={1}
              max={12}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Difficulty
            <select
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value);
                setSelectedIds([]);
              }}
            >
              {["Mixed", "Easy", "Medium", "Hard"].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="text-sm font-bold text-slate-800">
            Selected: <span className="font-extrabold">{selectedIds.length}</span> (min 5, max 100)
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="dark"
              className="text-slate-900"
              onClick={() =>
                setAddQuestion({
                  subject,
                  grade,
                  difficulty: difficulty === "Mixed" ? "Easy" : difficulty,
                  question: "",
                  optionA: "",
                  optionB: "",
                  optionC: "",
                  optionD: "",
                  correctAnswer: "A",
                })
              }
            >
              + Add Question
            </Button>
            <Button variant="ghost" className="text-slate-900" onClick={loadPool}>
              Refresh Pool
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          {filteredPool.length ? (
            filteredPool.slice(0, 200).map((q) => {
              const selected = selectedSet.has(q.id);
              return (
                <div
                  key={q.id}
                  className={`rounded-2xl border p-4 transition ${
                    selected
                      ? "border-emerald-300 bg-emerald-50"
                      : "border-white/60 bg-white/60 hover:bg-white/80"
                  }`}
                >
                  <button type="button" className="w-full text-left" onClick={() => toggleQuestion(q.id)}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs font-bold text-gray-900">
                        {q.subject} · Grade {q.grade} · {q.difficulty}
                      </div>
                      <div className="text-xs font-extrabold">{selected ? "Selected" : "Tap to select"}</div>
                    </div>
                    <div className="mt-1 font-extrabold text-black">{q.question}</div>
                    <div className="mt-2 grid gap-1 text-sm text-slate-700 md:grid-cols-2">
                      <div>A) {q.optionA}</div>
                      <div>B) {q.optionB}</div>
                      <div>C) {q.optionC}</div>
                      <div>D) {q.optionD}</div>
                    </div>
                    <div className="mt-2 text-xs font-bold text-slate-700">Correct: {q.correctAnswer}</div>
                  </button>
                </div>
              );
            })
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/40 p-6 text-slate-700">
              No questions match these filters. Add questions in Admin → Questions, or click &quot;+ Add Question&quot;.
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-2 md:flex-row md:justify-end">
          <Button variant="dark" disabled={saving} onClick={createTest}>
            {saving ? "Creating..." : "Create Manual Test"}
          </Button>
        </div>
      </Card>

      {addQuestion ? (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm">
          <div className="h-full w-full overflow-y-auto p-4 md:p-8">
            <div className="mx-auto w-full max-w-3xl rounded-3xl bg-white shadow-2xl border border-white/60 overflow-hidden flex flex-col max-h-[90vh] min-h-0">
              <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white/95 px-6 py-4">
                <div>
                  <div className="text-xl md:text-2xl font-extrabold">Add Question</div>
                  <div className="text-xs text-gray-700">This will be added to the question bank.</div>
                </div>
                <button
                  type="button"
                  className="rounded-2xl px-3 py-2 text-slate-700 hover:bg-slate-100 active:scale-[0.99]"
                  onClick={() => setAddQuestion(null)}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5" style={{ scrollbarGutter: "stable" }}>
                {addError ? (
                  <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
                    {addError}
                  </div>
                ) : null}

                <div className="grid gap-3">
                  <label className="grid gap-1 text-sm font-semibold">
                    Question
                    <textarea
                      className="min-h-24 rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                      value={addQuestion.question}
                      onChange={(e) => setAddQuestion((q2) => ({ ...q2, question: e.target.value }))}
                    />
                  </label>

                  <div className="grid gap-3 md:grid-cols-2">
                    {["A", "B", "C", "D"].map((k) => (
                      <label key={k} className="grid gap-1 text-sm font-semibold">
                        Option {k}
                        <input
                          className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                          value={addQuestion[`option${k}`]}
                          onChange={(e) =>
                            setAddQuestion((q2) => ({ ...q2, [`option${k}`]: e.target.value }))
                          }
                        />
                      </label>
                    ))}
                  </div>

                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="grid gap-1 text-sm font-semibold">
                      Correct Answer
                      <select
                        className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                        value={addQuestion.correctAnswer}
                        onChange={(e) => setAddQuestion((q2) => ({ ...q2, correctAnswer: e.target.value }))}
                      >
                        {["A", "B", "C", "D"].map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              </div>

              <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white/95 px-6 py-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-end">
                  <Button variant="ghost" className="text-slate-900" onClick={() => setAddQuestion(null)} disabled={addBusy}>
                    Cancel
                  </Button>
                  <Button variant="dark" onClick={createQuestion} disabled={addBusy}>
                    {addBusy ? "Saving..." : "Save Question"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
