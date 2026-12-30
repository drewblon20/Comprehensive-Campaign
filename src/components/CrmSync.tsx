"use client";
// Runs a Raiser's Edge sync step by step, so a large portfolio never hits the page's time limit.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { syncCrmNow } from "@/app/crm-actions";

export function CrmSync({ resume }: { resume: boolean }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const router = useRouter();
  async function go() {
    setBusy(true);
    setNote("Starting…");
    try {
      for (let i = 0; i < 60; i++) {
        const r = await syncCrmNow();
        setNote(r.message);
        if (r.done) break;
      }
    } catch {
      setNote("The sync was interrupted. Choose Sync now again to carry on from where it stopped.");
    }
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="tools" style={{ alignItems: "center" }}>
      <button type="button" className="btn" onClick={go} disabled={busy} aria-busy={busy}>{busy ? "Syncing…" : resume ? "Finish the sync" : "Sync now"}</button>
      <span className="small muted" role="status" aria-live="polite">{note}</span>
    </div>
  );
}
