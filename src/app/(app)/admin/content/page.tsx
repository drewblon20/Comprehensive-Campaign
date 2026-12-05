import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { excerpt } from "@/lib/format";
import { moderate } from "../../../admin-actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Moderation · CC Admin" };

type Row = { kind: string; id: string; at: Date; who: string; org: string; text: string; href: string };

export default async function Moderation() {
  await requireSuperAdmin();
  const [threads, replies, shares, comments] = await Promise.all([
    db.thread.findMany({ where: { authorId: { not: null } }, orderBy: { createdAt: "desc" }, take: 40, include: { author: true, org: true } }),
    db.reply.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: { author: true, org: true } }),
    db.share.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: { author: true, org: true } }),
    db.comment.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: { author: true, org: true } }),
  ]);
  const rows: Row[] = [
    ...threads.map((t) => ({ kind: "thread", id: t.id, at: t.createdAt, who: t.author?.name ?? "", org: t.org?.name ?? "", text: `${t.title}. ${t.body}`, href: `/community/t/${t.id}` })),
    ...replies.map((r) => ({ kind: "reply", id: r.id, at: r.createdAt, who: r.author.name, org: r.org.name, text: r.body, href: `/community/t/${r.threadId}` })),
    ...shares.map((s) => ({ kind: "share", id: s.id, at: s.createdAt, who: s.author.name, org: s.org.name, text: `${s.title}. ${s.body}`, href: `/feed/share/${s.id}` })),
    ...comments.map((c) => ({ kind: "comment", id: c.id, at: c.createdAt, who: c.author.name, org: c.org.name, text: c.body, href: c.storyId ? `/feed/story/${c.storyId}` : `/feed/share/${c.shareId}` })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 80);
  const LABEL: Record<string, string> = { thread: "Discussion", reply: "Reply", share: "Shared post", comment: "Comment" };
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh"><div><h1>Moderation</h1><p className="muted">The newest posts from every organization. Removing something deletes it for everyone. Authors can delete their own posts too.</p></div></div>
        {rows.length ? (
          <div className="feed">
            {rows.map((r) => (
              <article key={r.kind + r.id} className="fitem">
                <span className="avatar soft" aria-hidden="true">{LABEL[r.kind][0]}</span>
                <div className="fbody">
                  <p className="fmeta"><span className="tag">{LABEL[r.kind]}</span><b>{r.who}</b> · {r.org} · <LocalTime iso={r.at.toISOString()} /></p>
                  <p className="ftext">{excerpt(r.text, 300)}</p>
                  <div className="tools">
                    <Link href={r.href} className="small">View</Link>
                    <form action={moderate}><input type="hidden" name="kind" value={r.kind} /><input type="hidden" name="id" value={r.id} /><ConfirmButton label="Remove" confirmLabel="Click again to remove" /></form>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="empty panel">Nothing posted yet.</p>}
      </div>
    </main>
  );
}
