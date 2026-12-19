import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { VIDEO_CATEGORIES } from "@/lib/video";
import { addVideo } from "@/app/video-actions";
import { VideoManager } from "@/components/VideoManager";
import { VideoList } from "./VideoList";
import { videoAllowed } from "@/lib/content";

export const metadata = { title: "Video trainings" };

export default async function Videos({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const s = await requireSession();
  const { cat } = await searchParams;
  const admin = canManageTeam(s.role);
  const [cc, ours, watched] = await Promise.all([
    s.org.content.includes("guide:videos") ? db.videoTraining.findMany({ where: { org: { isPlatform: true }, published: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }).then((vs) => vs.filter((v) => videoAllowed(v.category, s.org.content))) : Promise.resolve([]),
    db.videoTraining.findMany({ where: { orgId: s.org.id, ...(admin ? {} : { published: true }) }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    db.videoView.findMany({ where: { userId: s.user.id }, select: { videoId: true } }),
  ]);
  const seen = new Set(watched.map((w) => w.videoId));
  const mark = <T extends { id: string }>(v: T) => ({ ...v, watched: seen.has(v.id) });
  const inCat = <T extends { category: string }>(v: T) => !cat || v.category === cat;
  const present = new Set([...cc, ...ours].map((v) => v.category));
  const cats = [...[...present].filter((c) => c.startsWith("Module ")).sort(), ...VIDEO_CATEGORIES.filter((c) => present.has(c))];
  const total = cc.length + ours.filter((v) => v.published).length;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Video trainings</h1>
            <p className="muted">Short video lessons from The Comprehensive Campaign{ours.length ? ` and from ${s.org.name}` : ""}. {total ? `${seen.size} of ${total} watched.` : ""}</p>
          </div>
          {s.user.superAdmin && <Link href="/admin/videos" className="btn ghost sm">Manage the CC library</Link>}
        </div>
        {cats.length > 1 && (
          <nav className="chips" aria-label="Filter by category" style={{ marginBottom: 16 }}>
            <Link href="/learn/videos" aria-current={!cat ? "page" : undefined}>All</Link>
            {cats.map((c) => <Link key={c} href={`/learn/videos?cat=${encodeURIComponent(c)}`} aria-current={cat === c ? "page" : undefined}>{c}</Link>)}
          </nav>
        )}
        <section aria-labelledby="cc" style={{ marginBottom: 28 }}>
          <h2 id="cc" className="sech">From The Comprehensive Campaign</h2>
          {cc.filter(inCat).length ? <VideoList videos={cc.filter(inCat).map(mark)} /> : <p className="empty">New video trainings from The Comprehensive Campaign are on the way. They&rsquo;ll appear here as soon as they&rsquo;re published.</p>}
        </section>
        {(ours.length > 0 || admin) && (
          <section aria-labelledby="ours" style={{ marginBottom: 28 }}>
            <h2 id="ours" className="sech">From {s.org.name}</h2>
            {ours.filter(inCat).length ? <VideoList videos={ours.filter(inCat).map(mark)} manage={admin} /> : <p className="muted">Your team&rsquo;s own videos, such as a welcome from your vice president or how your office does things, will appear here.</p>}
          </section>
        )}
        {admin && (
          <details className="panel">
            <summary><b>Add a video for {s.org.name}</b> <span className="muted small">Only people in your organization will see it.</span></summary>
            <VideoManager scope="org" categories={VIDEO_CATEGORIES} action={addVideo} />
          </details>
        )}
      </div>
    </main>
  );
}
