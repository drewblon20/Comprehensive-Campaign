"use client";

import { useState } from "react";

export function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copyrow">
      <input readOnly value={url} aria-label="Public page address" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn sm" onClick={async () => { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); }}>{done ? "Copied" : "Copy link"}</button>
    </div>
  );
}
