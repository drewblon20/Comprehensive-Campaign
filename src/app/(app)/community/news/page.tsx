import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { GROUPS, TOPIC_LABEL } from "@/lib/community";
import { mixWithDesk } from "@/lib/desk";
import { refreshWireIfStale } from "@/lib/wire";
import { CommunityTabs, DeskCard, StoryItem } from "../ui";

export const metadata = { title: "Sector news · Community" };

const TOPICS = ["general", ...GROUPS.map((g) => g.slug)];

export default async function SectorNews({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  await requireSession();
  await refreshWireIfStale();
  const { topic } = await searchParams;
  const active = TOPICS.find((t) => t === topic);
  const stories = await db.story.findMany({ where: active ? { topic: active } : {}, orderBy: { publishedAt: "desc" }, take: 90 });
  const day = Math.floor(Date.now() / 86_400_000);
  const items = mixWithDesk(stories, day);
  return (
    <main className="band">
      <div className="wrap feedwrap">
        <div className="vh">
          <div>
            <h1>Sector news</h1>
            <p className="muted">Stories about nonprofits from news sites across the web, refreshed through the day. Headlines open on the publisher&rsquo;s site. After every six, a tip or post from us.</p>
          </div>
        </div>
        <CommunityTabs on="news" />
        <nav className="chips" aria-label="Filter by topic">
          <Link href="/community/news" aria-current={!active ? "page" : undefined}>All</Link>
          {TOPICS.map((t) => <Link key={t} href={`/community/news?topic=${t}`} aria-current={active === t ? "page" : undefined}>{TOPIC_LABEL[t]}</Link>)}
        </nav>
        {items.length ? (
          <div className="feed wirelist">
            {items.map((it, i) => (it.kind === "story" ? <StoryItem key={it.story.id} s={it.story} /> : <DeskCard key={"d" + i} item={it.item} />))}
          </div>
        ) : (
          <p className="empty panel">{active ? "No stories on this topic in the last few weeks." : "Gathering the latest stories. Check back in a minute."}</p>
        )}
      </div>
    </main>
  );
}
