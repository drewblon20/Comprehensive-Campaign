"use client";

import { useState } from "react";
import { upload } from "@vercel/blob/client";
import { setAcademyVideo } from "@/app/video-actions";

/** Upload the finished file for one CC Academy video. Saving it publishes the video with its captions and chapters. */
export function AcademyUpload({ id, title, hasFile }: { id: string; title: string; hasFile: boolean }) {
  const [pct, setPct] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setMsg("");
    setPct(0);
    try {
      const safe = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60);
      const res = await upload(`academy/${safe}`, f, { access: "public", handleUploadUrl: "/api/upload-video", clientPayload: "platform", contentType: f.type, multipart: f.size > 20 * 1024 * 1024, onUploadProgress: (p) => setPct(Math.round(p.percentage)) });
      const r = await setAcademyVideo(id, res.url);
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
