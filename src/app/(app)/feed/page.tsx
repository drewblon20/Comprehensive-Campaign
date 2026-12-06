import { isFundraisingStory } from "@/lib/news-filter";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { loadFeed, type FeedItem } from "@/lib/feed";
import { excerpt, initials, moneyFull, POST_KIND_LABEL, ROLE_LABEL, firstName } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";
import { postUpdate, deleteUpdate } from "../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { LocalTime } from "@/components/LocalTime";
import { db } from "@/lib/db";
import { dayKey, GROUP_BY_SLUG } from "@/lib/community";
import { ensurePrompts, refreshWireIfStale } from "@/lib/wire";
import { DeskCard } from "../community/ui";
import { GROUPS, TOPIC_LABEL } from "@/lib/community";
import { DESK, type DeskItem } from "@/lib/desk";
import { Field } from "@/components/Field";
import { shareWithEveryone } from "../../feed-actions";
import { ShareCard, StoryCard, type ShareRow, type StoryRow } from "./cards";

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

const TABS = [
  ["all", "Everything"],
  ["org", "Your organization"],
  ["news", "Sector news"],
  ["shared", "Shared by nonprofits"],
] as const;
type Tab = (typeof TABS)[number][0];

type Entry =
  | { k: "org"; at: Date; it: FeedItem }
  | { k: "story"; at: Date; s: StoryRow }
  | { k: "share"; at: Date; s: ShareRow }
  | { k: "desk"; at: Date; d: DeskItem };

/** After every six outside links, one tip or post of ours. */
function withDesk(entries: Entry[]): Entry[] {
  const day = Math.floor(Date.now() / 86_400_000);
  const out: Entry[] = [];
  let n = 0, k = 0;
  for (const e of entries) {
    out.push(e);
    if (e.k === "story" && ++n % 6 === 0) out.push({ k: "desk", at: e.at, d: DESK[(day * 3 + k++) % DESK.length] });
  }
  return out;
}

export default async function Feed({ searchParams }: { searchParams: Promise<{ tab?: string; topic?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const tab: Tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "all") as Tab;
  const topic = sp.topic && (sp.topic === "general" || sp.topic === "policy" || GROUP_BY_SLUG[sp.topic]) ? sp.topic : undefined;
  await ensurePrompts();
  await refreshWireIfStale();
  const shareInclude = { author: { select: { name: true } }, org: { select: { name: true } } } as const;
  const [items, today, stories, shares] = await Promise.all([
    tab === "all" || tab === "org" ? loadFeed(s.org.id, s.role) : Promise.resolve([]),
    db.thread.findUnique({ where: { promptDate: dayKey(new Date()) }, select: { id: true, title: true, group: true, replyCount: true } }),
    tab === "all" || tab === "news" ? db.story.findMany({ where: topic ? { topic } : {}, orderBy: { publishedAt: "desc" }, take: tab === "news" ? 90 : 24 }) : Promise.resolve([]),
    tab === "all" || tab === "shared" ? db.share.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: shareInclude }) : Promise.resolve([]),
  ]);
  const staff = canEditCampaignData(s.role);
  const entries = withDesk(
    [
      ...items.map((it): Entry => ({ k: "org", at: it.at, it })),
      ...stories.filter((st) => st.commentCount > 0 || isFundraisingStory(st)).map((st): Entry => ({ k: "story", at: st.publishedAt, s: st })),
      ...shares.map((sh): Entry => ({ k: "share", at: sh.createdAt, s: sh })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime()),
  );
  const intro: Record<Tab, string> = {
    all: "Your campaign, stories from across the nonprofit world, and what other organizations are sharing, in one place.",
    org: `Everything happening at ${s.org.name}: news, episodes, live events${staff ? ", new gifts" : ""} and team updates.`,
    news: "Stories about nonprofits from news sites across the web, refreshed through the day. After every six, a tip or post from us.",
    shared: "Links, stories and videos posted by people at every organization on The Comprehensive Campaign.",
  };
  return (
    <main className="band">
      <div className="wrap feedwrap">
        <div className="vh">
          <div>
            <h1>Feed</h1>
            <p className="muted">{intro[tab]}</p>
          </div>
        </div>
        <nav className="chips" aria-label="Feed sections">
          {TABS.map(([k, label]) => <Link key={k} href={k === "all" ? "/feed" : `/feed?tab=${k}`} aria-current={tab === k ? "page" : undefined}>{label}</Link>)}
        </nav>
        {tab === "news" && (
          <nav className="chips" aria-label="Filter by topic">
            <Link href="/feed?tab=news" aria-current={!topic ? "page" : undefined}>All topics</Link>
            {["general", "policy", ...GROUPS.map((g) => g.slug)].map((t) => <Link key={t} href={`/feed?tab=news&topic=${t}`} aria-current={topic === t ? "page" : undefined}>{TOPIC_LABEL[t]}</Link>)}
          </nav>
        )}
        {tab === "all" && today && (
          <Link href={`/community/t/${today.id}`} className="dailyq">
            <span className="dq-label">Today&rsquo;s community question · {GROUP_BY_SLUG[today.group]?.name}</span>
            <span className="dq-title">{today.title}</span>
            <span className="dq-foot">{today.replyCount ? `${today.replyCount} ${today.replyCount === 1 ? "answer" : "answers"} from fundraisers so far` : "Be the first to answer"} →</span>
          </Link>
        )}
        {(tab === "all" || tab === "org") && (
          <div className="panel composer">
            <Avatar name={s.user.name} />
            <ActionForm action={postUpdate} submitLabel="Post update" className="form one">
              <label className="field wide" htmlFor="f_body">
                <span className="sr">Share an update with your team</span>
                <textarea id="f_body" name="body" rows={3} placeholder={`Share an update with your team, ${firstName(s.user.name)}`} />
              </label>
            </ActionForm>
          </div>
        )}
        {(tab === "all" || tab === "shared") && (
          <details className="panel sharebox" open={tab === "shared"}>
            <summary>Share a link, story or video with every nonprofit</summary>
            <ActionForm action={shareWithEveryone} submitLabel="Share with everyone">
              <Field name="kind" label="What are you sharing?" type="select" defaultValue="LINK" options={[["LINK", "A link to an article or resource"], ["STORY", "A story or lesson in your own words"], ["VIDEO", "A YouTube or Vimeo video"]]} />
              <Field name="url" label="Link (https://)" />
              <Field name="title" label="Title" wide hint="For links, leave empty to use the page's own title." />
              <Field name="body" label="Why it's worth reading" type="textarea" wide />
            </ActionForm>
          </details>
        )}
        <div className="feed">
          {entries.length ? (
            entries.map((e, i) =>
              e.k === "org" ? <Item key={"o" + e.it.type + e.it.id} it={e.it} me={s.user.id} staff={staff} />
              : e.k === "story" ? <StoryCard key={"s" + e.s.id} s={e.s} />
              : e.k === "share" ? <ShareCard key={"h" + e.s.id} s={e.s} />
              : <DeskCard key={"d" + i} item={e.d} />,
            )
          ) : (
            <p className="empty">{tab === "shared" ? "Nothing shared yet. Be the first." : tab === "news" ? "Gathering the latest stories. Check back in a minute." : "Nothing here yet. Post the first update."}</p>
          )}
        </div>
      </div>
    </main>
  );
}
