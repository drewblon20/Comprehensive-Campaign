import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { dayKey, GROUPS, GROUP_BY_SLUG } from "@/lib/community";
import { ensurePrompts, refreshWireIfStale } from "@/lib/wire";
import { CommunityTabs, StoryItem, ThreadList, threadSelect } from "./ui";

export const metadata = { title: "Community" };

export default async function Community() {
  await requireSession();
  await ensurePrompts();
  await refreshWireIfStale();
  const [today, recent, counts, stories] = await Promise.all([
    db.thread.findUnique({ where: { promptDate: dayKey(new Date()) }, select: threadSelect }),
    db.thread.findMany({ orderBy: { lastActivityAt: "desc" }, take: 15, select: threadSelect }),
    db.thread.groupBy({ by: ["group"], _count: { _all: true }, _max: { lastActivityAt: true } }),
    db.story.findMany({ orderBy: { publishedAt: "desc" }, take: 5 }),
  ]);
  const byGroup = Object.fromEntries(counts.map((c) => [c.group, c._count._all]));
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Community</h1>
            <p className="muted">Talk shop with fundraisers from every organization on The Comprehensive Campaign. A new question is posted every morning. Your name and organization are shown with what you post.</p>
          </div>
        </div>
        <CommunityTabs on="discuss" />
        {today && (
          <Link href={`/community/t/${today.id}`} className="dailyq">
            <span className="dq-label">Today&rsquo;s question · {GROUP_BY_SLUG[today.group]?.name}</span>
            <span className="dq-title">{today.title}</span>
            <span className="dq-foot">{today.replyCount ? `${today.replyCount} ${today.replyCount === 1 ? "answer" : "answers"} so far. Add yours` : "Be the first to answer"} →</span>
          </Link>
        )}
        <div className="grid2">
          <section aria-labelledby="recent">
            <h2 id="recent" className="sech">Latest discussions</h2>
            <ThreadList threads={recent} />
          </section>
          <aside className="side">
            <section className="panel" aria-labelledby="groups">
              <h2 id="groups" className="sech">Groups</h2>
              <ul className="grouplist">
                {GROUPS.map((g) => (
                  <li key={g.slug}>
                    <Link href={`/community/${g.slug}`}><b>{g.name}</b><span className="muted small">{g.blurb}</span></Link>
                    <span className="count" aria-label={`${byGroup[g.slug] ?? 0} discussions`}>{byGroup[g.slug] ?? 0}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel" aria-labelledby="sector">
              <h2 id="sector" className="sech">Sector news</h2>
              {stories.length ? stories.map((s) => <StoryItem key={s.id} s={s} />) : <p className="muted">Headlines from across the nonprofit world will appear here shortly.</p>}
              <p className="small"><Link href="/community/news">All sector news →</Link></p>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
