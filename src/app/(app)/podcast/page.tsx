import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureOrgSlug } from "@/lib/slug";
import { sum } from "@/lib/campaign";
import { formatDate } from "@/lib/dates";
import { EPISODE_STATUS_LABEL, money } from "@/lib/format";
import { canEditCampaignData, canManageTeam } from "@/lib/permissions";
import { requestPodcast } from "../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { LogoMark } from "@/components/Logo";

export const metadata = { title: "Podcast" };

export default async function Podcast() {
  const s = await requireSession();
  const own = s.org.features.includes("PODCAST");
  const staff = canEditCampaignData(s.role);
  const platform = s.org.isPlatform ? null : await db.organization.findFirst({ where: { isPlatform: true }, select: { id: true, slug: true } });
  const [cc, episodes, podGifts, slug, req] = await Promise.all([
    platform ? db.episode.findMany({ where: { orgId: platform.id, status: "PUBLISHED" }, orderBy: { number: "desc" }, take: 20 }) : Promise.resolve([]),
    own ? db.episode.findMany({ where: { orgId: s.org.id, ...(staff ? {} : { status: "PUBLISHED" }) }, orderBy: { number: "desc" }, include: { priority: true } }) : Promise.resolve([]),
    own && staff ? db.gift.findMany({ where: { campaign: { orgId: s.org.id }, source: "Podcast" }, select: { amount: true } }) : Promise.resolve([]),
    ensureOrgSlug(s.org.id),
    db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { podcastRequestedAt: true } }),
  ]);
  const published = episodes.filter((e) => e.status === "PUBLISHED").length;
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const base0 = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const ccSection = platform && (
    <section aria-labelledby="ccpod" style={{ marginBottom: 32 }}>
      <div className="podhero">
        <LogoMark size={64} />
        <div>
          <p className="kicker">The CC podcast</p>
          <h1 id="ccpod">Inside the biggest gifts and campaigns</h1>
          <p className="muted">Conversations with the people behind major gifts and comprehensive campaigns.{platform.slug && <> Subscribe in any podcast app: <code>{base0}/c/{platform.slug}/podcast.xml</code></>}</p>
        </div>
      </div>
      {cc.length ? (
        <div className="feed">
          {cc.map((e) => (
            <article key={e.id} className="fitem">
              <span className="avatar acc" aria-hidden="true">{e.number}</span>
              <div className="fbody">
                <p className="fmeta"><span className="tag hot">Episode {e.number}</span>{e.guest && <span>With <b>{e.guest}</b></span>}{e.releaseDate && <span>· {formatDate(e.releaseDate)}</span>}</p>
                <h3 className="ftitle">{e.title}</h3>
                {e.summary && <p className="muted">{e.summary}</p>}
                {e.audioUrl && <audio controls preload="none" src={e.audioUrl} style={{ width: "100%", marginTop: 8 }} />}
              </div>
            </article>
          ))}
        </div>
      ) : <p className="empty panel">The first episode is coming soon.</p>}
    </section>
  );
  if (!own) {
    return (
      <main className="band">
        <div className="wrap">
          {ccSection}
          {canManageTeam(s.role) && (
            <section className="panel" aria-labelledby="ownpod">
              <h2 id="ownpod" className="sech">Want your own podcast?</h2>
              {req.podcastRequestedAt ? (
                <p className="muted">Your request is with The Comprehensive Campaign team. You&rsquo;ll get the podcast studio here once it&rsquo;s approved.</p>
              ) : (
                <ActionForm action={requestPodcast} submitLabel="Request a podcast studio" className="form one">
                  <p className="muted">Record episodes in the browser, publish them to your public page and to Apple Podcasts and Spotify. Tell us a little about the show you have in mind.</p>
                  <Field name="note" label="About your show" type="textarea" />
                </ActionForm>
              )}
            </section>
          )}
        </div>
      </main>
    );
  }
  return (
    <main className="band">
      <div className="wrap">
        {ccSection}
        <div className="vh">
          <div>
            <h1>{s.org.isPlatform ? "The CC podcast studio" : "Your podcast"}</h1>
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
