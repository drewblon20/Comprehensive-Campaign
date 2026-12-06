import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { excerpt, POST_KINDS, POST_KIND_LABEL } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Campaign stories" };

const TABS = POST_KINDS.filter((k) => k !== "UPDATE");

export default async function News({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const s = await requireFeature("NEWS");
  const { kind } = await searchParams;
  const active = TABS.find((k) => k === kind);
  const staff = canEditCampaignData(s.role);
  const posts = await db.post.findMany({
    where: { orgId: s.org.id, kind: active ? active : { not: "UPDATE" }, ...(staff ? {} : { status: "PUBLISHED" }) },
    orderBy: [{ createdAt: "desc" }],
    include: { author: { select: { name: true } } },
  });
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Campaign stories</h1>
            <p className="muted">What your organization writes: campaign news, donor stories, reports, insights and strategy notes. Published pieces appear on your public campaign page and in your team&rsquo;s Feed. (News about the wider sector is on the Feed, under Sector news.)</p>
          </div>
          {staff && <Link href={`/news/new${active ? `?kind=${active}` : ""}`} className="btn">Write something</Link>}
        </div>
        <nav className="chips" aria-label="Filter by type">
          <Link href="/news" aria-current={!active ? "page" : undefined}>All</Link>
          {TABS.map((k) => <Link key={k} href={`/news?kind=${k}`} aria-current={active === k ? "page" : undefined}>{POST_KIND_LABEL[k]}</Link>)}
        </nav>
        {posts.length ? (
          <div className="cards">
            {posts.map((p) => (
              <Link key={p.id} href={`/news/${p.id}`} className="card">
                <div className="cardtop">
                  <span className="tag">{POST_KIND_LABEL[p.kind]}</span>
                  {p.status === "DRAFT" && <span className="tag hot">Draft</span>}
                </div>
                <h2>{p.title}</h2>
                <p className="muted">{excerpt(p.body, 200)}</p>
                <p className="small muted cardfoot">{p.author?.name ? `${p.author.name} · ` : ""}<LocalTime iso={(p.publishedAt ?? p.createdAt).toISOString()} withTime={false} /></p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="empty panel">{staff ? "Nothing here yet. Write your first piece." : "Nothing published yet."}</p>
        )}
      </div>
    </main>
  );
}
