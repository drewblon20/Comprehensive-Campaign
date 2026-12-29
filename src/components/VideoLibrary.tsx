"use client";

import { useRef, useState } from "react";

export type LibVideo = { id: string; title: string; length: string; blurb: string; src: string; poster: string; captions: string; square?: boolean };

// One player with a playlist beside it. Picking a video loads it and plays it (the click allows sound).
export function VideoLibrary({ videos }: { videos: LibVideo[] }) {
  const [cur, setCur] = useState(0);
  const ref = useRef<HTMLVideoElement>(null);
  const v = videos[cur];
  function pick(i: number) {
    setCur(i);
    requestAnimationFrame(() => { const el = ref.current; if (el) { el.load(); el.play().catch(() => {}); } });
  }
  return (
    <div className="vlib">
      <div className="vlibmain">
        <div className={"vlibframe" + (v.square ? " sq" : "")}>
          <video key={v.id} ref={ref} controls preload="none" playsInline poster={v.poster}>
            <source src={v.src} type="video/mp4" />
            <track kind="captions" src={v.captions} srcLang="en" label="English" />
          </video>
        </div>
        <h3>{v.title} <span className="muted small">{v.length}</span></h3>
        <p className="muted">{v.blurb}</p>
      </div>
      <ol className="vliblist" aria-label="More videos">
        {videos.map((x, i) => (
          <li key={x.id}>
            <button type="button" onClick={() => pick(i)} aria-current={i === cur ? "true" : undefined} className={i === cur ? "on" : ""}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.poster} alt="" loading="lazy" />
              <span><b>{x.title}</b><span className="small muted">{x.length} · {x.blurb}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
