"use client";

import { useEffect, useState } from "react";

/** Time left in the video meeting. The call itself ends at the limit. */
export function VideoTimer({ start, minutes }: { start: string; minutes: number }) {
  const end = new Date(start).getTime() + minutes * 60_000;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((end - now) / 1000));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <div className={"vtimer" + (left === 0 ? " over" : left <= 120 ? " low" : "")} role="timer" aria-live={left <= 60 ? "polite" : "off"}>
      <span>{left === 0 ? "Time's up. End the meeting below for your debrief." : left <= 120 ? "Two minutes left: time to land your next step." : "Time left in this meeting"}</span>
      <b>{mm}:{ss}</b>
    </div>
  );
}
