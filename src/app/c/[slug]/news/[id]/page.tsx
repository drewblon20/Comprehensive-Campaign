import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { excerpt, POST_KIND_LABEL } from "@/lib/format";
import { LogoMark } from "@/components/Logo";

async function load(slug: string, id: string) {
  return db.post.findFirst({ where: { id, status: "PUBLISHED", kind: { not: "UPDATE" }, org: { slug } }, include: { org: true, author: { select: { name: true } } } });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const { slug, id } = await params;
  const p = await load(slug, id);
  return p ? { title: `${p.title} · ${p.org.name}`, description: excerpt(p.body, 160) } : { title: "Not found" };
}

export default async function PublicPost({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const p = await load(slug, id);
  if (!p) notFound();
  return (
    <>
      <header className="top" style={{ padding: "14px max(4vw,16px)" }}>
        <div className="wrap hrow" style={{ alignItems: "center" }}>
          <Link href={`/c/${slug}`} className="pubbrand"><LogoMark light size={24} /> {p.org.name}</Link>
          <Link href={`/c/${slug}`} className="btn ghost sm">Back to the campaign</Link>
        </div>
      </header>
      <main className="band">
        <article className="wrap narrow article">
          <p><span className="tag">{POST_KIND_LABEL[p.kind]}</span></p>
          <h1>{p.title}</h1>
          <p className="muted">{[p.author?.name, p.publishedAt && formatDate(p.publishedAt)].filter(Boolean).join(" · ")}</p>
          <div className="prose">{p.body.split(/\n\s*\n/).map((para, i) => <p key={i}>{para}</p>)}</div>
          <Link href={`/c/${slug}`} className="btn">See the campaign</Link>
        </article>
      </main>
    </>
  );
}
