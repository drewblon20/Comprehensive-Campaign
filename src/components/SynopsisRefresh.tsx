"use client";
// When the donor's record has changed since the AI paragraph was written, rewrite it in the background
// and show the new one. The page never waits for it.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { refreshSynopsis } from "@/app/synopsis-actions";

export function SynopsisRefresh({ id }: { id: string }) {
  const router = useRouter();
  const ran = useRef(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    refreshSynopsis(id).then((changed) => { setBusy(false); if (changed) router.refresh(); }).catch(() => setBusy(false));
  }, [id, router]);
  return busy ? <span className="small muted" role="status"> · updating…</span> : null;
}
