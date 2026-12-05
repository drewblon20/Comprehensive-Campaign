import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureOrgSlug } from "@/lib/slug";
import { sum } from "@/lib/campaign";
import { formatDate } from "@/lib/dates";
import { EPISODE_STATUS_LABEL, money } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";

export const metadata = { title: "Podcast" };

export default async function Podcast() {
  const s = await requireSession();
  const staff = canEditCampaignData(s.role);
  const [episodes, podGifts, slug] = await Promise.all([
    db.episode.findMany({ where: { orgId: s.org.id, ...(staff ? {} : { status: "PUBLISHED" }) }, orderBy: { number: "desc" }, include: { priority: true } }),
    staff ? db.gift.findMany({ where: { campaign: { orgId: s.org.id }, source: "Podcast" }, select: { amount: true } }) : Promise.resolve([]),
    ensureOrgSlug(s.org.id),
  ]);
  const published = episodes.filter((e) => e.status === "PUBLISHED").length;
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>The campaign podcast</h1>
            <p className="muted">Plan episodes, record them right here, and publish to your public page and podcast apps. Every episode ends with one clear ask.</p>
          </div>
          {staff && <Link href="/podcast/new" className="btn">New episode</Link>}
        </div>
        {staff && (
          <div className="kpis">
            <div><b>{published}</b><span>episodes published</span></div>
            <div><b>{episodes.length - published}</b><span>planned or recorded</span></div>
            <div><b>{money(sum(podGifts.map((g) => Number(g.amount))))}</b><span>given by listeners</span></div>
            <div><b>{podGifts.length}</b><span>listener gifts</span></div>
          </div>
        )}
        <div className="eplist">
          {episodes.map((e) => (
            <Link key={e.id} href={`/podcast/${e.id}`} className="ep">
              <span className="epno">{e.number}</span>
              <span className="epmain">
                <b>{e.title}</b>
                <span className="muted small">{[e.guest && `With ${e.guest}`, e.releaseDate && formatDate(e.releaseDate), e.priority?.name].filter(Boolean).join(" · ")}</span>
              </span>
              <span className={"tag" + (e.status === "PUBLISHED" ? " dark" : e.status === "RECORDED" ? " hot" : "")}>{EPISODE_STATUS_LABEL[e.status]}</span>
            </Link>
          ))}
          {!episodes.length && <p className="empty panel">{staff ? "No episodes yet. Plan your first one." : "No episodes published yet."}</p>}
        </div>
        {staff && (
          <div className="panel" style={{ marginTop: 20 }}>
            <h2>Get it into podcast apps</h2>
            <p className="muted" style={{ marginTop: 6 }}>Submit this feed address once to Apple Podcasts and Spotify. New published episodes then appear there automatically.</p>
            <p style={{ marginTop: 10 }}><code>{base}/c/{slug}/podcast.xml</code></p>
          </div>
        )}
      </div>
    </main>
  );
}
