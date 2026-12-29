"use client";

import { useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";
import { trackClientEvent } from "@/lib/analytics-client";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export default function TestAccessClient() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  function go() {
    setError("");
    const trimmed = code.replace(/\D/g, "").slice(0, 8);
    trackClientEvent(ANALYTICS_EVENTS.TEST_JOIN_ATTEMPT, {
      code_length: trimmed.length,
      name_present: Boolean(String(name || "").trim()),
      valid_code: trimmed.length === 8,
    });
    if (trimmed.length !== 8) {
      setError("Please enter an 8-digit test code.");
      return;
    }
    try {
      sessionStorage.setItem(`test-player-${trimmed}`, name.trim().slice(0, 60) || "Student");
    } catch { /* Private browsing can block storage. */ }
    window.location.href = `/test/${trimmed}`;
  }

  return (
    <div className="mx-auto max-w-lg grid gap-6">
      <div className="text-white">
        <h1 className="text-3xl font-extrabold">Join a Test</h1>
        <p className="text-white/90 text-sm">Enter the 8-digit test code from your teacher.</p>
      </div>

      <Card className="p-6">
        {error ? (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {error}
          </div>
        ) : null}

        <label className="grid gap-1 text-sm font-semibold">
          Your Name
          <input
            className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Student name"
          />
        </label>

        <label className="mt-3 grid gap-1 text-sm font-semibold">
          Test Code (8 digits)
          <input
            className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200 font-mono tracking-widest text-lg"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="12345678"
            inputMode="numeric"
          />
        </label>

        <div className="mt-4">
          <Button variant="dark" className="w-full" onClick={go}>
            Start Test
          </Button>
        </div>
      </Card>
    </div>
  );
}
