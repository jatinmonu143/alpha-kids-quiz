"use client";

import { useState } from "react";
import DeleteForm from "./delete-form";

export default function EmailVerification() {
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [grant, setGrant] = useState(null);
  async function verify(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/email", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "delete", email: address, ...(sent && { code }) }),
      });
      const data = await response.json();
      if (response.status === 429) setError("Too many requests. Try again later.");
      else if (!response.ok) setError(sent ? "Check your code or request a new one." : "Could not send your code. Check your address or contact support.");
      else if (data.token && sent) setGrant(data);
      else setSent(true);
    } catch {
      setError("Verification unavailable. Try again later.");
    } finally {
      setBusy(false);
    }
  }
  if (grant) return <DeleteForm email={grant.email} token={grant.token} />;
  return <form className="grid gap-3 rounded-xl bg-indigo-50 p-4" onSubmit={verify}>
    <label className="grid gap-1 font-bold">Account email
      <input required type="email" autoComplete="email" maxLength={254} className="rounded-xl border bg-white p-3" value={address}
        disabled={sent || busy} onChange={e => setAddress(e.target.value)} />
    </label>
    {sent && <label className="grid gap-1">Enter the eight-digit code within five minutes
      <input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} autoComplete="one-time-code"
        className="rounded-xl border bg-white p-3" value={code} onChange={e => setCode(e.target.value)} />
    </label>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} className="rounded-xl bg-indigo-800 p-3 font-bold text-white">
      {busy ? "Please wait…" : sent ? "Verify code" : "Send verification code"}
    </button>
    {sent && <button disabled={busy} type="button" onClick={() => { setSent(false); setCode(""); setError(""); }}>Start again</button>}
  </form>;
}
