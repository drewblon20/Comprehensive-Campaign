import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";

export type TrainingLite = { id: string; title: string; host: string; startsAt: Date; durationMinutes: number | null; url: string; area: string };

export const hostSite = (u: string) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return "the host's site"; } };

export function TrainingCard({ t }: { t: TrainingLite }) {
  return (
    <article className="panel tcard">
      <p className="small muted">{t.host}</p>
      <h3><Link href={`/live/t/${t.id}`}>{t.title}</Link></h3>
      <p className="small muted"><LocalTime iso={t.startsAt.toISOString()} />{t.durationMinutes ? ` · ${t.durationMinutes} min` : ""}</p>
      <p className="small cardfoot">
        {t.area && <span className="tag area">{t.area}</span>}
        <a href={t.url} target="_blank" rel="noopener noreferrer">Register on {hostSite(t.url)} ↗</a>
      </p>
    </article>
  );
}
