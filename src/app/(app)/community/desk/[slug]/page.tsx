import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { DESK_BY_SLUG } from "@/lib/desk";
import { LogoMark } from "@/components/Logo";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: DESK_BY_SLUG[(await params).slug]?.title ?? "Post" };
}

export default async function DeskPost({ params }: { params: Promise<{ slug: string }> }) {
  const item = DESK_BY_SLUG[(await params).slug];
  if (!item) notFound();
  await requireFeature("COMMUNITY");
  return (
    <main className="band">
      <article className="wrap narrow article">
        <p className="small crumbs"><Link href="/feed?tab=news">Sector news</Link> /</p>
        <p className="fmeta"><LogoMark size={18} /> <b>The Comprehensive Campaign</b> <span className="tag hot">{item.kind === "Tip" ? "Helpful tip" : "Our take"}</span></p>
        <h1>{item.title}</h1>
        <div className="prose">{item.body.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div>
      </article>
    </main>
  );
}
