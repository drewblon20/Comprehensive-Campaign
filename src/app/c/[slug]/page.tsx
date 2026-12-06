import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pct } from "@/lib/campaign";
import { daysBetween, formatDate, todayUTC } from "@/lib/dates";
import { excerpt, money, POST_KIND_LABEL } from "@/lib/format";
import { Logo, LogoMark } from "@/components/Logo";
import { Stage } from "@/app/(app)/live/Stage";
import { countView, loadPublic } from "./data";
import { safeHttps } from "@/lib/video";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await loadPublic((await params).slug);
  if (!d) return { title: "Campaign not found" };
  return {
    title: `${d.campaign.name} · ${d.org.name}`,
    description: d.org.tagline || `${d.org.name}: ${money(d.committed)} raised toward ${money(d.campaign.goal)}.`,
    alternates: { types: { "application/rss+xml": `/c/${d.org.slug}/podcast.xml` } },
  };
}

export default async function PublicCampaign({ params }: { params: Promise<{ slug: string }> }) {
  const d = await loadPublic((await params).slug);
  if (!d) notFound();
  await countView(d.org.id);
  const show = (k: string) => !d.org.hidden.includes(k);
  const give = safeHttps(d.org.giveUrl);
  const p = pct(d.committed, d.campaign.goal);
  const daysLeft = Math.max(0, daysBetween(todayUTC(), d.campaign.endDate));
  const now = Date.now();
  const featured = d.events.find((e) => e.status === "LIVE") ?? d.events.find((e) => e.status === "SCHEDULED" && e.startsAt.getTime() > now - 3 * 3600_000);
  const upcoming = d.events.filter((e) => e.status === "SCHEDULED" && e.startsAt.getTime() > now && e !== featured);
  return (
    <>
      <header className="top pubhero">
        <div className="wrap">
          <div className="hrow" style={{ alignItems: "center" }}>
            <span className="pubbrand"><LogoMark light size={26} /> {d.org.name}</span>
            <nav className="publinks" aria-label="Sections">
              {show("news") && d.posts.length > 0 && <a href="#news">News</a>}
              {show("podcast") && d.episodes.length > 0 && <a href="#podcast">Podcast</a>}
              {show("live") && d.events.length > 0 && <a href="#live">Live</a>}
              {give && <a href={give} className="btn sm hot" rel="noopener">Give</a>}
            </nav>
          </div>
          <h1 className="pubtitle">{d.campaign.name}</h1>
          {d.org.tagline && <p className="publede">{d.org.tagline}</p>}
          {give && <p style={{ marginTop: 18 }}><a href={give} className="btn hot" rel="noopener">Make a gift</a></p>}
          {show("progress") && <><div className="hero">
            <div className="big"><strong>{money(d.committed)}</strong><span>raised toward <b>{money(d.campaign.goal)}</b></span></div>
            <div className="facts">
              <div><b>{Math.round(p)}%</b><span>of the goal</span></div>
              <div><b>{d.gifts.toLocaleString("en-US")}</b><span>gifts</span></div>
              <div><b>{daysLeft.toLocaleString("en-US")}</b><span>days to go</span></div>
            </div>
          </div>
          <div className="meter" role="img" aria-label={`${Math.round(p)}% of the goal raised`}><div className="fill" style={{ width: `${p}%` }} /></div></>}
        </div>
      </header>
      <main>
        {d.org.caseStatement && (
          <section className="band">
            <div className="wrap narrow">
              <h2 className="sechead">Why this campaign</h2>
              <div className="casetext">{d.org.caseStatement.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</div>
            </div>
          </section>
        )}
        {show("priorities") && d.priorities.length > 0 && <section className="band">
          <div className="wrap">
            <h2 className="sechead">What your gift builds</h2>
            <div className="prios">
              {d.priorities.map((x) => (
                <div key={x.id} className="prio">
                  <h3>{x.name}</h3>
                  <p className="prioamt">{money(x.raised)} <span className="muted">of {money(x.goal)}</span></p>
                  <div className="row" style={{ margin: 0 }}><div className="bar thick"><span className="a" style={{ width: `${pct(x.raised, x.goal)}%` }} /></div></div>
                </div>
              ))}
            </div>
          </div>
        </section>}
        {show("live") && (featured || upcoming.length > 0) && (
          <section className="band tint" id="live">
            <div className="wrap">
              <h2 className="sechead">Live</h2>
              {featured && <Stage ev={featured} publicView />}
              {upcoming.length > 0 && (
                <ul className="upcoming">
                  {upcoming.map((e) => <li key={e.id}><b>{e.title}</b><span className="muted">{formatDate(e.startsAt)}</span></li>)}
                </ul>
              )}
            </div>
          </section>
        )}
        {show("news") && d.posts.length > 0 && (
          <section className="band" id="news">
            <div className="wrap">
              <h2 className="sechead">News and stories</h2>
              <div className="cards">
                {d.posts.map((post) => (
                  <Link key={post.id} href={`/c/${d.org.slug}/news/${post.id}`} className="card">
                    <div className="cardtop"><span className="tag">{POST_KIND_LABEL[post.kind]}</span></div>
                    <h3>{post.title}</h3>
                    <p className="muted">{excerpt(post.body, 180)}</p>
                    <p className="small muted cardfoot">{post.publishedAt ? formatDate(post.publishedAt) : ""}</p>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
        {show("podcast") && d.episodes.length > 0 && (
          <section className="band tint" id="podcast">
            <div className="wrap">
              <div className="ph"><h2 className="sechead" style={{ margin: 0 }}>The podcast</h2><a href={`/c/${d.org.slug}/podcast.xml`}>Podcast feed (RSS)</a></div>
              <div className="eplist">
                {d.episodes.map((e) => (
                  <div key={e.id} className="ep static">
                    <span className="epno">{e.number}</span>
                    <span className="epmain">
                      <b>{e.title}</b>
                      <span className="muted small">{[e.guest && `With ${e.guest}`, e.releaseDate && formatDate(e.releaseDate)].filter(Boolean).join(" · ")}</span>
                      {e.summary && <span className="small">{excerpt(e.summary, 200)}</span>}
                      <audio controls preload="none" src={e.audioUrl} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
        {give && (
          <section className="band ctaband">
            <div className="wrap hrow" style={{ alignItems: "center" }}>
              <h2 style={{ fontSize: "clamp(24px,3vw,34px)", maxWidth: "22ch" }}>Be part of {d.campaign.name}.</h2>
              <a href={give} className="btn hot" rel="noopener">Make a gift</a>
            </div>
          </section>
        )}
      </main>
      <footer className="foot pubfoot">
        <div className="wrap hrow">
          <span>{d.org.name} · {d.campaign.name}</span>
          <Link href="/" className="poweredby"><Logo size={18} /></Link>
        </div>
      </footer>
    </>
  );
}
