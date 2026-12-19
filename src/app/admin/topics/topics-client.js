"use client";

import { useEffect, useMemo, useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";
import NumberStepper from "@/components/NumberStepper";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";

const emptyTopic = {
  subject: "Math",
  grade: 4,
  title: "",
  slug: "",
  intro: "",
  metaTitle: "",
  metaDescription: "",
  published: false,
  sortOrder: 0,
};

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function safeReadJson(res) {
  const raw = await res.text().catch(() => "");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (_) {
    return { error: raw };
  }
}

export default function TopicsClient() {
  const [topics, setTopics] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const [form, setForm] = useState(emptyTopic);
  const [editId, setEditId] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  const sorted = useMemo(() => topics, [topics]);

  async function load() {
    setError("");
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
  }, []);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const method = editId ? "PATCH" : "POST";
      const res = await fetch("/api/admin/topics", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editId ? { id: editId, ...form } : form),
      });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data?.error || "Save failed.");
      setMsg(editId ? "Topic updated." : "Topic created.");
      setForm(emptyTopic);
      setEditId("");
      setSlugTouched(false);
      await load();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(topic) {
    setEditId(topic.id);
    setForm({
      subject: topic.subject,
      grade: topic.grade ?? 4,
      title: topic.title,
      slug: topic.slug,
      intro: topic.intro || "",
      metaTitle: topic.metaTitle || "",
      metaDescription: topic.metaDescription || "",
      published: Boolean(topic.published),
      sortOrder: topic.sortOrder ?? 0,
    });
    setSlugTouched(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(id) {
    if (!confirm("Delete this topic?")) return;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/topics", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await safeReadJson(res);
      if (!res.ok) throw new Error(data?.error || "Delete failed.");
      setMsg("Topic removed.");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function updateTitle(value) {
    setForm((f) => {
      const next = { ...f, title: value };
      if (!slugTouched) next.slug = slugify(value);
      return next;
    });
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Topic Manager</h1>
        <p className="text-white/90 text-sm">
          Create SEO-friendly topics and map questions to them.
        </p>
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
              Sort Order
              <input
                type="number"
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
                value={form.sortOrder}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sortOrder: Number(e.target.value || 0) }))
                }
              />
            </label>
          </div>

          <label className="grid gap-1 text-sm font-semibold">
            Title
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
              value={form.title}
              onChange={(e) => updateTitle(e.target.value)}
              placeholder="Fractions Word Problems"
              required
            />
          </label>

          <label className="grid gap-1 text-sm font-semibold">
            Slug
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((f) => ({ ...f, slug: e.target.value }));
              }}
              placeholder="fractions-word-problems"
              required
            />
          </label>

          <label className="grid gap-1 text-sm font-semibold">
            Intro (optional)
            <textarea
              className="min-h-20 rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
              value={form.intro}
              onChange={(e) => setForm((f) => ({ ...f, intro: e.target.value }))}
              placeholder="Short intro shown on the topic page."
            />
          </label>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Meta Title (optional)
              <input
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
                value={form.metaTitle}
                onChange={(e) => setForm((f) => ({ ...f, metaTitle: e.target.value }))}
                placeholder="Grade 4 Fractions Word Problems (with Answers)"
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Meta Description (optional)
              <input
                className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none"
                value={form.metaDescription}
                onChange={(e) => setForm((f) => ({ ...f, metaDescription: e.target.value }))}
                placeholder="Practice fractions word problems with answers and explanations."
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
            />
            Published
          </label>

          <div className="flex flex-col gap-2 md:flex-row">
            <Button disabled={busy} variant="dark" type="submit" className="w-full">
              {editId ? "Update Topic" : "Add Topic"}
            </Button>
            {editId ? (
              <Button
                type="button"
                variant="ghost"
                className="w-full text-slate-900"
                onClick={() => {
                  setEditId("");
                  setForm(emptyTopic);
                  setSlugTouched(false);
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
            <div className="text-xl font-extrabold">All Topics</div>
            <div className="text-sm">{sorted.length} total</div>
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          {sorted.map((topic) => (
            <div
              key={topic.id}
              className="rounded-lg border border-white/60 bg-white/60 p-4"
            >
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="text-xs font-bold text-gray-900">
                    {topic.subject} · Grade {topic.grade} ·{" "}
                    {topic.published ? "Published" : "Draft"}
                  </div>
                  <div className="mt-1 font-extrabold text-black">{topic.title}</div>
                  <div className="mt-1 text-sm text-slate-700">/{topic.slug}</div>
                  {topic.intro ? (
                    <div className="mt-2 text-sm text-slate-800">{topic.intro}</div>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    className="text-slate-900"
                    onClick={() => startEdit(topic)}
                  >
                    Edit
                  </Button>
                  <Button variant="danger" onClick={() => remove(topic.id)}>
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
