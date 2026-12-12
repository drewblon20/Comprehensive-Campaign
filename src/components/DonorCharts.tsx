// The three "at a glance" pictures on a donor's page. Server-rendered SVG, one
// series each, so no legend; hover any bar, month or marker for the details,
// and "See the numbers" for a table.
import type { GivingTrend, Rhythm, Room } from "@/lib/donorviz";
import { shortMoney } from "@/lib/donorviz";

const KIND = { VISIT: "visit", CALL: "call", EMAIL: "email", EVENT: "event" } as Record<string, string>;
const full = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

/** A bar with a 4px rounded top, square at the baseline. */
function bar(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

export function GivingChart({ g, thisYear }: { g: GivingTrend; thisYear: number }) {
  const W = 300, base = 104, top = 22, slot = W / g.bars.length, bw = Math.min(18, slot - 6);
  const max = Math.max(...g.bars.map((b) => b.total), 1);
  const peak = g.bars.reduce((a, b) => (b.total > a.total ? b : a), g.bars[0]);
  if (!g.bars.some((b) => b.total)) return <figure className="dchart"><figcaption><b>Giving by year</b><span className={"dc-tone " + g.tone}>{g.takeaway}</span></figcaption></figure>;
  return (
    <figure className="dchart">
      <figcaption><b>Giving by year</b><span className={"dc-tone " + g.tone}>{g.takeaway}</span></figcaption>
      <svg viewBox={`0 0 ${W} 126`} role="img" aria-label={`Giving by year, ${g.bars[0].year} to ${thisYear}. ${g.takeaway}`}>
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} className="dc-axis" />
        {g.bars.map((b, i) => {
          const h = b.total ? Math.max(3, ((base - top) * b.total) / max) : 0;
          const x = i * slot + (slot - bw) / 2;
          return (
            <g key={b.year} className="dc-hit">
              <title>{`${b.year}${b.year === thisYear ? " (so far)" : ""}: ${b.total ? `${full(b.total)} in ${b.gifts} ${b.gifts === 1 ? "gift" : "gifts"}` : "no gifts"}`}</title>
              <rect x={i * slot} y={0} width={slot} height={base} fill="transparent" />
              {h > 0 && <path d={bar(x, base - h, bw, h)} className={"dc-bar" + (b.year === thisYear ? " partial" : "")} />}
              {(i % 2 === (g.bars.length - 1) % 2) && <text x={i * slot + slot / 2} y={base + 17} className="dc-lab" textAnchor="middle">{`’${String(b.year).slice(2)}`}</text>}
              {b === peak && b.total > 0 && <text x={i * slot + slot / 2} y={base - h - 5} className="dc-val" textAnchor="middle">{shortMoney(b.total)}</text>}
            </g>
          );
        })}
      </svg>
      <details className="dc-table"><summary>See the numbers</summary>
        <table><tbody>{g.bars.filter((b) => b.total).map((b) => <tr key={b.year}><td>{b.year}</td><td className="n">{full(b.total)}</td><td className="n muted">{b.gifts} {b.gifts === 1 ? "gift" : "gifts"}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

export function RhythmChart({ r }: { r: Rhythm }) {
  const W = 300, col = W / 12, base = 62;
  return (
    <figure className="dchart">
      <figcaption><b>Contact in the last 12 months</b><span className={"dc-tone " + (r.gap && r.gap.to - r.gap.from >= 2 ? "down" : r.total ? "steady" : "lapsed")}>{r.takeaway}</span></figcaption>
      <svg viewBox={`0 0 ${W} 82`} role="img" aria-label={`Contact in the last 12 months: ${r.takeaway}`}>
        {r.gap && (
          <g>
            <rect x={r.gap.from * col + 1} y={4} width={(r.gap.to - r.gap.from + 1) * col - 2} height={base - 4} rx="6" className="dc-gap" />
            <text x={((r.gap.from + r.gap.to + 1) * col) / 2} y={18} textAnchor="middle" className="dc-gaplab">No contact</text>
          </g>
        )}
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} className="dc-axis" />
        {r.months.map((m, i) => {
          const cx = i * col + col / 2;
          const shown = m.touches.slice(0, 3);
          return (
            <g key={i} className="dc-hit">
              <title>{`${m.label} ${m.year}: ${m.touches.length ? `${m.touches.length} ${m.touches.length === 1 ? "touch" : "touches"} (${[...new Set(m.touches.map((t) => KIND[t.kind] ?? "touch"))].join(", ")})` : "no contact"}`}</title>
              <rect x={i * col} y={0} width={col} height={base + 16} fill="transparent" />
              {shown.map((_, k) => <circle key={k} cx={cx} cy={base - 9 - k * 12} r="4.5" className="dc-dot" />)}
              {m.touches.length > 3 && <text x={cx} y={base - 9 - 3 * 12 + 3} textAnchor="middle" className="dc-val">+{m.touches.length - 3}</text>}
              <text x={cx} y={base + 16} textAnchor="middle" className="dc-lab">{m.label.slice(0, 1)}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function RoomChart({ room }: { room: NonNullable<Room> }) {
  const W = 300, y = 36, h = 16;
  const scaleMax = Math.max(room.capacity, room.ask) * 1.0;
  const x = (v: number) => Math.max(0, Math.min(W, (v / scaleMax) * W));
  const askX = room.ask ? x(room.ask) : null;
  const capX = x(room.capacity);
  const anchor = (px: number) => (px < 40 ? "start" : px > W - 40 ? "end" : "middle");
  return (
    <figure className="dchart">
      <figcaption><b>Room to grow</b><span className={"dc-tone " + (room.share < 0.25 ? "up" : "steady")}>{room.takeaway}</span></figcaption>
      <svg viewBox={`0 0 ${W} 84`} role="img" aria-label={`Largest gift ${full(room.largest)} against estimated capacity ${full(room.capacity)}${room.ask ? `; current ask ${full(room.ask)}` : ""}. ${room.takeaway}`}>
        <g className="dc-hit"><title>{`Estimated capacity: about ${full(room.capacity)} (${room.source})`}</title>
          <rect x="0" y={y} width={capX} height={h} rx="4" className="dc-track" />
        </g>
        {room.largest > 0 && (
          <g className="dc-hit"><title>{`Largest gift: ${full(room.largest)} (${Math.max(1, Math.round(room.share * 100))}% of capacity)`}</title>
            <rect x="0" y={y} width={Math.max(4, x(room.largest))} height={h} rx="4" className="dc-bar" />
          </g>
        )}
        {askX !== null && (
          <g className="dc-hit"><title>{`Current ask: ${full(room.ask)}`}</title>
            <line x1={askX} x2={askX} y1={y - 12} y2={y + h + 4} className="dc-ref" />
            <rect x={askX - 6} y={y - 14} width="12" height={h + 20} fill="transparent" />
            <text x={askX} y={y - 16} textAnchor={anchor(askX)} className="dc-val">Ask {shortMoney(room.ask)}</text>
          </g>
        )}
        <text x="0" y={y + h + 20} className="dc-lab">Largest gift {shortMoney(room.largest)}</text>
        <text x={capX} y={y + h + 20} textAnchor="end" className="dc-lab">Capacity ~{shortMoney(room.capacity)}</text>
      </svg>
    </figure>
  );
}
