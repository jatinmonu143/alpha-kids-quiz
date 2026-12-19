"use client";

import { useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";

export default function AdminLoginClient() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch (_) {
        data = { error: raw || "Login failed" };
      }
      if (!res.ok) throw new Error(data?.error || "Login failed");
      window.location.href = "/admin";
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <Card className="p-6">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">Admin Login</h1>
        <p className="max-w-2xl text-white/90 text-sm lg:text-lg">
          Use: <span className="font-bold">jatin</span> /{" "}
          <span className="font-bold">Jatin@123</span>
        </p>
        {error ? (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {error}
          </div>
        ) : null}

        <form className="mt-5 grid gap-3" onSubmit={onSubmit}>
          <label className="grid gap-1 text-sm font-semibold">
            Username
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Password
            <input
              className="rounded-lg text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              type="password"
            />
          </label>
          <Button disabled={busy} variant="dark" className="w-full">
            {busy ? "Logging in..." : "Login"}
          </Button>
        </form>
      </Card>
    </div>
  );
}

