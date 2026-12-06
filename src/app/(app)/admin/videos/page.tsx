import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { VIDEO_CATEGORIES } from "@/lib/video";
import { addVideo } from "../../../video-actions";
import { VideoManager } from "@/components/VideoManager";
import { VideoList } from "../../learn/videos/VideoList";

export const metadata = { title: "Video library" };

export default async function AdminVideos() {
  await requireSuperAdmin();
  const [videos, views] = await Promise.all([
    db.videoTraining.findMany({ where: { org: { isPlatform: true } }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    db.videoView.groupBy({ by: ["videoId"], _count: { _all: true } }),
  ]);
  const count = new Map(views.map((v) => [v.videoId, v._count._all]));
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh"><div><h1>Video library</h1><p className="muted">Video trainings from The Comprehensive Campaign, shown to every organization under Learn and Connect › Video trainings. Upload a file or paste a YouTube, Vimeo or Loom link. Hidden videos are only visible to CC admins.</p></div></div>
        <div className="grid2">
          <section aria-labelledby="lib">
            <h2 id="lib" className="sech">{videos.length} {videos.length === 1 ? "video" : "videos"}</h2>
            {videos.length ? <VideoList videos={videos.map((v) => ({ ...v, description: `${count.get(v.id) ?? 0} people watched. ${v.description}` }))} manage /> : <p className="empty">No videos yet. Add the first one.</p>}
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
