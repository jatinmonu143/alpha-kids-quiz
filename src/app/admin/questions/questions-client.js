"use client";

import { useEffect, useMemo, useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
import MathFieldEditor from "@/components/MathFieldEditor";
import MathFieldDisplay from "@/components/MathFieldDisplay";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";
import {
  QUESTION_FIELD_MODES,
  normalizeQuestionFieldMode,
  normalizeQuestionFieldModes,
} from "@/lib/question-fields";

const QUESTION_EXPLANATION_MODES = [
  QUESTION_FIELD_MODES.TEXT,
  QUESTION_FIELD_MODES.INLINE,
  QUESTION_FIELD_MODES.MIXED,
];

const QUESTION_MODE_LABELS = {
  [QUESTION_FIELD_MODES.TEXT]: "Text",
  [QUESTION_FIELD_MODES.INLINE]: "Formula",
  [QUESTION_FIELD_MODES.MIXED]: "Mixed",
};

const OPTION_MODE_LABELS = {
  [QUESTION_FIELD_MODES.TEXT]: "Text",
  [QUESTION_FIELD_MODES.INLINE]: "Inline Formula",
  [QUESTION_FIELD_MODES.BLOCK]: "Block Formula",
  [QUESTION_FIELD_MODES.MIXED]: "Mixed",
};

const OPTION_MODES = [
  QUESTION_FIELD_MODES.TEXT,
  QUESTION_FIELD_MODES.INLINE,
  QUESTION_FIELD_MODES.BLOCK,
  QUESTION_FIELD_MODES.MIXED,
];

const emptyQ = {
  ...normalizeQuestionFieldModes(),
  subject: "Math",
  grade: 4,
  difficulty: "Easy",
  topicId: "",
  question: "",
  questionMode: QUESTION_FIELD_MODES.MIXED,
  explanation: "",
  explanationMode: QUESTION_FIELD_MODES.MIXED,
  optionA: "",
  optionAMode: QUESTION_FIELD_MODES.TEXT,
  optionB: "",
  optionBMode: QUESTION_FIELD_MODES.TEXT,
  optionC: "",
  optionCMode: QUESTION_FIELD_MODES.TEXT,
  optionD: "",
  optionDMode: QUESTION_FIELD_MODES.TEXT,
  correctAnswer: "A",
};

async function safeReadJson(res) {
  const raw = await res.text().catch(() => "");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (_) {
    return { error: raw };
  }
}

function coerceQuestionFieldMode(value, allowedModes, fallbackMode) {
  const normalized = normalizeQuestionFieldMode(value);
  return allowedModes.includes(normalized) ? normalized : fallbackMode;
}

export default function QuestionsClient() {
  const [items, setItems] = useState([]);
  const [topics, setTopics] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");

  const [form, setForm] = useState(emptyQ);
  const [editId, setEditId] = useState("");

  const filtered = useMemo(() => {
    if (filter === "All") return items;
    return items.filter((q) => q.subject === filter);
  }, [items, filter]);

  const topicOptions = useMemo(() => {
    return topics.filter(
      (t) => t.subject === form.subject && Number(t.grade) === Number(form.grade)
    );
  }, [topics, form.subject, form.grade]);

  async function load() {
    setError("");
    try {
      const res = await fetch("/api/admin/questions");
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data?.error || "Failed");
      setItems(data.questions || []);
    } catch (e) {
      setError(e.message);
    }
  }

  async function loadTopics() {
    try {
      const res = await fetch("/api/admin/topics", { cache: "no-store" });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data?.error || "Failed to load topics.");
      setTopics(data.topics || []);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    load();
    loadTopics();
  }, []);

  useEffect(() => {
    if (!form.topicId) return;
    const stillValid = topicOptions.some((t) => t.id === form.topicId);
    if (!stillValid) setForm((f) => ({ ...f, topicId: "" }));
  }, [form.topicId, topicOptions]);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const requiredFields = [
        ["Question Text", form.question],
        ["Option A", form.optionA],
        ["Option B", form.optionB],
        ["Option C", form.optionC],
        ["Option D", form.optionD],
      ];
      const missingField = requiredFields.find(([, value]) => !String(value ?? "").trim());
      if (missingField) {
        throw new Error(`${missingField[0]} is required.`);
      }

      const payload = {
        ...form,
        ...normalizeQuestionFieldModes(form),
        questionMode: coerceQuestionFieldMode(
          form.questionMode,
          QUESTION_EXPLANATION_MODES,
          QUESTION_FIELD_MODES.MIXED
        ),
        explanationMode: coerceQuestionFieldMode(
          form.explanationMode,
          QUESTION_EXPLANATION_MODES,
          QUESTION_FIELD_MODES.MIXED
        ),
        optionAMode: coerceQuestionFieldMode(
          form.optionAMode,
          OPTION_MODES,
          QUESTION_FIELD_MODES.TEXT
        ),
        optionBMode: coerceQuestionFieldMode(
          form.optionBMode,
          OPTION_MODES,
          QUESTION_FIELD_MODES.TEXT
        ),
        optionCMode: coerceQuestionFieldMode(
          form.optionCMode,
          OPTION_MODES,
          QUESTION_FIELD_MODES.TEXT
        ),
        optionDMode: coerceQuestionFieldMode(
          form.optionDMode,
          OPTION_MODES,
          QUESTION_FIELD_MODES.TEXT
        ),
      };
      const method = editId ? "PUT" : "POST";
      const res = await fetch("/api/admin/questions", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editId ? { id: editId, ...payload } : payload),
      });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data?.error || "Save failed");
      setForm(emptyQ);
      setEditId("");
      await load();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(q) {
    setEditId(q.id);
    setForm({
      subject: q.subject,
      grade: q.grade ?? 4,
      difficulty: q.difficulty,
      topicId: q.topicId || "",
      question: q.question,
      questionMode: coerceQuestionFieldMode(
        q.questionMode,
        QUESTION_EXPLANATION_MODES,
        QUESTION_FIELD_MODES.MIXED
      ),
      explanation: q.explanation || "",
      explanationMode: coerceQuestionFieldMode(
        q.explanationMode,
        QUESTION_EXPLANATION_MODES,
        QUESTION_FIELD_MODES.MIXED
      ),
      optionA: q.optionA,
      optionAMode: coerceQuestionFieldMode(q.optionAMode, OPTION_MODES, QUESTION_FIELD_MODES.TEXT),
      optionB: q.optionB,
      optionBMode: coerceQuestionFieldMode(q.optionBMode, OPTION_MODES, QUESTION_FIELD_MODES.TEXT),
      optionC: q.optionC,
      optionCMode: coerceQuestionFieldMode(q.optionCMode, OPTION_MODES, QUESTION_FIELD_MODES.TEXT),
      optionD: q.optionD,
      optionDMode: coerceQuestionFieldMode(q.optionDMode, OPTION_MODES, QUESTION_FIELD_MODES.TEXT),
      correctAnswer: q.correctAnswer,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(id) {
    if (!confirm("Delete this question?")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/questions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data?.error || "Delete failed");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Questions</h1>
        <p className="text-white/90 text-sm">Add, edit, and delete MCQ questions.</p>
        <p className="mt-1 text-xs font-semibold text-white/80">
          Question Text and Explanation default to Mixed. Keep options in Text, Inline Formula,
          Block Formula, or Mixed mode.
        </p>
      </div>

      <Card className="p-6">
        {error ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {error}
          </div>
        ) : null}

        <form className="grid gap-3" onSubmit={save}>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="grid gap-1 text-sm font-semibold">
              Subject
              <select
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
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
                value={form.grade}
                onChange={(v) => setForm((f) => ({ ...f, grade: v }))}
                min={1}
                max={12}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Difficulty
              <select
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
                value={form.difficulty}
                onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))}
              >
                {["Easy", "Medium", "Hard"].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Topic (optional)
              <select
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
                value={form.topicId}
                onChange={(e) => setForm((f) => ({ ...f, topicId: e.target.value }))}
              >
                <option value="">No topic</option>
                {topicOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Correct Answer
              <select
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
                value={form.correctAnswer}
                onChange={(e) => setForm((f) => ({ ...f, correctAnswer: e.target.value }))}
              >
                {["A", "B", "C", "D"].map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <MathFieldEditor
            label="Question Text"
            value={form.question}
            onChange={(next) => setForm((f) => ({ ...f, question: next }))}
            mode={form.questionMode}
            onModeChange={(nextMode) => setForm((f) => ({ ...f, questionMode: nextMode }))}
            allowedModes={QUESTION_EXPLANATION_MODES}
            modeLabels={QUESTION_MODE_LABELS}
            placeholder="Type a question, then use MathLive for formulas."
            minHeight="8rem"
            helperText="Mixed mode is the default here. Use \(...\) for inline formulas and $$...$$ for display formulas."
          />

          <MathFieldEditor
            label="Explanation"
            value={form.explanation}
            onChange={(next) => setForm((f) => ({ ...f, explanation: next }))}
            mode={form.explanationMode}
            onModeChange={(nextMode) =>
              setForm((f) => ({ ...f, explanationMode: nextMode }))
            }
            allowedModes={QUESTION_EXPLANATION_MODES}
            modeLabels={QUESTION_MODE_LABELS}
            placeholder="Explain why the answer is correct."
            minHeight="8rem"
            helperText="Mixed mode is the default here. Use Formula only for a pure expression."
          />

          <div className="grid gap-3 md:grid-cols-2">
            <MathFieldEditor
              label="Option A"
              value={form.optionA}
              onChange={(next) => setForm((f) => ({ ...f, optionA: next }))}
              mode={form.optionAMode}
              onModeChange={(nextMode) =>
                setForm((f) => ({ ...f, optionAMode: nextMode }))
              }
              allowedModes={OPTION_MODES}
              modeLabels={OPTION_MODE_LABELS}
              placeholder="Option A"
              minHeight="5.75rem"
            />
            <MathFieldEditor
              label="Option B"
              value={form.optionB}
              onChange={(next) => setForm((f) => ({ ...f, optionB: next }))}
              mode={form.optionBMode}
              onModeChange={(nextMode) =>
                setForm((f) => ({ ...f, optionBMode: nextMode }))
              }
              allowedModes={OPTION_MODES}
              modeLabels={OPTION_MODE_LABELS}
              placeholder="Option B"
              minHeight="5.75rem"
            />
            <MathFieldEditor
              label="Option C"
              value={form.optionC}
              onChange={(next) => setForm((f) => ({ ...f, optionC: next }))}
              mode={form.optionCMode}
              onModeChange={(nextMode) =>
                setForm((f) => ({ ...f, optionCMode: nextMode }))
              }
              allowedModes={OPTION_MODES}
              modeLabels={OPTION_MODE_LABELS}
              placeholder="Option C"
              minHeight="5.75rem"
            />
            <MathFieldEditor
              label="Option D"
              value={form.optionD}
              onChange={(next) => setForm((f) => ({ ...f, optionD: next }))}
              mode={form.optionDMode}
              onModeChange={(nextMode) =>
                setForm((f) => ({ ...f, optionDMode: nextMode }))
              }
              allowedModes={OPTION_MODES}
              modeLabels={OPTION_MODE_LABELS}
              placeholder="Option D"
              minHeight="5.75rem"
            />
          </div>

          <div className="flex flex-col gap-2 md:flex-row">
            <Button disabled={busy} variant="dark" type="submit" className="w-full">
              {editId ? "Update Question" : "Add Question"}
            </Button>
            {editId ? (
              <Button
                type="button"
                variant="ghost"
                className="w-full text-slate-900"
                onClick={() => {
                  setEditId("");
                  setForm(emptyQ);
                }}
              >
                Cancel Edit
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      <Card className="p-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xl font-extrabold">All Questions</div>
            <div className="text-sm">{items.length} total</div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-sm font-semibold shrink-0">Filter:</div>
            <select
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-2 outline-none w-full"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="All">All</option>
              {SUBJECT_PICKER_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          {filtered.map((q) => (
            <div
              key={q.id}
              className="rounded-lg border border-white/60 bg-white/60 p-4"
            >
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="text-xs font-bold text-gray-900">
                    {q.subject} · Grade {q.grade ?? 4} · {q.difficulty}
                  </div>
                  {q.topic ? (
                    <div className="text-xs font-semibold text-slate-700">
                      Topic: {q.topic.title}
                    </div>
                  ) : null}
                  <MathFieldDisplay
                    value={q.question || ""}
                    mode={q.questionMode}
                    className="mt-1 font-extrabold text-black"
                    minHeight="2rem"
                    style={{ fontSize: "inherit", fontWeight: "inherit" }}
                  />
                  <div className="mt-2 grid gap-1 whitespace-pre-wrap text-sm text-gray-900 md:grid-cols-2">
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
                  <div className="mt-2 text-sm font-bold text-black">
                    Correct:{" "}
                    <span className="rounded-full bg-slate-900/5 px-3 py-1">
                      {q.correctAnswer}
                    </span>
                  </div>
                  {q.explanation ? (
                    <div className="mt-2 rounded-lg border border-white/50 bg-white/70 p-3">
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
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    className="text-slate-900"
                    onClick={() => startEdit(q)}
                  >
                    Edit
                  </Button>
                  <Button variant="danger" onClick={() => remove(q.id)}>
                    Delete
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
