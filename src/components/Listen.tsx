"use client";

import { useEffect, useRef, useState } from "react";

const KEY = "cc-listen-voice";
const RATE_KEY = "cc-listen-rate";

/** Higher is better: natural and neural voices first, novelty and robotic voices last. */
function voiceScore(v: SpeechSynthesisVoice): number {
  const n = v.name;
  if (!/^en/i.test(v.lang)) return -1;
  if (/albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy|espeak|compact/i.test(n)) return 0;
  let s = 10;
  if (/natural|neural|online/i.test(n)) s += 60; // Edge and Windows natural voices
  if (/premium|enhanced|siri/i.test(n)) s += 50; // Apple high-quality voices
  if (/^google/i.test(n)) s += 40; // Chrome's cloud voices
  if (/ava|samantha|allison|aria|jenny|guy|zira|serena|daniel|karen|moira|tessa|evan|nathan|zoe/i.test(n)) s += 15;
  if (/en[-_]US/i.test(v.lang)) s += 5;
  if (!v.localService) s += 3;
  return s;
}

/** Turns lesson text into something that sounds natural read aloud. */
function speakable(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((p) =>
      p
        .split("\n")
        .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
        .filter(Boolean)
        .map((line) => (/[.!?:;]$/.test(line) ? line : line + "."))
        .join(" ")
        .replace(/[#*_`>|]+/g, "")
        .replace(/\be\.g\.,?/gi, "for example,")
        .replace(/\bi\.e\.,?/gi, "that is,")
        .replace(/\bvs\.?\b/gi, "versus")
        .replace(/\betc\./gi, "and so on.")
        .replace(/&/g, " and ")
        .replace(/\s*\/\s*/g, " or ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
}

/** Splits a paragraph into sentence groups short enough that no browser cuts them off. */
function chunks(paragraph: string): string[] {
  return paragraph.split(/(?<=[.!?])\s+/).reduce<string[]>((a, s) => {
    if (a.length && (a[a.length - 1] + " " + s).length < 200) a[a.length - 1] += " " + s;
    else a.push(s);
    return a;
  }, []);
}

/** Reads text aloud with the best voice this device has. Free, private, works offline. */
export function Listen({ text, label = "Listen" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [rate, setRate] = useState(1);
  const [ok, setOk] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState("");
  const queue = useRef<{ text: string; pause: number }[]>([]);
  const run = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceRef = useRef<SpeechSynthesisVoice | undefined>(undefined);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    setOk(true);
    try {
      setVoiceName(localStorage.getItem(KEY) ?? "");
      const r = Number(localStorage.getItem(RATE_KEY));
      if (r) setRate(r);
    } catch {}
    const load = () => {
      const list = window.speechSynthesis.getVoices().filter((v) => voiceScore(v) > 0).sort((a, b) => voiceScore(b) - voiceScore(a));
      if (list.length) setVoices(list);
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.speechSynthesis.cancel();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!ok) return null;
  const voice = voices.find((v) => v.name === voiceName) ?? voices[0];
  voiceRef.current = voice;

  const speakFrom = (i: number, r: number, id: number) => {
    if (id !== run.current) return;
    const item = queue.current[i];
    if (!item) { setState("idle"); return; }
    const u = new SpeechSynthesisUtterance(item.text);
    u.rate = r;
    u.pitch = 1;
    const v = voiceRef.current;
    if (v) { u.voice = v; u.lang = v.lang; }
    u.onend = () => { timer.current = setTimeout(() => speakFrom(i + 1, r, id), item.pause); };
    u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled") speakFrom(i + 1, r, id); };
    window.speechSynthesis.speak(u);
  };
  const begin = (r = rate) => {
    window.speechSynthesis.cancel();
    if (timer.current) clearTimeout(timer.current);
    // A short breath between sentences, a longer one between paragraphs.
    queue.current = speakable(text).flatMap((p) => chunks(p).map((c, k, all) => ({ text: c, pause: k === all.length - 1 ? 450 : 120 })));
    const id = ++run.current;
    setState("playing");
    speakFrom(0, r, id);
  };
  const toggle = () => {
    const synth = window.speechSynthesis;
    if (state === "idle") return begin();
    if (state === "playing") { synth.pause(); setState("paused"); } else { synth.resume(); setState("playing"); }
  };
  const stop = () => { run.current++; window.speechSynthesis.cancel(); if (timer.current) clearTimeout(timer.current); setState("idle"); };
  const pickVoice = (name: string) => {
    setVoiceName(name);
    voiceRef.current = voices.find((v) => v.name === name) ?? voiceRef.current;
    try { localStorage.setItem(KEY, name); } catch {}
    if (state !== "idle") begin();
  };
  const pickRate = (r: number) => {
    setRate(r);
    try { localStorage.setItem(RATE_KEY, String(r)); } catch {}
    if (state !== "idle") begin(r);
  };
  const short = (v: SpeechSynthesisVoice) => v.name.replace(/^(Microsoft|Google)\s+/, "").replace(/\s*Online\s*\(Natural\)/, " (natural)").replace(/\s+-\s+English.*$/, "");

  return (
    <div className="listen" role="group" aria-label="Listen to this lesson">
      <button type="button" className="btn sm" onClick={toggle} aria-pressed={state === "playing"}>
        {state === "playing" ? "❚❚ Pause" : state === "paused" ? "▶ Resume" : `▶ ${label}`}
      </button>
      {state !== "idle" && <button type="button" className="btn ghost sm" onClick={stop}>Stop</button>}
      <label className="small muted">Speed <select value={rate} onChange={(e) => pickRate(Number(e.target.value))}>{[0.85, 0.95, 1, 1.1, 1.25, 1.5].map((r) => <option key={r} value={r}>{r}×</option>)}</select></label>
      {voices.length > 1 && (
        <label className="small muted">Voice <select value={voice?.name ?? ""} onChange={(e) => pickVoice(e.target.value)}>{voices.slice(0, 14).map((v) => <option key={v.name} value={v.name}>{short(v)}</option>)}</select></label>
      )}
    </div>
  );
}
