"use client";

import { useEffect, useRef, useState } from "react";

/** Reads text aloud with the browser's own voice. Free, private, and works offline. */
export function Listen({ text, label = "Listen" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [rate, setRate] = useState(1);
  const [ok, setOk] = useState(false);
  const chunks = useRef<string[]>([]);
  useEffect(() => {
    setOk(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); };
  }, []);
  if (!ok) return null;
  const speakFrom = (i: number, r = rate) => {
    const synth = window.speechSynthesis;
    if (i >= chunks.current.length) { setState("idle"); return; }
    const u = new SpeechSynthesisUtterance(chunks.current[i]);
    u.rate = r;
    const v = synth.getVoices().find((x) => /en[-_]US/i.test(x.lang) && /natural|neural|samantha|google/i.test(x.name)) ?? synth.getVoices().find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    u.onend = () => speakFrom(i + 1, r);
    synth.speak(u);
  };
  const start = () => {
    window.speechSynthesis.cancel();
    // Short chunks: some browsers stop long utterances part-way.
    chunks.current = text.split(/(?<=[.!?])\s+/).reduce<string[]>((a, s) => { if (a.length && (a[a.length - 1] + " " + s).length < 220) a[a.length - 1] += " " + s; else a.push(s); return a; }, []);
    setState("playing");
    speakFrom(0);
  };
  const toggle = () => {
    const synth = window.speechSynthesis;
    if (state === "idle") return start();
    if (state === "playing") { synth.pause(); setState("paused"); } else { synth.resume(); setState("playing"); }
  };
  const stop = () => { window.speechSynthesis.cancel(); setState("idle"); };
  return (
    <div className="listen" role="group" aria-label="Listen to this lesson">
      <button type="button" className="btn sm" onClick={toggle} aria-pressed={state === "playing"}>
        {state === "playing" ? "❚❚ Pause" : state === "paused" ? "▶ Resume" : `▶ ${label}`}
      </button>
      {state !== "idle" && <button type="button" className="btn ghost sm" onClick={stop}>Stop</button>}
      <label className="small muted">Speed <select value={rate} onChange={(e) => { const r = Number(e.target.value); setRate(r); if (state !== "idle") { window.speechSynthesis.cancel(); setState("playing"); speakFrom(0, r); } }}>{[0.9, 1, 1.15, 1.3, 1.5].map((r) => <option key={r} value={r}>{r}×</option>)}</select></label>
    </div>
  );
}
