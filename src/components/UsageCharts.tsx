import { duration, SECTION_LABEL } from "@/lib/usage";

/** Daily active time as a row of bars. */
export function DayBars({ data, label }: { data: { day: Date; seconds: number }[]; label: string }) {
  const max = Math.max(60, ...data.map((d) => d.seconds));
  const total = data.reduce((a, d) => a + d.seconds, 0);
  return (
    <figure className="daybars">
      <figcaption className="small muted">{label}: <b>{duration(total)}</b></figcaption>
      <div className="bars" role="img" aria-label={`${label}: ${duration(total)} in total`}>
        {data.map((d) => (
          <span key={d.day.toISOString()} style={{ height: `${Math.max(2, (d.seconds / max) * 100)}%` }} title={`${d.day.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}: ${duration(d.seconds)}`} />
        ))}
      </div>
    </figure>
  );
}

/** Time by section as labelled horizontal bars. */
export function SectionBars({ data }: { data: { section: string; seconds: number }[] }) {
  if (!data.length) return <p className="muted">No activity recorded yet.</p>;
  const max = data[0].seconds || 1;
  return (
    <div>
      {data.map((d) => (
        <div key={d.section} className="row">
          <span>{SECTION_LABEL[d.section] ?? d.section}</span>
          <b>{duration(d.seconds)}</b>
          <div className="bar"><span className="a" style={{ width: `${(d.seconds / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
