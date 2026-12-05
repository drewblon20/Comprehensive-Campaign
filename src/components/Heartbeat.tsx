"use client";

import { useEffect } from "react";

/** Counts active time: one heartbeat a minute while the tab is visible and the person was active recently. */
export function Heartbeat() {
  useEffect(() => {
    let last = Date.now();
    const mark = () => (last = Date.now());
    const evs = ["pointermove", "keydown", "scroll", "touchstart", "click"] as const;
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      const path = location.pathname;
      // Watching a stream or listening counts as active for longer.
      const idleLimit = path.startsWith("/live") || path.startsWith("/podcast") ? 15 * 60_000 : 3 * 60_000;
      if (Date.now() - last > idleLimit) return;
      fetch("/api/ping", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }), keepalive: true }).catch(() => {});
    };
    const first = setTimeout(beat, 5_000);
    const t = setInterval(beat, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      evs.forEach((e) => window.removeEventListener(e, mark));
    };
  }, []);
  return null;
}
