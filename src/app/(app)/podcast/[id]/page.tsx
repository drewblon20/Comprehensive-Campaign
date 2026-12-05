import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { canEditCampaignData } from "@/lib/permissions";
import { deleteEpisode } from "../../../content-actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Recorder } from "@/components/Recorder";
import { EpisodeForm } from "../EpisodeForm";

export const metadata = { title: "Episode" };

export default async function EpisodePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const s = await requireFeature("PODCAST");
  const staff = canEditCampaignData(s.role);
  const ep = await db.episode.findFirst({ where: { id, orgId: s.org.id, ...(staff ? {} : { status: "PUBLISHED" }) }, include: { priority: true } });
  if (!ep) notFound();
  if (!staff) {
    return (
      <main className="band">
        <article className="wrap narrow article">
          <p className="muted">Episode {ep.number}{ep.releaseDate ? ` · ${formatDate(ep.releaseDate)}` : ""}</p>
          <h1>{ep.title}</h1>
          {ep.guest && <p className="muted">With {ep.guest}</p>}
          {ep.audioUrl && <audio controls src={ep.audioUrl} style={{ width: "100%", margin: "16px 0" }} />}
          <div className="prose">{ep.summary.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div>
        </article>
      </main>
    );
  }
  const priorities = await db.priority.findMany({ where: { campaign: { orgId: s.org.id } }, orderBy: { sort: "asc" } });
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div><p className="muted">Episode {ep.number}</p><h1>{ep.title}</h1></div>
          <form action={deleteEpisode}>
            <input type="hidden" name="id" value={ep.id} />
            <ConfirmButton label="Delete episode" confirmLabel="Click again to delete" />
          </form>
        </div>
        {isNew && <p className="msg ok" style={{ marginBottom: 16 }}>Episode created. Record it below whenever you&apos;re ready.</p>}
        <div className="grid2">
          <div className="panel"><EpisodeForm ep={ep} priorities={priorities} /></div>
          <div className="side">
            <div className="panel">
              <h2 style={{ marginBottom: 12 }}>Record</h2>
              {ep.audioUrl && (
                <div style={{ marginBottom: 16 }}>
                  <p className="small muted">Current recording</p>
                  <audio controls preload="none" src={ep.audioUrl} style={{ width: "100%" }} />
                </div>
              )}
              <Recorder episodeId={ep.id} title={ep.title} storageReady={!!process.env.BLOB_READ_WRITE_TOKEN} />
            </div>
            {ep.ask && (
              <div className="panel">
                <h2>The ask</h2>
                <p style={{ marginTop: 8 }}>{ep.ask}</p>
                {ep.priority && <p className="muted small" style={{ marginTop: 6 }}>Supports {ep.priority.name}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
