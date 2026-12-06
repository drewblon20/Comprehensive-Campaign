import { isFundraisingStory } from "@/lib/news-filter";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { GROUP_BY_SLUG } from "@/lib/community";
import { ensurePrompts } from "@/lib/wire";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { startThread } from "../../../community-actions";
import { CommunityTabs, StoryItem, ThreadList, threadSelect } from "../ui";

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
  const [threads, stories] = await Promise.all([
    db.thread.findMany({ where: { group, cohortId: null }, orderBy: { lastActivityAt: "desc" }, take: 50, select: threadSelect }),
    db.story.findMany({ where: { topic: group }, orderBy: { publishedAt: "desc" }, take: 40 }).then((r) => r.filter((st) => st.commentCount > 0 || isFundraisingStory(st)).slice(0, 4)),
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
        <CommunityTabs on="discuss" />
        <div className="grid2">
          <section aria-label="Discussions">
            <ThreadList threads={threads} showGroup={false} />
          </section>
          <aside className="side">
            <section className="panel" aria-labelledby="start">
              <h2 id="start" className="sech">Start a discussion</h2>
              <ActionForm action={startThread} submitLabel="Post" className="form one">
                <input type="hidden" name="group" value={group} />
                <Field name="title" label="Question or topic" required />
                <Field name="body" label="Details" type="textarea" required />
                <p className="small muted">Everyone on The Comprehensive Campaign can read this. Leave out donor names and anything confidential.</p>
              </ActionForm>
            </section>
            {stories.length > 0 && (
              <section className="panel" aria-labelledby="sector">
                <h2 id="sector" className="sech">In the news</h2>
                {stories.map((s) => <StoryItem key={s.id} s={s} />)}
                <p className="small"><Link href={`/feed?tab=news&topic=${group}`}>More {g.name.toLowerCase()} news →</Link></p>
              </section>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
