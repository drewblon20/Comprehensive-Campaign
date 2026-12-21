"use client";

import { useState } from "react";
import { upload } from "@vercel/blob/client";
import { setAcademyVideo } from "@/app/video-actions";

/** Upload the finished file for one CC Academy video. Saving it publishes the video with its captions and chapters. */
/** Sends a file to a signed R2 address with progress. */
function putWithProgress(url: string, f: File, onPct: (n: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.upload.onprogress = (e) => e.lengthComputable && onPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error("The upload didn't work. Try again.")));
    x.onerror = () => reject(new Error("The upload didn't work. Try again."));
    x.send(f);
  });
}

export function AcademyUpload({ id, title, hasFile, r2 = false }: { id: string; title: string; hasFile: boolean; r2?: boolean }) {
  const [pct, setPct] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setMsg("");
    setPct(0);
    try {
      const safe = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60);
      let url: string;
      if (r2) {
        const sig = await fetch("/api/r2-upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sign", name: `${Date.now().toString(36)}-${safe}` }) }).then((r) => r.json());
        if (!sig.uploadUrl) throw new Error(sig.error ?? "The upload didn't work. Try again.");
        await putWithProgress(sig.uploadUrl, f, setPct);
        url = sig.url;
      } else {
        const res = await upload(`academy/${safe}`, f, { access: "public", handleUploadUrl: "/api/upload-video", clientPayload: "platform", contentType: f.type, multipart: f.size > 20 * 1024 * 1024, onUploadProgress: (p) => setPct(Math.round(p.percentage)) });
        url = res.url;
      }
      const r = await setAcademyVideo(id, url);
      setPct(null);
      setMsg(r.error ?? "Uploaded and published.");
    } catch (e) {
      setPct(null);
      setMsg(e instanceof Error ? e.message : "The upload didn't work. Try again.");
    }
  };
  return (
    <label className="small">
      <span className="btn ghost sm" style={{ cursor: "pointer" }}>{hasFile ? "Replace file" : "Upload video file"}</span>
      <input type="file" hidden accept="video/mp4,video/webm,video/quicktime,video/x-m4v" aria-label={`Video file for ${title}`} onChange={(e) => onFile(e.target.files?.[0])} disabled={pct !== null} />
      {pct !== null && <span className="muted" role="status"> Uploading… {pct}%</span>}
      {msg && <span className="muted" role="status"> {msg}</span>}
    </label>
  );
}
