"use client";

import { useEffect, useState } from "react";

/** Shows a date and time in the viewer's own time zone. */
export function LocalTime({ iso, withTime = true }: { iso: string; withTime?: boolean }) {
  const [text, setText] = useState(() =>
    new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }),
  );
  useEffect(() => {
    const d = new Date(iso);
    setText(
      d.toLocaleString("en-US", withTime ? { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric", year: "numeric" }),
    );
  }, [iso, withTime]);
  return <time dateTime={iso}>{text}</time>;
}

/** A date-and-time input that also submits the moment as an exact ISO time (startsAtISO). */
export function DateTimeField({ name, label, defaultIso }: { name: string; label: string; defaultIso?: string }) {
  const toLocalInput = (iso: string) => {
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const [local, setLocal] = useState("");
  useEffect(() => {
    setLocal(toLocalInput(defaultIso ?? new Date(Date.now() + 7 * 86_400_000).toISOString()));
  }, [defaultIso]);
  const iso = local ? new Date(local).toISOString() : "";
  return (
    <label className="field" htmlFor={"f_" + name}>
      <span>{label}</span>
      <input id={"f_" + name} type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} required />
      <input type="hidden" name={name + "ISO"} value={iso} />
      <small className="muted">In your time zone.</small>
    </label>
  );
}
