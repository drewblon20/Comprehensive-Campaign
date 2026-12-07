"use client";

import { useRef, useState } from "react";

export type GuideChapter = { id: string; title: string; start: number; text: string[] };
const PATHS: { who: string; chapters: string[] }[] = [
  { who: "New gift officer", chapters: ["week", "learn", "practice", "connections"] },
  { who: "Major or principal gifts officer", chapters: ["pipeline", "connections", "practice", "engage"] },
  { who: "Manager or campaign leader", chapters: ["week", "team", "campaign", "research"] },
  { who: "Prospect research or advancement services", chapters: ["research", "connections", "pipeline"] },
  { who: "One-person shop", chapters: ["week", "learn", "network", "campaign"] },
  { who: "Board member or volunteer", chapters: ["welcome", "learn", "campaign"] },
];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The full platform guide: one long video with chapters, role paths and the transcript. */
export function GuidePlayer({ chapters, total }: { chapters: GuideChapter[]; total: number }) {
  const v = useRef<HTMLVideoElement>(null);
  const [at, setAt] = useState(0);
  const jump = (id: string) => {
    const c = chapters.find((x) => x.id === id);
    if (!c || !v.current) return;
    v.current.currentTime = c.start;
    v.current.play().catch(() => {});
    v.current.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const current = [...chapters].reverse().find((c) => at >= c.start)?.id;
  return (
    <div className="guide">
      <div className="tourframe">
        <video ref={v} controls preload="metadata" poster="/video/guide-poster.jpg" playsInline onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}>
          <source src="/video/guide.mp4" type="video/mp4" />
          <track kind="chapters" src="/video/guide-chapters.vtt" srcLang="en" label="Chapters" />
          <track kind="captions" src="/video/guide.vtt" srcLang="en" label="English" />
        </video>
      </div>
      <div className="guidegrid">
        <section className="panel" aria-labelledby="ch">
          <h2 id="ch" className="sech">Chapters{total ? ` · ${Math.round(total / 60)} minutes` : ""}</h2>
          <ol className="chapters">
            {chapters.map((c, i) => (
              <li key={c.id} className={current === c.id ? "on" : undefined}>
                <button type="button" className="linkbtn" onClick={() => jump(c.id)}><span className="small muted">{mmss(c.start)}</span> {i + 1}. {c.title}</button>
              </li>
            ))}
          </ol>
        </section>
        <section className="panel" aria-labelledby="who">
          <h2 id="who" className="sech">Short on time? Start here</h2>
          <ul className="paths">
            {PATHS.map((p) => (
              <li key={p.who}>
                <b>{p.who}</b>
                <span>{p.chapters.map((id) => { const c = chapters.find((x) => x.id === id); return c ? <button key={id} type="button" className="chip" onClick={() => jump(id)}>{c.title.split(":")[0]}</button> : null; })}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <details className="panel" style={{ marginTop: 16 }}>
        <summary><b>Read the full transcript</b></summary>
        {chapters.map((c, i) => (
          <div key={c.id} className="prose" style={{ marginTop: 14 }}>
            <h3>{i + 1}. {c.title}</h3>
            {c.text.map((t, k) => <p key={k}>{t}</p>)}
          </div>
        ))}
      </details>
    </div>
  );
}
