import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { VIDEO_CATEGORIES } from "@/lib/video";
import { addVideo } from "../../../video-actions";
import { VideoManager } from "@/components/VideoManager";
import { VideoList } from "../../learn/videos/VideoList";
import { AcademyUpload } from "@/components/AcademyUpload";
import { r2Enabled } from "@/lib/r2";
import { toggleVideo } from "../../../video-actions";
import academy from "@/data/academy-videos.json";

export const metadata = { title: "Video library" };

export default async function AdminVideos() {
  await requireSuperAdmin();
  const [videos, views] = await Promise.all([
    db.videoTraining.findMany({ where: { org: { isPlatform: true } }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    db.videoView.groupBy({ by: ["videoId"], _count: { _all: true } }),
  ]);
  const count = new Map(views.map((v) => [v.videoId, v._count._all]));
  const byNo = new Map(videos.filter((v) => v.academyNo != null).map((v) => [v.academyNo as number, v]));
  const others = videos.filter((v) => v.academyNo == null);
  const finished = academy.filter((a) => a.captions).length;
  const live = [...byNo.values()].filter((v) => v.published && v.url).length;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh"><div><h1>Video library</h1><p className="muted">Video trainings from The Comprehensive Campaign, shown to every organization under Learn and Connect › Video trainings. Upload a file or paste a YouTube, Vimeo or Loom link. Hidden videos are only visible to CC admins.</p></div></div>
        <section className="panel" aria-labelledby="acad" style={{ marginBottom: 24 }}>
          <h2 id="acad" className="sech">CC Academy series</h2>
          <p className="muted small">{academy.length} videos planned, {finished} finished, {live} live. A finished video already has its title, description, captions and chapters. Upload its file to publish it.</p>
          <table className="stack">
            <thead><tr><th scope="col">#</th><th scope="col">Video</th><th scope="col">Status</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {academy.map((a) => {
                const v = byNo.get(a.no);
                const status = !v ? "In production" : !v.url ? "Finished: needs its file" : v.published ? `Live · ${count.get(v.id) ?? 0} watched` : "Hidden";
                return (
                  <tr key={a.no}>
                    <td>{a.no}</td>
                    <td><b>{a.title}</b><br /><span className="muted small">{a.category} · {a.minutes} min</span></td>
                    <td className="small">{status}</td>
                    <td>{v && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <AcademyUpload id={v.id} title={a.title} hasFile={!!v.url} r2={r2Enabled()} />
                        {v.url && <form action={toggleVideo}><input type="hidden" name="id" value={v.id} /><button className="btn ghost sm">{v.published ? "Hide" : "Show"}</button></form>}
                      </div>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <div className="grid2">
          <section aria-labelledby="lib">
            <h2 id="lib" className="sech">Other videos: {others.length}</h2>
            {others.length ? <VideoList videos={others.map((v) => ({ ...v, description: `${count.get(v.id) ?? 0} people watched. ${v.description}` }))} manage /> : <p className="empty">No videos yet. Add the first one.</p>}
          </section>
          <section className="panel" aria-labelledby="add">
            <h2 id="add" className="sech">Add a video</h2>
            <VideoManager scope="platform" categories={VIDEO_CATEGORIES} action={addVideo} />
          </section>
        </div>
      </div>
    </main>
  );
}
