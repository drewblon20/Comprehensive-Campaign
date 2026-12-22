import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { moduleOn } from "@/lib/content-server";
import { videoAllowed } from "@/lib/content";

export const metadata = { title: "Search learning" };

/** A short piece of text around the first match, for the result line. */
function snippet(text: string, words: string[]) {
  const plain = text.replace(/[#*_>`\[\]]/g, "").replace(/\s+/g, " ");
  const low = plain.toLowerCase();
  const at = Math.max(0, Math.min(...words.map((w) => { const i = low.indexOf(w); return i < 0 ? Infinity : i; })));
  if (!Number.isFinite(at)) return plain.slice(0, 160);
  const start = Math.max(0, at - 60);
  return (start ? "…" : "") + plain.slice(start, start + 180) + (start + 180 < plain.length ? "…" : "");
}

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const s = await requireSession();
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 6);
  const academyOrg = await ensureAcademy();
  const match = (fields: string[]) => ({ AND: words.map((w) => ({ OR: fields.map((f) => ({ [f]: { contains: w, mode: "insensitive" as const } })) })) });
  const [lessons, videos] = words.length
    ? await Promise.all([
        db.lesson.findMany({
          where: { ...match(["title", "body"]), course: { OR: [...(academyOrg ? [{ orgId: academyOrg, sort: { gte: ACADEMY_SORT } }] : []), ...(s.org.features.includes("TRAINING") ? [{ orgId: s.org.id }] : [])] } },
          select: { id: true, title: true, body: true, minutes: true, course: { select: { title: true, sort: true, orgId: true } } },
          take: 60,
        }),
        db.videoTraining.findMany({
          where: { ...match(["title", "description"]), published: true, OR: [...(s.org.content.includes("guide:videos") ? [{ org: { isPlatform: true } }] : []), { orgId: s.org.id }] },
          select: { id: true, title: true, description: true, minutes: true, category: true, academyNo: true },
          take: 40,
        }),
      ])
    : [[], []];
  const ls = lessons
    .filter((l) => l.course.orgId !== academyOrg || moduleOn(s.org.content, l.course.sort - ACADEMY_SORT))
    .map((l) => ({ ...l, rank: words.filter((w) => l.title.toLowerCase().includes(w)).length }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 25);
  const vs = videos
    .filter((v) => videoAllowed(v.category, s.org.content))
    .map((v) => ({ ...v, rank: words.filter((w) => v.title.toLowerCase().includes(w)).length }))
    .sort((a, b) => b.rank - a.rank || (a.academyNo ?? 999) - (b.academyNo ?? 999))
    .slice(0, 15);

  return (
    <main className="band">
      <div className="wrap">
        <h1>Search learning</h1>
        <form action="/learn/search" className="searchbox big" role="search">
          <label htmlFor="q" className="sr-only">Search lessons and videos</label>
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Try: bequest, objections, first meeting, dean" autoFocus />
          <button className="btn" type="submit">Search</button>
        </form>
        {!words.length ? (
          <p className="muted">Search every academy lesson and video by topic. <Link href="/learn/paths">Or start a 30-day path</Link>.</p>
        ) : (
          <>
            <p className="small muted" aria-live="polite">{vs.length + ls.length ? `${vs.length} ${vs.length === 1 ? "video" : "videos"} and ${ls.length} ${ls.length === 1 ? "lesson" : "lessons"} for “${q}”.` : `Nothing found for “${q}”. Try a shorter or different word.`}</p>
            {vs.length > 0 && (
              <section aria-labelledby="sv" style={{ marginBottom: 24 }}>
                <h2 id="sv" className="sech">Videos</h2>
                <ul className="results">
                  {vs.map((v) => (
                    <li key={v.id}><Link href={`/learn/videos/${v.id}`}><b>{v.title}</b></Link><span className="small muted">{v.category}{v.minutes ? ` · ${v.minutes} min` : ""}</span><span className="small">{snippet(v.description, words)}</span></li>
                  ))}
                </ul>
              </section>
            )}
            {ls.length > 0 && (
              <section aria-labelledby="sl">
                <h2 id="sl" className="sech">Lessons</h2>
                <ul className="results">
                  {ls.map((l) => (
                    <li key={l.id}><Link href={`/learn/${l.id}`}><b>{l.title}</b></Link><span className="small muted">{l.course.title}{l.minutes ? ` · ${l.minutes} min` : ""}</span><span className="small">{snippet(l.body, words)}</span></li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
