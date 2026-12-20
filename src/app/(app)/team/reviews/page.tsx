import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { agreement, canReviewSims } from "@/lib/review";
import { formatDate } from "@/lib/dates";

export const metadata = { title: "Expert checks" };

/** Practice meetings people asked an experienced colleague to score, and how closely the AI coach agrees with those scores. */
export default async function Reviews() {
  const s = await requireFeature("SIMULATOR");
  if (!canReviewSims(s)) redirect("/progress");
  const where = { reviewAsked: { not: null }, endedAt: { not: null }, ...(s.user.superAdmin ? {} : { orgId: s.org.id }) };
  const sims = await db.simSession.findMany({
    where, orderBy: { reviewAsked: "desc" }, take: 100,
    select: { id: true, score: true, reviewAsked: true, focus: true, user: { select: { name: true } }, org: { select: { name: true } }, userId: true, reviews: { select: { reviewerId: true, score: true } } },
  });
  const waiting = sims.filter((x) => x.userId !== s.user.id && !x.reviews.some((r) => r.reviewerId === s.user.id));
  const done = sims.filter((x) => x.reviews.length);
  const agree = agreement(done.flatMap((x) => x.reviews.map((r) => ({ ai: x.score, human: r.score }))));
  return (
    <main className="band">
      <div className="wrap">
        <h1>Expert checks</h1>
        <p className="muted">When someone shares a practice meeting, an experienced fundraiser scores it too. Their scores keep the AI coach honest: if the two drift apart, we retune the coach.</p>
        <div className="kpis">
          <div><span>Waiting for you</span><b>{waiting.length}</b><span>shared meetings</span></div>
          <div><span>Scored by people</span><b>{agree?.n ?? 0}</b><span>meetings</span></div>
          <div><span>Average gap</span><b>{agree ? agree.gap : "–"}</b><span>points between coach and people</span></div>
          <div><span>Within 10 points</span><b>{agree ? `${agree.within10}%` : "–"}</b><span>{agree ? (agree.bias > 3 ? "the coach scores higher" : agree.bias < -3 ? "the coach scores lower" : "no lean either way") : "of scored meetings"}</span></div>
        </div>
        <section className="panel">
          <h2 className="sech">Shared meetings</h2>
          {sims.length ? (
            <div className="tablewrap">
              <table>
                <thead><tr><th>Person</th><th>Shared</th><th>Practised</th><th className="num">Coach</th><th className="num">People</th><th></th></tr></thead>
                <tbody>
                  {sims.map((x) => {
                    const mine = x.reviews.find((r) => r.reviewerId === s.user.id);
                    const avg = x.reviews.length ? Math.round(x.reviews.reduce((n, r) => n + r.score, 0) / x.reviews.length) : null;
                    return (
                      <tr key={x.id}>
                        <td data-l="Person">{x.user.name}{s.user.superAdmin && <span className="small muted"> · {x.org.name}</span>}</td>
                        <td data-l="Shared">{x.reviewAsked ? formatDate(x.reviewAsked) : ""}</td>
                        <td data-l="Practised">{x.focus ?? <span className="muted">–</span>}</td>
                        <td data-l="Coach" className="num">{x.score ?? "–"}</td>
                        <td data-l="People" className="num">{avg ?? "–"}</td>
                        <td data-l="">{x.userId === s.user.id ? <span className="small muted">Yours</span> : <Link href={`/simulator/${x.id}`} className="btn sm ghost">{mine ? "See your score" : "Score it"}</Link>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">No one has shared a meeting yet. After a practice meeting, anyone can choose &ldquo;Ask for an expert score&rdquo;.</p>}
        </section>
      </div>
    </main>
  );
}
