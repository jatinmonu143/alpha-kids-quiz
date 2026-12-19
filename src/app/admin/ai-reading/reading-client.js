"use client";

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
// Subject is fixed to Reading for this page.

export default function AiReadingClient() {
  const subject = "Reading";
  const subjectOptions = ["Reading"];
  const [topic, setTopic] = useState("");
  const [grade, setGrade] = useState(4);
  const [count, setCount] = useState(1);
  const [questionCount, setQuestionCount] = useState(3);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [listBusy, setListBusy] = useState(false);
  const [passages, setPassages] = useState([]);
  const [addPassage, setAddPassage] = useState(null);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState("");
  const [editPassage, setEditPassage] = useState(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");

  function safeJson(raw) {
    try {
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return { error: raw || "Request failed" };
    }
  }

  async function loadList() {
    setListBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/reading-passages?take=50", { cache: "no-store" });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Failed to load passages");
      setPassages(Array.isArray(data.passages) ? data.passages : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setListBusy(false);
    }
  }

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function generate() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/ai/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          topic,
          grade,
          count,
          questionCount,
        }),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch (_) {
        data = { error: raw || "Generation failed" };
      }
      if (!res.ok) {
        const extra = data?.preview ? `\n\nPreview:\n${data.preview}` : "";
        throw new Error((data?.error || "Generation failed") + extra);
      }
      setMsg(`Saved ${data.created} reading passage(s).` + (data.fallbackUsed ? " (Fallback mode used)" : ""));
      await loadList();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function savePassageEdits() {
    if (!editPassage?.id) return;
    setEditBusy(true);
    setEditError("");
    setMsg("");
    try {
      const res = await fetch(`/api/admin/reading-passages/${editPassage.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editPassage.title,
          passage: editPassage.passage,
          subject: editPassage.subject,
          grade: editPassage.grade,
          age: Number(editPassage.age || 9),
          youtubeVideoId: editPassage.youtubeVideoId,
          youtubeCredit: editPassage.youtubeCredit,
          youtubeCreditUrl: editPassage.youtubeCreditUrl,
          questions: editPassage.questions,
        }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Save failed");
      const updated = data.passage;
      setPassages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setMsg("Passage updated.");
      setEditPassage(null);
    } catch (e) {
      setEditError(e.message);
    } finally {
      setEditBusy(false);
    }
  }

  async function deletePassage(id) {
    if (!id) return;
    if (!confirm("Delete this passage?")) return;
    setMsg("");
    setError("");
    try {
      const res = await fetch(`/api/admin/reading-passages/${id}`, { method: "DELETE" });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Delete failed");
      setPassages((prev) => prev.filter((p) => p.id !== id));
      setMsg("Passage deleted.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function createPassage() {
    if (!addPassage) return;
    setAddBusy(true);
    setAddError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/reading-passages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addPassage),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Create failed");
      const created = data.passage;
      setPassages((prev) => [created, ...prev]);
      setMsg("Passage added.");
      setAddPassage(null);
    } catch (e) {
      setAddError(e.message);
    } finally {
      setAddBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">AI Reading Passage Generator</h1>
        <p className="text-white/90 text-sm">
          Creates short passages with 3 quiz questions each.
        </p>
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

        <div className="grid gap-3 md:grid-cols-4">
          <label className="grid gap-1 text-sm font-semibold">
            Topic
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={topic ?? ""}
              onChange={(e) => setTopic(e.target.value || "")}
              placeholder="The Little Cat"
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Grade
            <NumberStepper value={grade} onChange={setGrade} min={1} max={12} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Number of Passages
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              type="number"
              min={1}
              max={5}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Questions per Passage
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              type="number"
              min={3}
              max={5}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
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
      </Card>

      <Card className="p-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xl font-extrabold">Saved Passages</div>
            <div className="text-sm text-slate-700">Newest 50 passages.</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="dark"
              className="text-slate-900"
              onClick={() =>
                setAddPassage({
                  subject,
                  grade,
                  age: 9,
                  youtubeVideoId: "",
                  youtubeCredit: "",
                  youtubeCreditUrl: "",
                  title: "",
                  passage: "",
                  questions: [
                    {
                      question: "",
                      optionA: "",
                      optionB: "",
                      optionC: "",
                      optionD: "",
                      correctAnswer: "A",
                    },
                    {
                      question: "",
                      optionA: "",
                      optionB: "",
                      optionC: "",
                      optionD: "",
                      correctAnswer: "A",
                    },
                    {
                      question: "",
                      optionA: "",
                      optionB: "",
                      optionC: "",
                      optionD: "",
                      correctAnswer: "A",
                    },
                  ],
                })
              }
            >
              + Add Passage
            </Button>
            <Button
              variant="ghost"
              className="text-slate-900"
              disabled={listBusy}
              onClick={loadList}
            >
              {listBusy ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          {passages.length ? (
            passages.map((p) => (
              <div key={p.id} className="rounded-lg border border-white/60 bg-white/60 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="flex-1">
                    <div className="text-xs font-bold text-gray-900">
                      {p.subject || "Reading"} · Grade {p.grade ?? 4} ·{" "}
                      {new Date(p.createdAt).toLocaleDateString()}
                    </div>
                    <div className="mt-1 text-lg font-extrabold text-slate-950">
                      {String(p.title || "Untitled")}
                    </div>
                    <div className="mt-2 text-sm text-slate-800 line-clamp-3 whitespace-pre-wrap">
                      {p.passage}
                    </div>
                    <div className="mt-2 text-xs font-bold text-slate-700">
                      Questions: {Array.isArray(p.questions) ? p.questions.length : 0}
                    </div>
                    {p.youtubeVideoId ? (
                      <div className="mt-1 text-xs font-bold text-slate-700">
                        🎬 Video: <span className="font-mono">{p.youtubeVideoId}</span>
                      </div>
                    ) : null}
                    {p.youtubeCredit ? (
                      <div className="mt-1 text-xs text-slate-700">
                        Credit:{" "}
                        {p.youtubeCreditUrl ? (
                          <a
                            className="font-bold underline"
                            href={p.youtubeCreditUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {p.youtubeCredit}
                          </a>
                        ) : (
                          <span className="font-bold">{p.youtubeCredit}</span>
                        )}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="dark"
                      className="text-slate-900"
                      onClick={() =>
                        setEditPassage({
                          id: p.id,
                          title: p.title,
                          passage: p.passage,
                          subject: p.subject || "Reading",
                          grade: Number(p.grade || 4),
                          age: Number(p.age || 9),
                          youtubeVideoId: p.youtubeVideoId || "",
                          youtubeCredit: p.youtubeCredit || "",
                          youtubeCreditUrl: p.youtubeCreditUrl || "",
                          questions: Array.isArray(p.questions) ? p.questions : [],
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button variant="danger" onClick={() => deletePassage(p.id)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white/40 p-6 text-slate-700">
              No passages yet. Generate some above.
            </div>
          )}
        </div>
      </Card>

      {addPassage ? (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm">
          <div className="h-full w-full overflow-y-auto p-4 md:p-8">
            <div className="mx-auto w-full max-w-4xl rounded-3xl bg-white shadow-2xl border border-white/60 overflow-hidden flex flex-col max-h-[90vh] min-h-0">
              <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white/95 px-6 py-4">
                <div>
                  <div className="text-xl md:text-2xl font-extrabold">Add Passage</div>
                  <div className="text-xs md:text-sm text-gray-700">
                    Create a passage with 3 to 5 MCQs.
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100 active:scale-[0.99]"
                  onClick={() => setAddPassage(null)}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5" style={{ scrollbarGutter: "stable" }}>
                {addError ? (
                  <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
                    {addError}
                  </div>
                ) : null}

                <div className="grid gap-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="grid gap-1 text-sm font-semibold">
                    Subject
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                      value={addPassage.subject}
                      onChange={(e) =>
                        setAddPassage((p2) => ({ ...p2, subject: e.target.value }))
                      }
                    >
                      {subjectOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">
                    Grade
                    <NumberStepper
                      value={addPassage.grade}
                      onChange={(v) => setAddPassage((p2) => ({ ...p2, grade: v }))}
                      min={1}
                      max={12}
                    />
                  </label>
                </div>

                <label className="grid gap-1 text-sm font-semibold">
                  Title
                  <input
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={addPassage.title}
                    onChange={(e) =>
                      setAddPassage((p2) => ({ ...p2, title: e.target.value }))
                    }
                    maxLength={120}
                  />
                </label>

                <label className="grid gap-1 text-sm font-semibold">
                  YouTube Video ID (optional)
                  <input
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={addPassage.youtubeVideoId || ""}
                    onChange={(e) =>
                      setAddPassage((p2) => ({ ...p2, youtubeVideoId: e.target.value }))
                    }
                    placeholder="ogfYd705cRs"
                    maxLength={40}
                  />
                </label>

                {String(addPassage.youtubeVideoId || "").trim() ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="grid gap-1 text-sm font-semibold">
                      Video Credit (optional)
                      <input
                        className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                        value={addPassage.youtubeCredit || ""}
                        onChange={(e) =>
                          setAddPassage((p2) => ({ ...p2, youtubeCredit: e.target.value }))
                        }
                        placeholder="Channel / Creator name"
                        maxLength={120}
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-semibold">
                      Video Credit URL (optional)
                      <input
                        className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                        value={addPassage.youtubeCreditUrl || ""}
                        onChange={(e) =>
                          setAddPassage((p2) => ({ ...p2, youtubeCreditUrl: e.target.value }))
                        }
                        placeholder="https://youtube.com/@channel"
                        maxLength={200}
                      />
                    </label>
                  </div>
                ) : null}

                <label className="grid gap-1 text-sm font-semibold">
                  Passage
                  <textarea
                    className="min-h-36 rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={addPassage.passage}
                    onChange={(e) =>
                      setAddPassage((p2) => ({ ...p2, passage: e.target.value }))
                    }
                    placeholder="80-150 words recommended."
                  />
                </label>

                <div className="grid gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="dark"
                      className="text-slate-900"
                      onClick={() =>
                        setAddPassage((p2) => ({
                          ...p2,
                          questions: [
                            ...(Array.isArray(p2.questions) ? p2.questions : []),
                            {
                              question: "",
                              optionA: "",
                              optionB: "",
                              optionC: "",
                              optionD: "",
                              correctAnswer: "A",
                            },
                          ].slice(0, 5),
                        }))
                      }
                      disabled={Array.isArray(addPassage.questions) && addPassage.questions.length >= 5}
                    >
                      + Add Question
                    </Button>
                    <Button
                      variant="primary"
                      className="text-slate-900"
                      onClick={() =>
                        setAddPassage((p2) => ({
                          ...p2,
                          questions: (Array.isArray(p2.questions) ? p2.questions : []).slice(0, 3),
                        }))
                      }
                      disabled={!Array.isArray(addPassage.questions) || addPassage.questions.length <= 3}
                    >
                      Keep 3 Only
                    </Button>
                  </div>

                  {(Array.isArray(addPassage.questions) ? addPassage.questions : []).map(
                    (q, qi) => (
                      <div key={qi} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <label className="grid gap-1 text-sm font-semibold">
                          Question {qi + 1}
                          <input
                            className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                            value={q.question || ""}
                            onChange={(e) =>
                              setAddPassage((p2) => {
                                const arr = [...p2.questions];
                                arr[qi] = { ...arr[qi], question: e.target.value };
                                return { ...p2, questions: arr };
                              })
                            }
                          />
                        </label>
                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                          {["A", "B", "C", "D"].map((k) => (
                            <label key={k} className="grid gap-1 text-sm font-semibold">
                              Option {k}
                              <input
                                className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                                value={q[`option${k}`] || ""}
                                onChange={(e) =>
                                  setAddPassage((p2) => {
                                    const arr = [...p2.questions];
                                    arr[qi] = { ...arr[qi], [`option${k}`]: e.target.value };
                                    return { ...p2, questions: arr };
                                  })
                                }
                              />
                            </label>
                          ))}
                        </div>
                        <div className="mt-3">
                          <label className="grid gap-1 text-sm font-semibold">
                            Correct Answer
                            <select
                              className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                              value={q.correctAnswer || "A"}
                              onChange={(e) =>
                                setAddPassage((p2) => {
                                  const arr = [...p2.questions];
                                  arr[qi] = { ...arr[qi], correctAnswer: e.target.value };
                                  return { ...p2, questions: arr };
                                })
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
                      </div>
                    )
                  )}
                </div>
              </div>

              </div>
              <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white/95 px-6 py-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div className="text-xs text-slate-600">
                    Tip: Keep passage between 80 and 150 words.
                  </div>
                  <div className="flex flex-col gap-2 md:flex-row md:justify-end">
                    <Button
                      variant="ghost"
                      className="text-slate-900"
                      onClick={() => setAddPassage(null)}
                      disabled={addBusy}
                    >
                      Cancel
                    </Button>
                    <Button variant="dark" onClick={createPassage} disabled={addBusy}>
                      {addBusy ? "Saving..." : "Save Passage"}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {editPassage ? (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm">
          <div className="h-full w-full overflow-y-auto p-4 md:p-8">
            <div className="mx-auto w-full max-w-4xl rounded-3xl bg-white shadow-2xl border border-white/60 overflow-hidden flex flex-col max-h-[90vh] min-h-0">
              <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white/95 px-6 py-4">
                <div>
                  <div className="text-xl md:text-2xl font-extrabold">Edit Passage</div>
                  <div className="text-xs text-gray-700">ID: {editPassage.id}</div>
                </div>
                <button
                  type="button"
                  className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100 active:scale-[0.99]"
                  onClick={() => setEditPassage(null)}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5" style={{ scrollbarGutter: "stable" }}>
                {editError ? (
                  <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
                    {editError}
                  </div>
                ) : null}

                <div className="grid gap-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="grid gap-1 text-sm font-semibold">
                    Subject
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                      value={editPassage.subject}
                      onChange={(e) =>
                        setEditPassage((p2) => ({ ...p2, subject: e.target.value }))
                      }
                    >
                      {subjectOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">
                    Grade
                    <NumberStepper
                      value={editPassage.grade}
                      onChange={(v) => setEditPassage((p2) => ({ ...p2, grade: v }))}
                      min={1}
                      max={12}
                    />
                  </label>
                </div>

                <label className="grid gap-1 text-sm font-semibold">
                  Title
                  <input
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={editPassage.title}
                    onChange={(e) =>
                      setEditPassage((p2) => ({ ...p2, title: e.target.value }))
                    }
                    maxLength={120}
                  />
                </label>

                <label className="grid gap-1 text-sm font-semibold">
                  YouTube Video ID (optional)
                  <input
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={editPassage.youtubeVideoId || ""}
                    onChange={(e) =>
                      setEditPassage((p2) => ({ ...p2, youtubeVideoId: e.target.value }))
                    }
                    placeholder="ogfYd705cRs"
                    maxLength={40}
                  />
                </label>

                {String(editPassage.youtubeVideoId || "").trim() ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="grid gap-1 text-sm font-semibold">
                      Video Credit (optional)
                      <input
                        className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                        value={editPassage.youtubeCredit || ""}
                        onChange={(e) =>
                          setEditPassage((p2) => ({ ...p2, youtubeCredit: e.target.value }))
                        }
                        placeholder="Channel / Creator name"
                        maxLength={120}
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-semibold">
                      Video Credit URL (optional)
                      <input
                        className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                        value={editPassage.youtubeCreditUrl || ""}
                        onChange={(e) =>
                          setEditPassage((p2) => ({ ...p2, youtubeCreditUrl: e.target.value }))
                        }
                        placeholder="https://youtube.com/@channel"
                        maxLength={200}
                      />
                    </label>
                  </div>
                ) : null}

                <label className="grid gap-1 text-sm font-semibold">
                  Passage
                  <textarea
                    className="min-h-36 rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                    value={editPassage.passage}
                    onChange={(e) =>
                      setEditPassage((p2) => ({ ...p2, passage: e.target.value }))
                    }
                  />
                </label>

                <div className="grid gap-3">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div className="text-sm font-extrabold">Questions (3 to 5)</div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="dark"
                        className="w-full md:w-auto"
                        onClick={() =>
                          setEditPassage((p2) => ({
                            ...p2,
                            questions: [
                              ...(Array.isArray(p2.questions) ? p2.questions : []),
                              {
                                question: "",
                                optionA: "",
                                optionB: "",
                                optionC: "",
                                optionD: "",
                                correctAnswer: "A",
                              },
                            ].slice(0, 5),
                          }))
                        }
                        disabled={
                          Array.isArray(editPassage.questions) && editPassage.questions.length >= 5
                        }
                      >
                        + Add Question
                      </Button>
                      <Button
                        variant="ghost"
                        className="w-full md:w-auto text-slate-900"
                        onClick={() =>
                          setEditPassage((p2) => ({
                            ...p2,
                            questions: (Array.isArray(p2.questions) ? p2.questions : []).slice(0, 3),
                          }))
                        }
                        disabled={
                          !Array.isArray(editPassage.questions) || editPassage.questions.length <= 3
                        }
                      >
                        Keep 3 Only
                      </Button>
                    </div>
                  </div>
                  {(Array.isArray(editPassage.questions) ? editPassage.questions : []).map(
                    (q, qi) => (
                      <div key={qi} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <label className="grid gap-1 text-sm font-semibold">
                          Question {qi + 1}
                          <input
                            className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                            value={q.question || ""}
                            onChange={(e) =>
                              setEditPassage((p2) => {
                                const arr = [...p2.questions];
                                arr[qi] = { ...arr[qi], question: e.target.value };
                                return { ...p2, questions: arr };
                              })
                            }
                          />
                        </label>
                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                          {["A", "B", "C", "D"].map((k) => (
                            <label key={k} className="grid gap-1 text-sm font-semibold">
                              Option {k}
                              <input
                                className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                                value={q[`option${k}`] || ""}
                                onChange={(e) =>
                                  setEditPassage((p2) => {
                                    const arr = [...p2.questions];
                                    arr[qi] = { ...arr[qi], [`option${k}`]: e.target.value };
                                    return { ...p2, questions: arr };
                                  })
                                }
                              />
                            </label>
                          ))}
                        </div>
                        <div className="mt-3">
                          <label className="grid gap-1 text-sm font-semibold">
                            Correct Answer
                            <select
                              className="rounded-lg border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
                              value={q.correctAnswer || "A"}
                              onChange={(e) =>
                                setEditPassage((p2) => {
                                  const arr = [...p2.questions];
                                  arr[qi] = { ...arr[qi], correctAnswer: e.target.value };
                                  return { ...p2, questions: arr };
                                })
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
                      </div>
                    )
                  )}
                </div>
              </div>

              </div>
              <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white/95 px-6 py-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-end">
                  <Button
                    variant="ghost"
                    className="text-slate-900"
                    onClick={() => setEditPassage(null)}
                    disabled={editBusy}
                  >
                    Cancel
                  </Button>
                  <Button variant="dark" onClick={savePassageEdits} disabled={editBusy}>
                    {editBusy ? "Saving..." : "Save Passage"}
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
