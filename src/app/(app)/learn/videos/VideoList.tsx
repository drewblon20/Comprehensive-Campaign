import Link from "next/link";
import { isUploadedVideo, videoThumb } from "@/lib/video";
import { deleteVideo, toggleVideo } from "@/app/video-actions";

export type VideoRow = { id: string; title: string; description: string; url: string; category: string; minutes: number; presenter: string; published: boolean; cover?: string; watched?: boolean };

/** A grid of training videos. With `manage`, each card gets hide/show and delete. */
export function VideoList({ videos, manage = false }: { videos: VideoRow[]; manage?: boolean }) {
  return (
    <div className="vgrid">
      {videos.map((v) => {
        const thumb = (v.cover && isUploadedVideo(v.cover) ? v.cover : "") || videoThumb(v.url);
        return (
          <article key={v.id} className={"vcard" + (v.published ? "" : " hidden-v")}>
            <Link href={`/learn/videos/${v.id}`} className="vthumb" aria-label={`Watch ${v.title}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span className="vplay" aria-hidden="true">▶</span>}
              {v.minutes > 0 && <span className="vlen">{v.minutes} min</span>}
              {v.watched && <span className="vdone">Watched</span>}
            </Link>
            <div className="vmeta">
              <span className="small muted">{v.category}{v.presenter ? ` · ${v.presenter}` : ""}</span>
              <h3><Link href={`/learn/videos/${v.id}`}>{v.title}</Link></h3>
              {v.description && <p className="small muted clamp2">{v.description}</p>}
              {manage && (
                <div className="tools">
                  {!v.published && <span className="tag">Hidden</span>}
                  <form action={toggleVideo}><input type="hidden" name="id" value={v.id} /><button className="btn ghost sm">{v.published ? "Hide" : "Publish"}</button></form>
                  <form action={deleteVideo}><input type="hidden" name="id" value={v.id} /><button className="btn ghost sm" aria-label={`Delete ${v.title}`}>Delete</button></form>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
