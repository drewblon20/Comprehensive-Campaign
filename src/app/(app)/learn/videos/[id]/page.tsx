import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { embedUrl, isUploadedVideo } from "@/lib/video";
import { markWatched } from "@/app/video-actions";
import { videoAllowed } from "@/lib/content";
import { publicQuestions, PURPOSE_STAGES, videoPractice } from "@/lib/video-practice";
import { PURPOSES } from "@/lib/simulator";
import { practiceSkill } from "@/app/sim-actions";
import { Quiz } from "../../[lessonId]/Quiz";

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
  const vp = videoPractice(v.academyNo);
  const sim = s.org.features.includes("SIMULATOR") && !!vp?.purpose;
  const [check, donor] = vp ? await Promise.all([
    db.videoCheck.findUnique({ where: { userId_academyNo: { userId: s.user.id, academyNo: v.academyNo! } } }),
    vp.purpose && s.org.features.includes("PIPELINE")
      ? db.prospect.findFirst({ where: { ownerId: s.user.id, campaign: { orgId: s.org.id }, stage: { in: PURPOSE_STAGES[vp.purpose] ?? [] } }, orderBy: [{ followUpOn: { sort: "asc", nulls: "last" } }, { lastContact: { sort: "asc", nulls: "first" } }], select: { id: true, name: true } })
      : null,
  ]) : [null, null];
  const purposeLabel = vp?.purpose ? PURPOSES.find((p) => p[0] === vp.purpose)?.[1] : null;
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/learn/videos">Video trainings</Link> / {v.category}</p>
        <div className="vplayer">
          {embed ? (
            <iframe src={embed} title={v.title} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen loading="lazy" />
          ) : isUploadedVideo(v.url) ? (
            <video src={v.url} controls preload="metadata" poster={v.cover && isUploadedVideo(v.cover) ? v.cover : undefined}>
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
        {vp && (
          <section className="vpractice" aria-labelledby="vp">
            <h2 id="vp" className="sech">Practise what you watched</h2>
            <p className="muted small">{vp.purpose ? "Three steps: check the ideas, try them on a practice donor, then use them with a real one this week." : "Check the ideas, then put them to work this week."}</p>
            <Quiz videoNo={v.academyNo!} questions={publicQuestions(vp)} />
            {check && <p className="small muted">Your best: {check.score} of {check.total}.</p>}
            <div className={vp.purpose ? "grid2 vpsteps" : "vpsteps"}>
              {vp.purpose && <div className="panel">
                <h3>2. Practise it</h3>
                {sim ? (
                  <>
                    <p>A practice donor for a {purposeLabel?.toLowerCase()} meeting{vp.skill ? <>, with the coach paying extra attention to <b>{vp.skill.toLowerCase()}</b></> : null}. About ten minutes.</p>
                    <form action={practiceSkill}>
                      <input type="hidden" name="purpose" value={vp.purpose!} />
                      <input type="hidden" name="focus" value={vp.skill ?? ""} />
                      <input type="hidden" name="video" value={v.academyNo!} />
                      <button className="btn">Start a practice meeting</button>
                    </form>
                  </>
                ) : <p className="muted">Talk it through with a colleague: one of you plays the donor for five minutes, then switch.</p>}
              </div>}
              <div className="panel">
                <h3>{vp.purpose ? "3." : "2."} Do it this week</h3>
                <p>{vp.action}</p>
                {donor ? (
                  <p className="small">A donor this fits: <Link href={`/pipeline/${donor.id}`}><b>{donor.name}</b></Link>{sim && <> · <Link href={`/pipeline/${donor.id}/rehearse`}>rehearse the visit</Link></>}</p>
                ) : s.org.features.includes("PIPELINE") ? <p className="small"><Link href="/pipeline">Choose a donor from your pipeline</Link></p> : null}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
