import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { loadFeed, type FeedItem } from "@/lib/feed";
import { excerpt, initials, moneyFull, POST_KIND_LABEL, ROLE_LABEL } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";
import { postUpdate, deleteUpdate } from "../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { LocalTime } from "@/components/LocalTime";
import { db } from "@/lib/db";
import { dayKey, GROUP_BY_SLUG } from "@/lib/community";
import { ensurePrompts, refreshWireIfStale } from "@/lib/wire";
import { StoryItem } from "../community/ui";

export const metadata = { title: "Feed" };

function Avatar({ name, tone = "ink" }: { name: string; tone?: "ink" | "acc" | "soft" }) {
  return <span className={"avatar " + tone} aria-hidden="true">{initials(name)}</span>;
}

function Item({ it, me, staff }: { it: FeedItem; me: string; staff: boolean }) {
  switch (it.type) {
    case "update":
      return (
        <article className="fitem">
          <Avatar name={it.author} />
          <div className="fbody">
            <p className="fmeta"><b>{it.author}</b> posted an update · <LocalTime iso={it.at.toISOString()} /></p>
            <p className="ftext">{it.body}</p>
            {(it.authorId === me || staff) && (
              <form action={deleteUpdate}>
                <input type="hidden" name="id" value={it.id} />
                <button type="submit" className="linkbtn small muted">Delete</button>
              </form>
            )}
          </div>
        </article>
      );
    case "post":
      return (
        <article className="fitem">
          <Avatar name={it.author || "News"} tone="soft" />
          <div className="fbody">
            <p className="fmeta"><span className="tag">{POST_KIND_LABEL[it.kind as keyof typeof POST_KIND_LABEL]}</span> {it.author && <b>{it.author}</b>} published · <LocalTime iso={it.at.toISOString()} /></p>
            <h3 className="ftitle"><Link href={`/news/${it.id}`}>{it.title}</Link></h3>
            <p className="muted">{excerpt(it.body, 220)}</p>
          </div>
        </article>
      );
    case "episode":
      return (
        <article className="fitem">
          <span className="avatar acc" aria-hidden="true">{it.number}</span>
          <div className="fbody">
            <p className="fmeta"><span className="tag hot">Podcast</span> Episode {it.number} released · <LocalTime iso={it.at.toISOString()} withTime={false} /></p>
            <h3 className="ftitle"><Link href={`/podcast/${it.id}`}>{it.title}</Link></h3>
            {it.guest && <p className="muted">With {it.guest}</p>}
            {it.audioUrl && <audio controls preload="none" src={it.audioUrl} style={{ width: "100%", marginTop: 8 }} />}
          </div>
        </article>
      );
    case "event":
      return (
        <article className="fitem">
          <span className="avatar ink" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 1.5l9 5.5-9 5.5z" fill="currentColor" /></svg></span>
          <div className="fbody">
            <p className="fmeta"><span className={"tag" + (it.status === "LIVE" ? " hot" : "")}>{it.status === "LIVE" ? "Live now" : "Live event"}</span> {it.access === "TEAM" ? "Team only" : "Public"}</p>
            <h3 className="ftitle"><Link href="/live">{it.title}</Link></h3>
            <p className="muted"><LocalTime iso={it.startsAt.toISOString()} /></p>
          </div>
        </article>
      );
    case "gift":
      return (
        <article className="fitem">
          <span className="avatar acc" aria-hidden="true">$</span>
          <div className="fbody">
            <p className="fmeta">New {it.kind === "PLEDGE" ? "pledge" : "gift"} · <LocalTime iso={it.at.toISOString()} /></p>
            <p className="ftext"><b className="figure">{moneyFull(it.amount)}</b> from <b>{it.donor}</b>{it.count > 1 ? ` (${it.count.toLocaleString("en-US")} gifts)` : ""} for {it.priority}</p>
          </div>
        </article>
      );
    case "member":
      return (
        <article className="fitem quiet">
          <Avatar name={it.name} tone="soft" />
          <div className="fbody">
            <p className="fmeta"><b>{it.name}</b> joined as {ROLE_LABEL[it.role].toLowerCase()} · <LocalTime iso={it.at.toISOString()} withTime={false} /></p>
          </div>
        </article>
      );
  }
}

export default async function Feed() {
  const s = await requireSession();
  await ensurePrompts();
  await refreshWireIfStale();
  const [items, today, stories] = await Promise.all([
    loadFeed(s.org.id, s.role),
    db.thread.findUnique({ where: { promptDate: dayKey(new Date()) }, select: { id: true, title: true, group: true, replyCount: true } }),
    db.story.findMany({ orderBy: { publishedAt: "desc" }, take: 3 }),
  ]);
  const staff = canEditCampaignData(s.role);
  return (
    <main className="band">
      <div className="wrap feedwrap">
        <div className="vh">
          <div>
            <h1>Feed</h1>
            <p className="muted">Everything happening in the campaign: news, episodes, live events{staff ? ", new gifts" : ""} and updates from the team.</p>
          </div>
        </div>
        {today && (
          <Link href={`/community/t/${today.id}`} className="dailyq">
            <span className="dq-label">Today&rsquo;s community question · {GROUP_BY_SLUG[today.group]?.name}</span>
            <span className="dq-title">{today.title}</span>
            <span className="dq-foot">{today.replyCount ? `${today.replyCount} ${today.replyCount === 1 ? "answer" : "answers"} from fundraisers so far` : "Be the first to answer"} →</span>
          </Link>
        )}
        {stories.length > 0 && (
          <section className="panel sectorstrip" aria-labelledby="sector">
            <h2 id="sector" className="sech">Around the sector</h2>
            {stories.map((st) => <StoryItem key={st.id} s={st} />)}
            <p className="small"><Link href="/community/news">More sector news →</Link></p>
          </section>
        )}
        <div className="panel composer">
          <Avatar name={s.user.name} />
          <ActionForm action={postUpdate} submitLabel="Post update" className="form one">
            <label className="field wide" htmlFor="f_body">
              <span className="sr">Share an update</span>
              <textarea id="f_body" name="body" rows={3} placeholder={`Share an update with the team, ${s.user.name.split(" ")[0]}`} />
            </label>
          </ActionForm>
        </div>
        <div className="feed">
          {items.length ? items.map((it) => <Item key={it.type + it.id} it={it} me={s.user.id} staff={staff} />) : <p className="empty">Nothing here yet. Post the first update.</p>}
        </div>
      </div>
    </main>
  );
}
