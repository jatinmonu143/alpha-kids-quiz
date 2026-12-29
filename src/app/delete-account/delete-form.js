"use client";

import { useState } from "react";
import Button from "@/components/Button";

export default function DeleteForm({ email, token }) {
  const [scope, setScope] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState("");
  const busy = status === "busy" || status === "cancelling";

  async function cancel(destination) {
    if (busy) return;
    setStatus("cancelling");
    try {
      const response = await fetch("/api/account", {
        method: "POST", headers: { "X-Cancel-Deletion": "1" },
      });
      if (!response.ok) throw new Error();
      window.location.replace(destination);
    } catch {
      setStatus("cancel-failed");
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !scope || confirmation !== "DELETE") return;
    setStatus("busy");
    try {
      const response = await fetch("/api/account", {
        method: "DELETE", headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
        body: JSON.stringify({ scope, email, confirmation }),
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        setStatus("error");
        return;
      }
      if (result.clearedStudent) {
        try {
          for (const key of Object.keys(localStorage)) {
            if (/^(quiz_best_|daily_best_|daily_last_date$|daily_streak$)/.test(key)) localStorage.removeItem(key);
          }
          sessionStorage.removeItem("quiz-certificate");
        } catch { /* The profile is gone even if browser storage is blocked. */ }
      }
      setStatus(result.found ? "deleted" : "missing");
      window.dispatchEvent(new Event("account-changed"));
    } catch {
      setStatus("error");
    }
  }

  if (status === "deleted" || status === "missing") {
    return (
      <div role="status" className="grid gap-3 rounded-xl bg-emerald-100 p-4 font-bold text-emerald-950">
        {status === "deleted" ? "Your selected profile was deleted." : "No matching profile was found. Nothing was deleted."}
        <Button variant="dark" onClick={() => window.location.replace("/")}>Home</Button>
      </div>
    );
  }

  return (
    <form className="grid gap-4 border-t border-slate-200 pt-5" onSubmit={submit}>
      <p className="break-all">Verified as <strong>{email}</strong>. Confirmation expires in five minutes.</p>
      <fieldset disabled={busy} className="grid gap-2">
        <legend className="font-bold">Which profile do you want to delete?</legend>
        {["student", "educator"].map((value) => (
          <label key={value} className="flex items-center gap-3 rounded-xl bg-indigo-50 p-3">
            <input type="radio" name="scope" value={value} checked={scope === value}
              onChange={() => { setScope(value); setConfirmation(""); }} />
            {value === "student" ? "Student" : "Teacher or parent"}
          </label>
        ))}
      </fieldset>
      {scope === "educator" && <p className="font-bold">This also permanently deletes all child profiles you manage and their saved progress.</p>}
      {scope && <>
        <label className="grid gap-1 font-semibold">
          Type DELETE to confirm. This cannot be undone.
          <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} disabled={busy}
            className="rounded-xl border border-slate-400 bg-white p-3" autoComplete="off" />
        </label>
        <Button type="submit" disabled={busy || confirmation !== "DELETE"}
          variant="danger" className="disabled:opacity-50">
          {status === "busy" ? "Deleting…" : scope === "student" ? "Delete student profile" : "Delete educator profile"}
        </Button>
      </>}
      {status === "error" && <p className="font-semibold text-rose-800" role="alert">Could not confirm deletion. Verify again and retry.</p>}
      {status === "cancel-failed" && <p role="alert">Could not cancel verification. Please retry or close this browser.</p>}
      {!busy && <div className="flex flex-wrap justify-between gap-4 font-semibold text-indigo-900 underline">
        <button type="button" onClick={() => cancel("/delete-account")}>Verify another account</button>
        <button type="button" onClick={() => cancel("/")}>Cancel</button>
      </div>}
    </form>
  );
}
