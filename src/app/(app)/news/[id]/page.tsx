import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { POST_KIND_LABEL } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";
import { deletePost } from "../../../content-actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocalTime } from "@/components/LocalTime";
import { PostForm } from "../PostForm";

export const metadata = { title: "Post" };

export default async function PostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id } = await params;
  const { edit } = await searchParams;
  const s = await requireFeature("NEWS");
  const staff = canEditCampaignData(s.role);
  const p = await db.post.findFirst({ where: { id, orgId: s.org.id, kind: { not: "UPDATE" }, ...(staff ? {} : { status: "PUBLISHED" }) }, include: { author: true } });
  if (!p) notFound();
  if (staff && (edit || p.status === "DRAFT")) {
    return (
      <main className="band">
        <div className="wrap narrow">
          <div className="vh">
            <h1>{p.status === "DRAFT" ? "Edit draft" : "Edit"}</h1>
            <form action={deletePost}>
              <input type="hidden" name="id" value={p.id} />
              <ConfirmButton label="Delete" confirmLabel="Click again to delete" />
            </form>
          </div>
          <div className="panel"><PostForm post={p} /></div>
        </div>
      </main>
    );
  }
  return (
    <main className="band">
      <article className="wrap narrow article">
        <p><span className="tag">{POST_KIND_LABEL[p.kind]}</span></p>
        <h1>{p.title}</h1>
        <p className="muted">{p.author?.name ? `${p.author.name} · ` : ""}<LocalTime iso={(p.publishedAt ?? p.createdAt).toISOString()} withTime={false} /></p>
        <div className="prose">{p.body.split(/\n\s*\n/).map((para, i) => <p key={i}>{para}</p>)}</div>
        {staff && <a className="btn ghost" href={`/news/${p.id}?edit=1`}>Edit</a>}
      </article>
    </main>
  );
}
