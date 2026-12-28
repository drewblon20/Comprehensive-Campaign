"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { finishStrategistDoc, signStrategistDoc } from "@/app/strategist-doc-actions";

/** Uploads a document for the strategist to read, then checks back while it's being read. */
export function DocUpload({ accept, maxMb, reading }: { accept: string; maxMb: number; reading: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  // While a document is being read, look again every 20 seconds.
  useEffect(() => {
    if (!reading) return;
    const t = setInterval(() => router.refresh(), 20_000);
    return () => clearInterval(t);
  }, [reading, router]);

  const send = async (f: File) => {
    setErr("");
    if (f.size > maxMb * 1024 * 1024) { setErr(`That file is over ${maxMb} MB.`); return; }
    setBusy(`Uploading ${f.name}…`);
    try {
      const s = await signStrategistDoc(f.name, f.size);
      if ("error" in s) { setErr(s.error); return; }
      const put = await fetch(s.uploadUrl, { method: "PUT", body: f });
      if (!put.ok) { setErr("The upload didn't go through. Try again."); return; }
      setBusy("Handing it to the strategist…");
      const done = await finishStrategistDoc(s.id);
      if ("error" in done) { setErr(done.error); return; }
      router.refresh();
    } catch {
      setErr("The upload didn't go through. Check your connection and try again.");
    } finally {
      setBusy("");
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div>
      <label className="btn sm" style={{ cursor: busy ? "wait" : "pointer" }}>
        {busy ? "Uploading…" : "Add a document"}
        <input ref={input} type="file" accept={accept} disabled={Boolean(busy)} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); }} />
      </label>
      {busy && <p className="small muted" role="status">{busy}</p>}
      {err && <p className="small" role="alert" style={{ color: "var(--bad, #b42318)" }}>{err}</p>}
    </div>
  );
}
