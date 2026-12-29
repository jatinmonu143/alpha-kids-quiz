"use client";

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import Button from "@/components/Button";

function safeJson(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return { error: raw || "Request failed" };
  }
}

function formatDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString();
}

export default function EducatorsClient() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [registrations, setRegistrations] = useState([]);
  const [regLoading, setRegLoading] = useState(true);
  const [regSaving, setRegSaving] = useState(false);
  const [regError, setRegError] = useState("");
  const [regMsg, setRegMsg] = useState("");

  const [role, setRole] = useState("teacher");
  const [kind, setKind] = useState("email");
  const [value, setValue] = useState("");
  const [fullName, setFullName] = useState("");
  const [editId, setEditId] = useState("");
  const [editRole, setEditRole] = useState("teacher");
  const [editKind, setEditKind] = useState("email");
  const [editValue, setEditValue] = useState("");
  const [editFullName, setEditFullName] = useState("");

  async function loadEntries() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/educators", { cache: "no-store" });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Failed to load allowlist.");
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadRegistrations() {
    setRegLoading(true);
    setRegError("");
    try {
      const res = await fetch("/api/admin/educator-registrations", { cache: "no-store" });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Failed to load registrations.");
      setRegistrations(Array.isArray(data.entries) ? data.entries : []);
    } catch (e) {
      setRegError(e.message);
    } finally {
      setRegLoading(false);
    }
  }

  useEffect(() => {
    loadEntries();
    loadRegistrations();
  }, []);

  async function addEntry(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/educators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, kind, value, fullName }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Create failed.");
      setMsg("Allowlist entry saved.");
      setFullName("");
      setValue("");
      await Promise.all([loadEntries(), loadRegistrations()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function guardianReview(entry) {
    const verified = !entry.guardianVerifiedAt;
    const prompt = verified
      ? "I have independently verified this adult’s identity and legal authority to manage child profiles. Record verification for "
      : "Suspend profile access and sign out children managed by ";
    if (!window.confirm(prompt + entry.value + "?")) return;
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/guardians", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, email: entry.value, verified, confirmation: verified ? "VERIFIED" : undefined }),
      });
      if (!res.ok) throw new Error("Review failed. Refresh the allowlist and check your session.");
      setMsg(verified ? "Guardian verification recorded." : "Child access suspended.");
      await loadEntries();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(id) {
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/educators", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Delete failed.");
      setMsg("Entry removed.");
      await Promise.all([loadEntries(), loadRegistrations()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(entry) {
    setEditId(entry.id);
    setEditRole(entry.role);
    setEditKind(entry.kind);
    setEditValue(entry.value);
    setEditFullName(entry.fullName || "");
  }

  function cancelEdit() {
    setEditId("");
    setEditRole("teacher");
    setEditKind("email");
    setEditValue("");
    setEditFullName("");
  }

  async function saveEdit() {
    if (!editId) return;
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/educators", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editId,
          role: editRole,
          kind: editKind,
          value: editValue,
          fullName: editFullName,
        }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Update failed.");
      setMsg("Entry updated.");
      cancelEdit();
      await Promise.all([loadEntries(), loadRegistrations()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteRegistration(entry) {
    setRegSaving(true);
    setRegError("");
    setRegMsg("");
    try {
      const res = await fetch("/api/admin/educator-registrations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, updatedAt: entry.updatedAt }),
      });
      const data = safeJson(await res.text());
      if (!res.ok) throw new Error(data?.error || "Delete failed.");
      setRegMsg("Registration removed.");
      await loadRegistrations();
    } catch (e) {
      setRegError(e.message);
    } finally {
      setRegSaving(false);
    }
  }

  async function approveRegistration(entry) {
    setRegSaving(true);
    setRegError("");
    setRegMsg("");
    try {
      const allowRes = await fetch("/api/admin/educator-registrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, updatedAt: entry.updatedAt }),
      });
      const allowData = safeJson(await allowRes.text());
      if (!allowRes.ok) {
        throw new Error(allowData?.error || "Failed to add to allowlist.");
      }

      setRegMsg("Approved and added to allowlist.");
      await Promise.all([loadEntries(), loadRegistrations()]);
    } catch (e) {
      setRegError(e.message);
    } finally {
      setRegSaving(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="text-white">
        <h1 className="text-xl md:text-4xl font-extrabold tracking-tight">
          Teacher/Parent Access
        </h1>
        <p className="max-w-2xl text-white/90 text-sm lg:text-lg">
          Manage the allowlist for teacher and parent Google accounts.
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

        <form onSubmit={addEntry} className="grid gap-3 md:grid-cols-4">
          <label className="grid gap-1 text-sm font-semibold">
            Role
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
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Type
            <select
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="email">Email</option>
              <option value="domain">Domain</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Value
            <input
              className="rounded-2xl text-black border border-slate-200 bg-white px-4 py-3 outline-none focus:ring-4 focus:ring-sky-200"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={kind === "domain" ? "school.com" : "teacher@school.com"}
              required
            />
          </label>
          <div className="md:col-span-4">
            <Button variant="dark" disabled={saving}>
              {saving ? "Saving..." : "Add to Allowlist"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-6">
        <div className="text-lg font-extrabold text-white">Current Allowlist</div>
        {loading ? (
          <div className="mt-3 text-white/90 text-sm">Loading...</div>
        ) : entries.length === 0 ? (
          <div className="mt-3 text-white/90 text-sm">
            No allowlist entries yet. Add an email or domain to enable educator access.
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            {entries.map((entry) =>
              editId === entry.id ? (
                <div
                  key={entry.id}
                  className="grid gap-3 rounded-2xl border border-white/50 bg-white/80 p-4 md:grid-cols-4"
                >
                  <label className="grid gap-1 text-xs font-semibold text-slate-900">
                    Role
                    <select
                      className="rounded-2xl text-black border border-slate-200 bg-white px-3 py-2 outline-none focus:ring-4 focus:ring-sky-200"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                    >
                      <option value="teacher">Teacher</option>
                      <option value="parent">Parent</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-900">
                    Full Name
                    <input
                      className="rounded-2xl text-black border border-slate-200 bg-white px-3 py-2 outline-none focus:ring-4 focus:ring-sky-200 disabled:bg-slate-100"
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      placeholder="Jane Doe"
                      disabled={editKind === "domain"}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-900">
                    Type
                    <select
                      className="rounded-2xl text-black border border-slate-200 bg-white px-3 py-2 outline-none focus:ring-4 focus:ring-sky-200"
                      value={editKind}
                      onChange={(e) => setEditKind(e.target.value)}
                    >
                      <option value="email">Email</option>
                      <option value="domain">Domain</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-900">
                    Value
                    <input
                      className="rounded-2xl text-black border border-slate-200 bg-white px-3 py-2 outline-none focus:ring-4 focus:ring-sky-200"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      placeholder={editKind === "domain" ? "school.com" : "teacher@school.com"}
                      required
                    />
                  </label>
                  <div className="md:col-span-4 flex flex-wrap gap-2">
                    <Button variant="dark" disabled={saving} onClick={saveEdit}>
                      {saving ? "Saving..." : "Save"}
                    </Button>
                    <Button variant="ghost" disabled={saving} onClick={cancelEdit}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  key={entry.id}
                  className="flex flex-col gap-2 rounded-2xl border border-white/50 bg-white/70 p-4 md:flex-row md:items-center md:justify-between"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {entry.role === "teacher" ? "Teacher" : "Parent"} ·{" "}
                      {entry.kind === "domain" ? "Domain" : "Email"}
                    </div>
                    {entry.fullName ? (
                      <div className="text-sm font-semibold text-slate-800">
                        {entry.fullName}
                      </div>
                    ) : null}
                    <div className="text-base font-extrabold text-black">{entry.value}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {entry.role === "parent" && entry.kind === "email" && entry.active && (
                      <Button variant="dark" disabled={saving} onClick={() => guardianReview(entry)}>
                        {entry.guardianVerifiedAt ? "Suspend guardian" : "Verify guardian"}
                      </Button>
                    )}
                    <Button variant="ghost" disabled={saving} onClick={() => startEdit(entry)}>
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      disabled={saving}
                      onClick={() => deleteEntry(entry.id)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </Card>

      <Card className="p-6">
        <div className="text-lg font-extrabold text-white">Registration Requests</div>
        {regMsg ? (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800 text-sm">
            {regMsg}
          </div>
        ) : null}
        {regError ? (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 text-sm">
            {regError}
          </div>
        ) : null}
        {regLoading ? (
          <div className="mt-3 text-white/90 text-sm">Loading...</div>
        ) : registrations.length === 0 ? (
          <div className="mt-3 text-white/90 text-sm">
            No registration requests yet.
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            {registrations.map((entry) => {
              const approved = entry.approved;
              return (
                <div
                  key={entry.id}
                  className="flex flex-col gap-2 rounded-2xl border border-white/50 bg-white/70 p-4 md:flex-row md:items-center md:justify-between"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {entry.fullName} · {entry.role === "teacher" ? "Teacher" : "Parent"}
                    </div>
                    <div className="text-sm font-semibold text-black">{entry.email}</div>
                    <div className="text-xs text-slate-700">{entry.mobile}</div>
                    <div className="mt-1 text-[11px] font-semibold uppercase text-slate-700">
                      {approved ? "Approved" : "Pending"}
                    </div>
                    {entry.createdAt ? (
                      <div className="text-xs text-slate-600">
                        Submitted {formatDate(entry.createdAt)}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {approved ? null : (
                      <Button
                        variant="dark"
                        disabled={regSaving}
                        onClick={() => approveRegistration(entry)}
                      >
                        Approve → Add to Allowlist
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      disabled={regSaving}
                      onClick={() => deleteRegistration(entry)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
