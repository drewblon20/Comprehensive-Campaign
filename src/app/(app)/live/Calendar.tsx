"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export type CalItem = { id: string; title: string; iso: string; href: string; kind: "event" | "leadership" | "talk" | "mine" | "training" };

const KIND_LABEL: Record<CalItem["kind"], string> = { event: "CC live event", leadership: "Leadership briefing", talk: "Open conversation", mine: "Your conversation", training: "Free training (outside host)" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** A month calendar in the viewer's own time zone. */
export function Calendar({ items }: { items: CalItem[] }) {
  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const byDay = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    for (const it of [...items].sort((a, b) => a.iso.localeCompare(b.iso))) {
      const k = key(new Date(it.iso));
      m.set(k, [...(m.get(k) ?? []), it]);
    }
    return m;
  }, [items]);
  const start = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const weeks = cells[35].getMonth() !== month.getMonth() ? cells.slice(0, 35) : cells;
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const monthItems = items.filter((i) => { const d = new Date(i.iso); return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear(); });
  return (
    <section className="panel cal" aria-label="Calendar">
      <div className="calhead">
        <h2>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
        <div className="tools">
          <button type="button" className="btn ghost sm" onClick={() => shift(-1)} aria-label="Previous month">←</button>
          <button type="button" className="btn ghost sm" onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>Today</button>
          <button type="button" className="btn ghost sm" onClick={() => shift(1)} aria-label="Next month">→</button>
        </div>
      </div>
      <p className="calkey small">
        {(["event", "leadership", "talk", "mine", "training"] as const).map((k) => <span key={k}><i className={"dot " + k} aria-hidden="true" />{KIND_LABEL[k]}</span>)}
      </p>
      <div className="calgrid">
        {DAYS.map((d) => <div key={d} className="calday" aria-hidden="true">{d}</div>)}
        {weeks.map((d) => {
          const list = byDay.get(key(d)) ?? [];
          const out = d.getMonth() !== month.getMonth();
          const isToday = key(d) === key(today);
          return (
            <div key={key(d)} className={"calcell" + (out ? " out" : "") + (isToday ? " today" : "")}>
              <span className="caln"><span className="sr-only">{d.toLocaleDateString("en-US", { weekday: "long", month: "long" })} </span>{d.getDate()}</span>
              {list.map((it) => (
                <Link key={it.id} href={it.href} className={"calitem " + it.kind} title={`${KIND_LABEL[it.kind]}: ${it.title}`}>
                  <b>{time(it.iso)}</b> {it.title}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      {/* On phones the grid is hidden; this list shows the month instead. */}
      <ul className="callist">
        {monthItems.length ? monthItems.sort((a, b) => a.iso.localeCompare(b.iso)).map((it) => (
          <li key={it.id}>
            <i className={"dot " + it.kind} aria-hidden="true" />
            <span className="small muted">{new Date(it.iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {time(it.iso)}</span>
            <Link href={it.href}>{it.title}</Link>
          </li>
        )) : <li className="muted">Nothing scheduled this month.</li>}
      </ul>
    </section>
  );
}
