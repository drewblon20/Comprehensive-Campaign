import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { embedUrl, isUploadedVideo } from "@/lib/video";
import { markWatched } from "@/app/video-actions";
import { videoAllowed } from "@/lib/content";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const v = await db.videoTraining.findUnique({ where: { id: (await params).id }, select: { title: true } });
  return { title: v?.title ?? "Video training" };
}

export default async function Video({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const v = await db.videoTraining.findFirst({ where: { id, OR: [{ org: { isPlatform: true } }, { orgId: s.org.id }] }, include: { org: { select: { isPlatform: true } } } });
  if (!v || (v.org.isPlatform && v.orgId !== s.org.id && (!s.org.content.includes("guide:videos") || !videoAllowed(v.category, s.org.content))) || (!v.published && !(s.user.superAdmin || (v.orgId === s.org.id && canManageTeam(s.role))))) notFound();
  const [seen, more] = await Promise.all([
    db.videoView.findUnique({ where: { userId_videoId: { userId: s.user.id, videoId: v.id } } }),
    db.videoTraining.findMany({ where: { id: { not: v.id }, published: true, category: v.category, OR: [{ org: { isPlatform: true } }, { orgId: s.org.id }] }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }], take: 4, select: { id: true, title: true, minutes: true } }),
  ]);
  const embed = embedUrl(v.url);
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/learn/videos">Video trainings</Link> / {v.category}</p>
        <div className="vplayer">
          {embed ? (
            <iframe src={embed} title={v.title} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen loading="lazy" />
          ) : isUploadedVideo(v.url) ? (
            <video src={v.url} controls preload="metadata">
              {v.captions && <track kind="captions" src={v.captions} srcLang="en" label="English" default />}
              {v.chapters && <track kind="chapters" src={v.chapters} srcLang="en" label="Chapters" />}
            </video>
          ) : <p className="empty">This video can&rsquo;t be played.</p>}
        </div>
        <div className="grid2" style={{ marginTop: 20 }}>
          <div>
            <h1 style={{ fontSize: "clamp(24px,3vw,32px)" }}>{v.title}</h1>
            <p className="muted">{[v.org.isPlatform ? "The Comprehensive Campaign" : s.org.name, v.presenter, v.minutes ? `${v.minutes} min` : ""].filter(Boolean).join(" · ")}</p>
            {v.description && <p style={{ whiteSpace: "pre-wrap" }}>{v.description}</p>}
            {seen ? <p className="tag soft">Watched</p> : (
              <form action={markWatched}><input type="hidden" name="id" value={v.id} /><button className="btn">Mark as watched</button></form>
            )}
          </div>
          {more.length > 0 && (
            <aside className="panel">
              <h2 className="sech">More on {v.category.toLowerCase()}</h2>
              <ul className="quick">{more.map((m) => <li key={m.id}><Link href={`/learn/videos/${m.id}`}>{m.title}</Link>{m.minutes > 0 && <span className="muted small">{m.minutes} min</span>}</li>)}</ul>
            </aside>
          )}
        </div>
      </div>
    </main>
  );
}
