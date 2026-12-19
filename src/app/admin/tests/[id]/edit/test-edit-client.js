"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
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

export default function EditTestClient() {
  const params = useParams();
  const id = params?.id;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const [test, setTest] = useState(null);
  const [pool, setPool] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [term, setTerm] = useState("1st Term");
  const [title, setTitle] = useState("Term Test");
  const [subject, setSubject] = useState("Math");
  const [grade, setGrade] = useState(4);
  const [difficulty, setDifficulty] = useState("Mixed");
  const [editQuestion, setEditQuestion] = useState(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [addQuestion, setAddQuestion] = useState(null);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState("");

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  async function load() {
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch(`/api/admin/tests/${id}?includeQuestions=1`);
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Failed to load");
      setTest(data.test);
      setPool(data.pool || []);
      const ids = Array.isArray(data.test?.questionIds) ? data.test.questionIds : [];
      setSelectedIds(ids);
      setTerm(data.test.term || "1st Term");
      setTitle(data.test.title || "Term Test");
      setSubject(data.test.subject || "Math");
      setGrade(Number(data.test.grade || 4));
      setDifficulty(data.test.difficulty || "Mixed");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!id) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function toggleQuestion(qid) {
    setSelectedIds((prev) => {
      const s = new Set(prev);
      if (s.has(qid)) s.delete(qid);
      else s.add(qid);
      return Array.from(s);
    });
  }

  async function saveQuestionEdits() {
    if (!editQuestion?.id) return;
    setEditBusy(true);
    setEditError("");
    try {
      const res = await fetch("/api/admin/questions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editQuestion.id,
          subject: editQuestion.subject,
          grade: editQuestion.grade,
          difficulty: editQuestion.difficulty,
          question: editQuestion.question,
          optionA: editQuestion.optionA,
          optionB: editQuestion.optionB,
          optionC: editQuestion.optionC,
          optionD: editQuestion.optionD,
          correctAnswer: editQuestion.correctAnswer,
        }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Save failed");
      const updated = data.question;
      setPool((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
      setMsg("Question updated.");
      setEditQuestion(null);
    } catch (e) {
      setEditError(e.message);
    } finally {
      setEditBusy(false);
    }
  }

  async function save() {
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch(`/api/admin/tests/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term,
          title,
          subject,
          grade,
          difficulty,
          questionIds: selectedIds,
        }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Save failed");
      setMsg("Saved changes.");
      setTest(data.test);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function createAndAddQuestion() {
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
      setMsg("New question added to this test.");
      setAddQuestion(null);
    } catch (e) {
      setAddError(e.message);
    } finally {
      setAddBusy(false);
    }
  }

  if (loading) {
    return <div className="text-white font-extrabold text-2xl">Loading test...</div>;
  }
  if (error) {
    return (
      <Card className="p-6">
        <div className="text-rose-700 font-extrabold">Error</div>
        <div className="text-slate-700">{error}</div>
      </Card>
    );
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Edit Test</h1>
        <p className="text-white/90 text-sm">
          Code <span className="font-mono">{test?.accessCode}</span>
        </p>
      </div>

      <Card className="p-6">
        {msg ? (
          <div className="mb-4 rounded-lg text-black border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800 text-sm">
            {msg}
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 rounded-lg text-black border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {error}
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">
            Term
            <select
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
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
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
            />
          </label>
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
            Grade
            <NumberStepper value={grade} onChange={setGrade} min={1} max={12} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Difficulty
            <select
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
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
        </div>

        <div className="mt-4 flex flex-col gap-2 md:flex-row">
          <Button variant="dark" disabled={saving} onClick={save}>
            {saving ? "Saving..." : "Save Test"}
          </Button>
          <Button
            variant="ghost"
            className="text-slate-900"
            onClick={() => (window.location.href = `/admin/tests/${id}`)}
          >
            Back
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-xl font-extrabold">Questions</div>
            <div className="text-sm text-slate-700">
              Selected: <span className="font-bold">{selectedIds.length}</span>
            </div>
          </div>
          <div className="flex flex-col gap-2 md:items-end">
            <div className="text-xs text-gray-900">Tip: Select/unselect questions from the pool below.</div>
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
              + Add New Question
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-2">
          {pool.map((q) => {
            const selected = selectedSet.has(q.id);
            return (
              <div
                key={q.id}
                className={`rounded-lg border p-4 transition ${
                  selected
                    ? "border-emerald-300 bg-emerald-50"
                    : "border-white/60 bg-white/60 hover:bg-white/80"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleQuestion(q.id)}
                    className="text-left flex-1"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs font-bold text-gray-900">
                        {q.subject} · Grade {q.grade} · {q.difficulty}
                      </div>
                      <div className="text-xs font-extrabold">
                        {selected ? "Selected" : "Tap to select"}
                      </div>
                    </div>
                    <div className="mt-1 font-extrabold text-black">{q.question}</div>
                    <div className="mt-2 grid gap-1 text-sm text-slate-700 md:grid-cols-2">
                      <div>A) {q.optionA}</div>
                      <div>B) {q.optionB}</div>
                      <div>C) {q.optionC}</div>
                      <div>D) {q.optionD}</div>
                    </div>
                    <div className="mt-2 text-xs font-bold text-slate-700">
                      Correct: {q.correctAnswer}
                    </div>
                  </button>

                  <Button
                    variant="dark"
                    className="text-slate-900"
                    onClick={() =>
                      setEditQuestion({
                        id: q.id,
                        subject: q.subject,
                        grade: q.grade,
                        difficulty: q.difficulty,
                        question: q.question,
                        optionA: q.optionA,
                        optionB: q.optionB,
                        optionC: q.optionC,
                        optionD: q.optionD,
                        correctAnswer: q.correctAnswer,
                      })
                    }
                  >
                    Edit
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {editQuestion ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 md:items-center">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-2xl border border-white/60">
            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xl font-extrabold">Edit Question</div>
                  <div className="text-xs text-gray-900">ID: {editQuestion.id}</div>
                </div>
                <button
                  type="button"
                  className="rounded-xl px-3 py-2 text-slate-700 hover:bg-slate-100"
                  onClick={() => setEditQuestion(null)}
                >
                  Close
                </button>
              </div>

              {editError ? (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
                  {editError}
                </div>
              ) : null}

              <div className="mt-4 grid gap-3">
                <label className="grid gap-1 text-sm font-semibold">
                  Question
                  <textarea
                    className="min-h-24 rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={editQuestion.question}
                    onChange={(e) =>
                      setEditQuestion((q2) => ({ ...q2, question: e.target.value }))
                    }
                  />
                </label>

                <div className="grid gap-3 md:grid-cols-2">
                  {["A", "B", "C", "D"].map((k) => (
                    <label key={k} className="grid gap-1 text-sm font-semibold">
                      Option {k}
                      <input
                        className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                        value={editQuestion[`option${k}`]}
                        onChange={(e) =>
                          setEditQuestion((q2) => ({
                            ...q2,
                            [`option${k}`]: e.target.value,
                          }))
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
                      value={editQuestion.correctAnswer}
                      onChange={(e) =>
                        setEditQuestion((q2) => ({
                          ...q2,
                          correctAnswer: e.target.value,
                        }))
                      }
                    >
                      {["A", "B", "C", "D"].map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">
                    Difficulty
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                      value={editQuestion.difficulty}
                      onChange={(e) =>
                        setEditQuestion((q2) => ({ ...q2, difficulty: e.target.value }))
                      }
                    >
                      {["Easy", "Medium", "Hard"].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">
                    Grade
                    <NumberStepper
                      value={editQuestion.grade}
                      onChange={(v) => setEditQuestion((q2) => ({ ...q2, grade: v }))}
                      min={1}
                      max={12}
                    />
                  </label>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2 md:flex-row md:justify-end">
                <Button
                  variant="ghost"
                  className="text-slate-900"
                  onClick={() => setEditQuestion(null)}
                  disabled={editBusy}
                >
                  Cancel
                </Button>
                <Button variant="dark" onClick={saveQuestionEdits} disabled={editBusy}>
                  {editBusy ? "Saving..." : "Save Question"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {addQuestion ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 md:items-center">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-2xl border border-white/60">
            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xl font-extrabold">Add New Question</div>
                  <div className="text-xs text-gray-700">
                    It will be saved to the question bank and added to this test.
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded-xl px-3 py-2 text-slate-700 hover:bg-slate-100"
                  onClick={() => setAddQuestion(null)}
                >
                  Close
                </button>
              </div>

              {addError ? (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
                  {addError}
                </div>
              ) : null}

              <div className="mt-4 grid gap-3">
                <div className="grid gap-3 md:grid-cols-3">
                  <label className="grid gap-1 text-sm font-semibold">
                    Subject
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                      value={addQuestion.subject}
                      onChange={(e) =>
                        setAddQuestion((q2) => ({ ...q2, subject: e.target.value }))
                      }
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
                      value={addQuestion.grade}
                      onChange={(v) => setAddQuestion((q2) => ({ ...q2, grade: v }))}
                      min={1}
                      max={12}
                    />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">
                    Difficulty
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                      value={addQuestion.difficulty}
                      onChange={(e) =>
                        setAddQuestion((q2) => ({ ...q2, difficulty: e.target.value }))
                      }
                    >
                      {["Easy", "Medium", "Hard"].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="grid gap-1 text-sm font-semibold">
                  Question
                  <textarea
                    className="min-h-24 rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={addQuestion.question}
                    onChange={(e) =>
                      setAddQuestion((q2) => ({ ...q2, question: e.target.value }))
                    }
                    placeholder="Type the question..."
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
                          setAddQuestion((q2) => ({
                            ...q2,
                            [`option${k}`]: e.target.value,
                          }))
                        }
                        placeholder={`Option ${k}...`}
                      />
                    </label>
                  ))}
                </div>

                <label className="grid gap-1 text-sm font-semibold">
                  Correct Answer
                  <select
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={addQuestion.correctAnswer}
                    onChange={(e) =>
                      setAddQuestion((q2) => ({ ...q2, correctAnswer: e.target.value }))
                    }
                  >
                    {["A", "B", "C", "D"].map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-5 flex flex-col gap-2 md:flex-row md:justify-end">
                <Button
                  variant="ghost"
                  className="text-slate-900"
                  onClick={() => setAddQuestion(null)}
                  disabled={addBusy}
                >
                  Cancel
                </Button>
                <Button variant="dark" onClick={createAndAddQuestion} disabled={addBusy}>
                  {addBusy ? "Adding..." : "Add & Select"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
