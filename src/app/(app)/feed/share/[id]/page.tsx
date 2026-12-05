import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteShare } from "../../../../feed-actions";
import { moderate } from "../../../../admin-actions";
import { Comments, ShareCard } from "../../cards";

export const metadata = { title: "Shared post · Feed" };

export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const sh = await db.share.findUnique({
    where: { id },
    include: { author: { select: { name: true } }, org: { select: { name: true } }, comments: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } }, org: { select: { name: true } } } } },
  });
  if (!sh) notFound();
  return (
    <main className="band">
      <div className="wrap feedwrap">
        <p className="small crumbs"><Link href="/feed?tab=shared">Shared by nonprofits</Link> /</p>
        <div className="feed big"><ShareCard s={sh} full /></div>
        {sh.authorId === s.user.id ? (
          <form action={deleteShare} style={{ marginTop: 12 }}><input type="hidden" name="id" value={sh.id} /><ConfirmButton label="Delete post" confirmLabel="Click again to delete" /></form>
        ) : s.user.superAdmin ? (
          <form action={moderate} style={{ marginTop: 12 }}><input type="hidden" name="kind" value="share" /><input type="hidden" name="id" value={sh.id} /><input type="hidden" name="back" value="/feed?tab=shared" /><ConfirmButton label="Remove (CC admin)" confirmLabel="Click again to remove for everyone" /></form>
        ) : null}
        <Comments comments={sh.comments} me={s.user.id} superAdmin={s.user.superAdmin} target={{ shareId: sh.id }} back={`/feed/share/${sh.id}`} />
      </div>
    </main>
  );
}
