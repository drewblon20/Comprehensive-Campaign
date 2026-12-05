import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { GROUP_BY_SLUG } from "@/lib/community";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocalTime } from "@/components/LocalTime";
import { deleteReply, deleteThread, postReply } from "../../../../community-actions";
import { Who } from "../../ui";

export const metadata = { title: "Discussion · Community" };

const paras = (s: string) => s.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>);

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const t = await db.thread.findUnique({
    where: { id },
    include: {
      author: { select: { name: true } },
      org: { select: { name: true } },
      replies: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } }, org: { select: { name: true } } } },
    },
  });
  if (!t) notFound();
  const g = GROUP_BY_SLUG[t.group];
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs"><Link href="/community">Community</Link> / <Link href={`/community/${t.group}`}>{g?.name ?? t.group}</Link></p>
        <article className="thread">
          <p className="fmeta">
            {t.promptDate && <span className="tag hot">Daily question</span>}
            <span><b>{t.author?.name ?? "The Comprehensive Campaign"}</b>{t.org ? ` · ${t.org.name}` : ""} · <LocalTime iso={t.createdAt.toISOString()} withTime={false} /></span>
          </p>
          <h1>{t.title}</h1>
          {t.body && <div className="prose">{paras(t.body)}</div>}
          {t.authorId === s.user.id && (
            <form action={deleteThread}>
              <input type="hidden" name="id" value={t.id} />
              <ConfirmButton label="Delete discussion" confirmLabel="Click again to delete" />
            </form>
          )}
        </article>
        <h2 className="sech">{t.replies.length ? `${t.replies.length} ${t.replies.length === 1 ? "reply" : "replies"}` : "No replies yet"}</h2>
        <div className="feed">
          {t.replies.map((r) => (
            <article key={r.id} className="fitem" id={`r-${r.id}`}>
              <Who name={r.author.name} />
              <div className="fbody">
                <p className="fmeta"><b>{r.author.name}</b> · {r.org.name} · <LocalTime iso={r.createdAt.toISOString()} /></p>
                <div className="ftext">{r.body}</div>
                {r.authorId === s.user.id && (
                  <form action={deleteReply}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="linkbtn small muted">Delete</button>
                  </form>
                )}
              </div>
            </article>
          ))}
          <div className="fitem">
            <Who name={s.user.name} />
            <ActionForm action={postReply} submitLabel="Reply" className="form one">
              <input type="hidden" name="threadId" value={t.id} />
              <label className="field wide" htmlFor="f_reply">
                <span className="sr">Your reply</span>
                <textarea id="f_reply" name="body" rows={4} placeholder={t.promptDate ? "Share what has worked for you" : "Write a reply"} />
              </label>
            </ActionForm>
          </div>
        </div>
      </div>
    </main>
  );
}
