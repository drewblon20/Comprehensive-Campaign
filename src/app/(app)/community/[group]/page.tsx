import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { GROUP_BY_SLUG } from "@/lib/community";
import { ensurePrompts } from "@/lib/wire";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { startThread } from "../../../community-actions";
import { ThreadList, threadSelect } from "../ui";
import { StartDiscussion } from "../StartDiscussion";

export async function generateMetadata({ params }: { params: Promise<{ group: string }> }) {
  const g = GROUP_BY_SLUG[(await params).group];
  return { title: g ? `${g.name} · Community` : "Community" };
}

export default async function GroupPage({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  const g = GROUP_BY_SLUG[group];
  if (!g) notFound();
  await requireFeature("COMMUNITY");
  await ensurePrompts();
  const [threads] = await Promise.all([
    db.thread.findMany({ where: { group, cohortId: null }, orderBy: { lastActivityAt: "desc" }, take: 50, select: threadSelect }),
  ]);
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/community">Community</Link> /</p>
        <div className="vh">
          <div>
            <h1>{g.name}</h1>
            <p className="muted">{g.blurb}</p>
          </div>
        </div>
        <div className="narrow">
          <section aria-label="Discussions">
            <StartDiscussion group={group} />
            <ThreadList threads={threads} showGroup={false} />
          </section>
        </div>
      </div>
    </main>
  );
}
