import { embedUrl, safeHttps } from "@/lib/video";
import { money, pct } from "./util";
import { LocalTime } from "@/components/LocalTime";

type E = { title: string; description: string; startsAt: Date; status: string; access: string; videoUrl: string; goal: number; raised: number };

/** The featured stream: video on the left, live giving bar on the right. */
export function Stage({ ev, publicView = false }: { ev: E; publicView?: boolean }) {
  const src = embedUrl(ev.videoUrl);
  const link = safeHttps(ev.videoUrl);
  return (
    <div className={"stage" + (ev.goal > 0 || ev.description ? "" : " solo")}>
      <div className="screen">
        {src ? (
          <iframe src={src} title={ev.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
        ) : (
          <div className="screenfill">
            <div className="screentags">
              <span className={"tag" + (ev.status === "LIVE" ? " hot" : "")}>{ev.status === "LIVE" ? "Live now" : ev.status === "REPLAY" ? "Replay" : "Up next"}</span>
              {ev.access === "TEAM" && <span className="tag">Team only</span>}
            </div>
            <h2>{ev.title}</h2>
            <p><LocalTime iso={ev.startsAt.toISOString()} /></p>
            {link ? (
              <a className="btn" href={link} target="_blank" rel="noopener noreferrer">Watch</a>
            ) : (
              <p className="small" style={{ color: "#9fb0c9" }}>{publicView ? "The stream starts here at the scheduled time." : "Add a YouTube or Vimeo link and the stream plays here."}</p>
            )}
          </div>
        )}
      </div>
      {(ev.goal > 0 || ev.description) && <div className="panel givebox">
        <h2>{ev.goal > 0 ? "Live giving" : "About this event"}</h2>
        {ev.goal > 0 ? (
          <>
            <p className="price">{money(ev.raised)} <small>of {money(ev.goal)}</small></p>
            <div className="row"><div className="bar thick"><span className="a" style={{ width: `${pct(ev.raised, ev.goal)}%` }} /></div></div>
            <p className="muted small">{Math.round(pct(ev.raised, ev.goal))}% of the goal</p>
          </>
        ) : null}
        {ev.description && <p className="muted" style={{ marginTop: 10 }}>{ev.description}</p>}
      </div>}
    </div>
  );
}
