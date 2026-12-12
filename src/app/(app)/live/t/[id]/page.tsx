import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { LocalTime } from "@/components/LocalTime";
import { hostSite } from "../../TrainingCard";

export const metadata = { title: "Free training · Live" };

export default async function TrainingDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireFeature("LIVE");
  const { id } = await params;
  const t = await db.externalTraining.findUnique({ where: { id } });
  if (!t || t.status !== "APPROVED") notFound();
  const past = t.startsAt.getTime() + (t.durationMinutes ?? 60) * 60_000 < Date.now();
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs"><Link href="/live">Live calendar</Link> /</p>
        <article className="panel tcard" style={{ padding: 24 }}>
          <p className="small muted">Free live training · hosted by {t.host}</p>
          <h1 style={{ margin: "4px 0 6px" }}>{t.title}</h1>
          <p className="muted"><LocalTime iso={t.startsAt.toISOString()} />{t.durationMinutes ? ` · ${t.durationMinutes} minutes` : ""}{t.area ? ` · ${t.area}` : ""}</p>
          {t.description && <p>{t.description}</p>}
          {past ? <p className="msg">This session has ended. The host may post a recording on their site.</p> : (
            <div className="tools" style={{ marginTop: 12 }}>
              <a className="btn" href={t.url} target="_blank" rel="noopener noreferrer">Register on {hostSite(t.url)} ↗</a>
              <a className="btn ghost" href={`/api/training-ics/${t.id}`}>Add to my calendar</a>
            </div>
          )}
          <p className="small muted" style={{ marginTop: 16 }}>Run by {t.host}, not The Comprehensive Campaign. You register on their site, and their terms and privacy policy apply. Check the host&rsquo;s page for the latest details.</p>
        </article>
      </div>
    </main>
  );
}
