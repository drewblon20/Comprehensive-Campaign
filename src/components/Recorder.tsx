"use client";

import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { attachAudio } from "@/app/content-actions";

type Phase = "idle" | "recording" | "recorded" | "uploading" | "saved" | "error";

const pickType = () => {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) if (MediaRecorder.isTypeSupported(t)) return t;
  return "";
};
const extFor = (type: string) => (type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("mpeg") ? "mp3" : type.includes("wav") ? "wav" : "webm");
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function Recorder({ episodeId, title, storageReady }: { episodeId: string; title: string; storageReady: boolean }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [msg, setMsg] = useState("");
  const [secs, setSecs] = useState(0);
  const [pct, setPct] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const take = (b: Blob) => {
    setBlob(b);
    setUrl(URL.createObjectURL(b));
    setPhase("recorded");
  };

  async function start() {
    setMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = pickType();
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        take(new Blob(chunks, { type: (r.mimeType || "audio/webm").split(";")[0] }));
      };
      r.start(1000);
      rec.current = r;
      setSecs(0);
      timer.current = setInterval(() => setSecs((x) => x + 1), 1000);
      setPhase("recording");
    } catch {
      setPhase("error");
      setMsg("The microphone isn't available. Allow microphone access in your browser, or upload a file instead.");
    }
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stop();
  }

  async function save() {
    if (!blob) return;
    setPhase("uploading");
    setPct(0);
    try {
      const safe = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "episode";
      const type = blob.type || "audio/webm";
      const file = new Blob([blob], { type });
      const res = await upload(`podcast/${safe}.${extFor(type)}`, file, {
        access: "public",
        handleUploadUrl: "/api/upload",
        clientPayload: episodeId,
        contentType: type,
        multipart: file.size > 20 * 1024 * 1024,
        onUploadProgress: (p) => setPct(Math.round(p.percentage)),
      });
      const r = await attachAudio(episodeId, res.url, file.size);
      if (r?.error) throw new Error(r.error);
      setPhase("saved");
      setMsg("Saved. The recording is attached to this episode.");
    } catch (e) {
      setPhase("recorded");
      setMsg(e instanceof Error && e.message ? `Upload failed: ${e.message}` : "Upload failed. Try again.");
    }
  }

  return (
    <div className="recorder">
      <div className="recstage" data-phase={phase}>
        <span className="recdot" aria-hidden="true" />
        <strong className="recclock" aria-live="polite">{phase === "recording" ? clock(secs) : phase === "uploading" ? `${pct}%` : clock(secs)}</strong>
        <span className="muted small">
          {phase === "idle" && "Ready to record"}
          {phase === "recording" && "Recording…"}
          {phase === "recorded" && "Listen back, then save it to the episode"}
          {phase === "uploading" && "Uploading…"}
          {phase === "saved" && "Saved"}
          {phase === "error" && "Microphone unavailable"}
        </span>
      </div>
      {url && <audio controls src={url} style={{ width: "100%" }} />}
      <div className="tools">
        {(phase === "idle" || phase === "error" || phase === "saved") && (
          <button type="button" className="btn" onClick={start}>{phase === "saved" ? "Record again" : "Start recording"}</button>
        )}
        {phase === "recording" && <button type="button" className="btn" onClick={stop}>Stop</button>}
        {phase === "recorded" && (
          <>
            {storageReady && <button type="button" className="btn" onClick={save}>Save to episode</button>}
            <button type="button" className="btn ghost" onClick={start}>Record again</button>
            <a className="btn ghost" href={url} download={`${title || "episode"}.${extFor(blob?.type ?? "")}`}>Download</a>
          </>
        )}
        {phase !== "recording" && phase !== "uploading" && (
          <label className="btn ghost filebtn">
            Upload a file
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) { setSecs(0); take(f); }
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      {msg && <p className={"msg " + (phase === "saved" ? "ok" : "err")} role="status">{msg}</p>}
      {!storageReady && <p className="muted small">File storage isn&apos;t set up on this server, so recordings can be downloaded but not saved here.</p>}
    </div>
  );
}
