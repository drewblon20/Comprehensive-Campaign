"use client";

import { useEffect, useRef, useState } from "react";
import type { Slide } from "@/lib/narration";

/**
 * A narrated slide video. Plays recorded voice files when the module has them,
 * otherwise reads the narration with the browser's voice. Slides advance with the voice.
 */
export function ModuleIntro({ module, title, slides, recorded }: { module: number; title: string; slides: Slide[]; recorded: boolean }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [captions, setCaptions] = useState(true);
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);
  const s = slides[i];
  const src = (k: number) => `/audio/modules/module-${String(module).padStart(2, "0")}/slide-${k + 1}.mp3`;

  const stopAll = () => {
    run.current++;
    audio.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  };
  useEffect(() => stopAll, []);

  const play = (k: number) => {
    stopAll();
    const me = run.current;
    setI(k); setPlaying(true);
    const next = () => { if (run.current !== me) return; if (k + 1 < slides.length) play(k + 1); else { setPlaying(false); } };
    if (recorded) {
      const a = audio.current ?? (audio.current = new Audio());
      a.src = src(k); a.onended = next; a.play().catch(() => setPlaying(false));
    } else if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(slides[k].narration);
      const v = window.speechSynthesis.getVoices().find((x) => /en[-_]US/i.test(x.lang) && /natural|neural|samantha|google/i.test(x.name));
      if (v) u.voice = v;
      u.onend = next;
      window.speechSynthesis.speak(u);
    } else {
      setPlaying(false);
    }
  };
  const pause = () => { stopAll(); setPlaying(false); };

  return (
    <div className="mintro">
      <div className="mstage" aria-live="polite">
        <div className="mslide" key={i}>
          <span className="mkicker">Module {module} · {title}</span>
          <h2>{s.heading}</h2>
          <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
        {captions && playing && <p className="mcap">{s.narration}</p>}
        <div className="mprog" aria-hidden="true">{slides.map((_, k) => <i key={k} className={k < i ? "done" : k === i ? "on" : ""} />)}</div>
      </div>
      <div className="mctl">
        {playing ? <button type="button" className="btn" onClick={pause}>❚❚ Pause</button> : <button type="button" className="btn" onClick={() => play(i)}>▶ {i ? "Play from here" : "Play"}</button>}
        <button type="button" className="btn ghost sm" onClick={() => play(Math.max(0, i - 1))} disabled={i === 0}>← Back</button>
        <button type="button" className="btn ghost sm" onClick={() => (playing ? play(Math.min(slides.length - 1, i + 1)) : setI(Math.min(slides.length - 1, i + 1)))} disabled={i === slides.length - 1}>Next →</button>
        <span className="small muted">Slide {i + 1} of {slides.length}</span>
        <label className="small muted check"><input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} /> Captions</label>
      </div>
      {!recorded && <p className="small muted">Narrated by your browser&rsquo;s voice for now. Studio narration is on the way.</p>}
      <details className="small" style={{ marginTop: 10 }}><summary>Read the full script</summary>{slides.map((x, k) => <p key={k}><b>{x.heading}.</b> {x.narration}</p>)}</details>
    </div>
  );
}
