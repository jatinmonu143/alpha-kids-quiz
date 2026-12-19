"use client";

import { useState } from "react";
import Link from "next/link";
import Card from "@/components/Card";
import Button from "@/components/Button";

function safeJson(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return { error: raw || "Request failed" };
  }
}

export default function RegisterClient() {
  const [role, setRole] = useState("teacher");
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/educator/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          fullName,
          mobile,
          email,
        }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Registration failed.");
      setMsg("Thanks! We received your details and will review your request.");
      setFullName("");
      setMobile("");
      setEmail("");
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Teacher/Parent Registration</h1>
        <p className="text-white/90 text-sm">
          Share your contact details to request educator access.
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

        <form onSubmit={submit} className="grid gap-3">
          <label className="grid gap-1 text-sm font-semibold">
            I am a
            <select
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="teacher">Teacher</option>
              <option value="parent">Parent</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Full Name
            <input
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jane Doe"
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Mobile
            <input
              type="tel"
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="+1 555 123 4567"
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Email
            <input
              type="email"
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teacher@school.com"
              required
            />
          </label>
          <Button variant="dark" disabled={saving}>
            {saving ? "Submitting..." : "Submit Registration"}
          </Button>
        </form>

        <p className="mt-4 text-xs text-white/80">
          Already approved?{" "}
          <Link href="/educator/login" className="underline">
            Go to teacher/parent login
          </Link>
          .
        </p>
      </Card>
    </div>
  );
}
