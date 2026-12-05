import Link from "next/link";
import { TOPIC_LABEL } from "@/lib/community";
import { excerpt, initials } from "@/lib/format";
import { embedUrl } from "@/lib/video";
import { ActionForm } from "@/components/ActionForm";
import { LocalTime } from "@/components/LocalTime";
import { deleteComment, postComment } from "../../feed-actions";
import { moderate } from "../../admin-actions";

const img = (u: string) => (u.startsWith("https://") ? u : "");
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export type StoryRow = { id: string; url: string; title: string; source: string; summary: string; topic: string; publishedAt: Date; imageUrl: string; commentCount: number };

export function StoryCard({ s }: { s: StoryRow }) {
  const pic = img(s.imageUrl);
  return (
    <article className={"fcard" + (pic ? " haspic" : "")}>
      {pic && (
        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="fpic" tabIndex={-1} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pic} alt="" loading="lazy" referrerPolicy="no-referrer" />
        </a>
      )}
      <div className="fbody">
        <p className="fmeta"><span className="tag">{TOPIC_LABEL[s.topic] ?? "Nonprofit news"}</span><span><b>{s.source}</b> · <LocalTime iso={s.publishedAt.toISOString()} withTime={false} /></span></p>
        <h3 className="ftitle"><a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}<span className="ext" aria-hidden="true"> ↗</span><span className="sr"> (opens {host(s.url) || "the source"} in a new tab)</span></a></h3>
        {s.summary && <p className="muted">{s.summary}</p>}
        <p className="small fact"><Link href={`/feed/story/${s.id}`}>{s.commentCount ? `${s.commentCount} ${s.commentCount === 1 ? "comment" : "comments"}` : "Comment"}</Link></p>
      </div>
    </article>
  );
}

export type ShareRow = { id: string; kind: string; title: string; body: string; url: string; imageUrl: string; commentCount: number; createdAt: Date; author: { name: string }; org: { name: string } };

export function ShareCard({ s, full = false }: { s: ShareRow; full?: boolean }) {
  const pic = img(s.imageUrl);
  const video = s.kind === "VIDEO" ? embedUrl(s.url) : null;
  return (
    <article className={"fcard" + (pic && !video ? " haspic" : "")}>
      {pic && !video && (
        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="fpic" tabIndex={-1} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pic} alt="" loading="lazy" referrerPolicy="no-referrer" />
        </a>
      )}
      <div className="fbody">
        <p className="fmeta"><span className="tag hot">{s.kind === "VIDEO" ? "Video" : s.kind === "STORY" ? "Story" : "Link"}</span><span><b>{s.author.name}</b> · {s.org.name} · <LocalTime iso={s.createdAt.toISOString()} withTime={false} /></span></p>
        <h3 className="ftitle">
          {s.url && s.kind === "LINK" ? (
            <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}<span className="ext" aria-hidden="true"> ↗</span><span className="sr"> (opens {host(s.url)} in a new tab)</span></a>
          ) : full ? s.title : <Link href={`/feed/share/${s.id}`}>{s.title}</Link>}
        </h3>
        {video && <div className="video"><iframe src={video} title={s.title} loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></div>}
        {s.body && (full ? <div className="ftext">{s.body}</div> : <p className="muted">{excerpt(s.body, 260)}</p>)}
        {!full && <p className="small fact"><Link href={`/feed/share/${s.id}`}>{s.commentCount ? `${s.commentCount} ${s.commentCount === 1 ? "comment" : "comments"}` : "Comment"}</Link></p>}
      </div>
    </article>
  );
}

type C = { id: string; body: string; createdAt: Date; authorId: string; author: { name: string }; org: { name: string } };

export function Comments({ comments, me, superAdmin, target, back }: { comments: C[]; me: string; superAdmin: boolean; target: { storyId: string } | { shareId: string }; back: string }) {
  return (
    <section aria-labelledby="cm" style={{ marginTop: 24 }}>
      <h2 id="cm" className="sech">{comments.length ? `${comments.length} ${comments.length === 1 ? "comment" : "comments"}` : "Start the conversation"}</h2>
      <div className="feed">
        {comments.map((c) => (
          <article key={c.id} className="fitem">
            <span className="avatar soft" aria-hidden="true">{initials(c.author.name)}</span>
            <div className="fbody">
              <p className="fmeta"><b>{c.author.name}</b> · {c.org.name} · <LocalTime iso={c.createdAt.toISOString()} /></p>
              <div className="ftext">{c.body}</div>
              {c.authorId === me ? (
                <form action={deleteComment}><input type="hidden" name="id" value={c.id} /><button type="submit" className="linkbtn small muted">Delete</button></form>
              ) : superAdmin ? (
                <form action={moderate}><input type="hidden" name="kind" value="comment" /><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value={back} /><button type="submit" className="linkbtn small muted">Remove (CC admin)</button></form>
              ) : null}
            </div>
          </article>
        ))}
        <div className="fitem">
          <span className="avatar ink" aria-hidden="true">+</span>
          <ActionForm action={postComment} submitLabel="Comment" className="form one">
            {"storyId" in target ? <input type="hidden" name="storyId" value={target.storyId} /> : <input type="hidden" name="shareId" value={target.shareId} />}
            <label className="field wide" htmlFor="f_comment">
              <span className="sr">Your comment</span>
              <textarea id="f_comment" name="body" rows={3} placeholder="Add to the conversation. Every organization can read comments." />
            </label>
          </ActionForm>
        </div>
      </div>
    </section>
  );
}
