import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { currentQuestionDay, dayKey, GROUPS, GROUP_BY_SLUG } from "@/lib/community";
import { ensurePrompts } from "@/lib/wire";
import { StartDiscussion } from "./StartDiscussion";
import { myCohortIds, visibleThreads } from "@/lib/cohorts";
import { ThreadList, threadSelect } from "./ui";

export const metadata = { title: "Community" };

export default async function Community() {
  const s = await requireFeature("COMMUNITY");
  await ensurePrompts();
  const [today, recent, counts] = await Promise.all([
    db.thread.findUnique({ where: { promptDate: currentQuestionDay(new Date()) }, select: threadSelect }),
    db.thread.findMany({ where: await visibleThreads(s), orderBy: { lastActivityAt: "desc" }, take: 15, select: threadSelect }),
    db.thread.groupBy({ by: ["group"], where: { cohortId: null }, _count: { _all: true }, _max: { lastActivityAt: true } }),
  ]);
  const cohorts = await db.cohort.findMany({ where: s.user.superAdmin ? {} : { id: { in: await myCohortIds(s) } }, orderBy: { name: "asc" }, include: { _count: { select: { threads: true, orgs: true } } } });
  const byGroup = Object.fromEntries(counts.map((c) => [c.group, c._count._all]));
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Community discussions</h1>
            <p className="muted">Talk shop with fundraisers from every organization on The Comprehensive Campaign. Ask a question, share what worked or answer the question of the day. Your name and organization are shown with what you post.</p>
          </div>
        </div>
        {today && (
          <Link href={`/community/t/${today.id}`} className="dailyq">
            <span className="dq-label">Today&rsquo;s question · {GROUP_BY_SLUG[today.group]?.name}</span>
            <span className="dq-title">{today.title}</span>
            <span className="dq-foot">{today.replyCount ? `${today.replyCount} ${today.replyCount === 1 ? "answer" : "answers"} so far. Add yours` : "Be the first to answer"} →</span>
          </Link>
        )}
        <div className="grid2">
          <section aria-labelledby="recent">
            <StartDiscussion />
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
          </aside>
        </div>
      </div>
    </main>
  );
}
