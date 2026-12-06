import { isFundraisingStory } from "@/lib/news-filter";
import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { dayKey, GROUPS, GROUP_BY_SLUG } from "@/lib/community";
import { ensurePrompts, refreshWireIfStale } from "@/lib/wire";
import { myCohortIds, visibleThreads } from "@/lib/cohorts";
import { CommunityTabs, StoryItem, ThreadList, threadSelect } from "./ui";

export const metadata = { title: "Community" };

export default async function Community() {
  const s = await requireFeature("COMMUNITY");
  await ensurePrompts();
  await refreshWireIfStale();
  const [today, recent, counts, stories] = await Promise.all([
    db.thread.findUnique({ where: { promptDate: dayKey(new Date()) }, select: threadSelect }),
    db.thread.findMany({ where: await visibleThreads(s), orderBy: { lastActivityAt: "desc" }, take: 15, select: threadSelect }),
    db.thread.groupBy({ by: ["group"], where: { cohortId: null }, _count: { _all: true }, _max: { lastActivityAt: true } }),
    db.story.findMany({ orderBy: { publishedAt: "desc" }, take: 400 }).then((r) => r.filter((st) => st.commentCount > 0 || isFundraisingStory(st)).slice(0, 5)),
  ]);
  const cohorts = await db.cohort.findMany({ where: s.user.superAdmin ? {} : { id: { in: await myCohortIds(s) } }, orderBy: { name: "asc" }, include: { _count: { select: { threads: true, orgs: true } } } });
  const byGroup = Object.fromEntries(counts.map((c) => [c.group, c._count._all]));
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Community discussions</h1>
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
            {cohorts.length > 0 && (
              <section className="panel" aria-labelledby="mine">
                <h2 id="mine" className="sech">Your private groups</h2>
                <ul className="grouplist">
                  {cohorts.map((c) => (
                    <li key={c.id}>
                      <Link href={`/community/g/${c.slug}`}><b>{c.name}</b><span className="muted small">{c._count.orgs} organizations · members only</span></Link>
                      <span className="count" aria-label={`${c._count.threads} discussions`}>{c._count.threads}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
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
              <p className="small"><Link href="/feed?tab=news">All sector news →</Link></p>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
