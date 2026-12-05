import Link from "next/link";
import type { DeskItem } from "@/lib/desk";
import { GROUP_BY_SLUG, TOPIC_LABEL } from "@/lib/community";
import { excerpt, initials } from "@/lib/format";
import { LogoMark } from "@/components/Logo";
import { LocalTime } from "@/components/LocalTime";

export function CommunityTabs({ on }: { on: "discuss" | "news" }) {
  return (
    <nav className="chips" aria-label="Community sections">
      <Link href="/community" aria-current={on === "discuss" ? "page" : undefined}>Discussions</Link>
      <Link href="/feed?tab=news" aria-current={on === "news" ? "page" : undefined}>Sector news</Link>
    </nav>
  );
}

export function Who({ name }: { name: string | null }) {
  return name ? (
    <span className="avatar soft" aria-hidden="true">{initials(name)}</span>
  ) : (
    <span className="avatar ink" aria-hidden="true"><LogoMark size={24} light /></span>
  );
}

export type ThreadRow = {
  id: string;
  group: string;
  title: string;
  body: string;
  promptDate: string | null;
  replyCount: number;
  lastActivityAt: Date;
  createdAt: Date;
  author: { name: string } | null;
  org: { name: string } | null;
  cohort?: { name: string; slug: string } | null;
};

export function ThreadList({ threads, showGroup = true }: { threads: ThreadRow[]; showGroup?: boolean }) {
  if (!threads.length) return <p className="empty">No discussions yet. Start the first one.</p>;
  return (
    <div className="feed">
      {threads.map((t) => (
        <article key={t.id} className="fitem">
          <Who name={t.author?.name ?? null} />
          <div className="fbody">
            <p className="fmeta">
              {t.promptDate && <span className="tag hot">Daily question</span>}
              {showGroup && (t.cohort ? <Link className="tag dark" href={`/community/g/${t.cohort.slug}`}>{t.cohort.name}</Link> : <Link className="tag" href={`/community/${t.group}`}>{GROUP_BY_SLUG[t.group]?.name ?? t.group}</Link>)}
              <span><b>{t.author?.name ?? "The Comprehensive Campaign"}</b>{t.org ? ` · ${t.org.name}` : ""}</span>
              <span>· <LocalTime iso={t.createdAt.toISOString()} withTime={false} /></span>
            </p>
            <h3 className="ftitle"><Link href={`/community/t/${t.id}`}>{t.title}</Link></h3>
            {t.body && <p className="muted">{excerpt(t.body, 180)}</p>}
            <p className="small muted replies">
              <Link href={`/community/t/${t.id}`}>{t.replyCount ? `${t.replyCount} ${t.replyCount === 1 ? "reply" : "replies"}` : "Be the first to reply"}</Link>
            </p>
          </div>
        </article>
      ))}
    </div>
  );
}

export const threadSelect = {
  id: true, group: true, title: true, body: true, promptDate: true, replyCount: true, lastActivityAt: true, createdAt: true,
  author: { select: { name: true } }, org: { select: { name: true } }, cohort: { select: { name: true, slug: true } },
} as const;

export type StoryRow = { id: string; url: string; title: string; source: string; summary: string; topic: string; publishedAt: Date };

export function StoryItem({ s }: { s: StoryRow }) {
  let host = "";
  try {
    host = new URL(s.url).hostname.replace(/^www\./, "");
  } catch {}
  return (
    <article className="wire">
      <p className="fmeta"><span className="tag">{TOPIC_LABEL[s.topic] ?? "Nonprofit news"}</span><span><b>{s.source}</b> · <LocalTime iso={s.publishedAt.toISOString()} withTime={false} /></span></p>
      <h3 className="ftitle">
        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}<span className="ext" aria-hidden="true"> ↗</span><span className="sr"> (opens {host || "the source"} in a new tab)</span></a>
      </h3>
      {s.summary && <p className="muted">{s.summary}</p>}
    </article>
  );
}

export function DeskCard({ item }: { item: DeskItem }) {
  return (
    <article className={"desk" + (item.kind === "Tip" ? " tip" : "")}>
      <p className="fmeta"><LogoMark size={18} /> <b>The Comprehensive Campaign</b> <span className="tag hot">{item.kind === "Tip" ? "Helpful tip" : "Our take"}</span></p>
      <h3 className="ftitle">{item.kind === "Article" ? <Link href={`/community/desk/${item.slug}`}>{item.title}</Link> : item.title}</h3>
      <p>{item.kind === "Article" ? excerpt(item.body, 220) : item.body}</p>
      {item.kind === "Article" && <p className="small"><Link href={`/community/desk/${item.slug}`}>Read the full post</Link></p>}
    </article>
  );
}
