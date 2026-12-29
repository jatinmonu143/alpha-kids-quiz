"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Button from "@/components/Button";

export default function ReviewActions({ kind, id, revision, blocked }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function review(state) {
    if (!window.confirm(state === "approved" ? "Approve this item for students and clear reports?" : "Block this item and clear reports?")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id, revision, state }),
      });
      if (!res.ok) {
        throw new Error(res.status === 400
          ? "Check the item for contact information or unsafe text in the editor."
          : "The item or session may have changed. Refresh and review again.");
      }
      router.refresh();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="dark" disabled={busy} onClick={() => review("approved")}>Approve</Button>
      {!blocked && <Button variant="danger" disabled={busy} onClick={() => review("blocked")}>Block</Button>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
    </div>
  );
}
