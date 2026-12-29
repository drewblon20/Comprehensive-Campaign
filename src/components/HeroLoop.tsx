"use client";

import { useEffect, useRef, useState } from "react";

// Silent product loop for the landing hero. Autoplays muted, can be paused,
// and stays still for people who ask their device for reduced motion.
export function HeroLoop({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, []);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().then(() => setPlaying(true)).catch(() => {});
    else { v.pause(); setPlaying(false); }
  }

  return (
    <div className="heroloop">
      <video ref={ref} muted loop playsInline preload="auto" poster={poster} aria-label="A short silent preview: a video practice meeting, the scored debrief, the strategist and the leader view">
        <source src={src} type="video/mp4" />
      </video>
      <button type="button" className="looptoggle" onClick={toggle} aria-label={playing ? "Pause preview" : "Play preview"}>
        {playing
          ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1" width="3.5" height="12" fill="currentColor" /><rect x="8.5" y="1" width="3.5" height="12" fill="currentColor" /></svg>
          : <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1l10 6-10 6z" fill="currentColor" /></svg>}
      </button>
      <a href="#trailer" className="loopsound">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor" /><path d="M11 5.5c1 1.4 1 3.6 0 5M13 3.5c2 2.6 2 6.4 0 9" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
        Watch the full trailer with sound
      </a>
    </div>
  );
}
