import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { Comments, StoryCard } from "../../cards";

export const metadata = { title: "Story · Feed" };

export default async function StoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const st = await db.story.findUnique({ where: { id }, include: { comments: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } }, org: { select: { name: true } } } } } });
  if (!st) notFound();
  return (
    <main className="band">
      <div className="wrap feedwrap">
        <p className="small crumbs"><Link href="/feed?tab=news">Sector news</Link> /</p>
        <div className="feed big"><StoryCard s={st} /></div>
        <Comments comments={st.comments} me={s.user.id} superAdmin={s.user.superAdmin} target={{ storyId: st.id }} back={`/feed/story/${st.id}`} />
      </div>
    </main>
  );
}
