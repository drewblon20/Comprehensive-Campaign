import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canSeeCohort } from "@/lib/cohorts";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { startThread } from "../../../../community-actions";
import { CommunityTabs, ThreadList, threadSelect } from "../../ui";

export const metadata = { title: "Group · Community" };

export default async function CohortPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await requireFeature("COMMUNITY");
  const c = await db.cohort.findUnique({ where: { slug }, include: { orgs: { include: { org: { select: { name: true, slug: true, rosterPublic: true } } } } } });
  if (!c || !(await canSeeCohort(s, c.id))) notFound();
  const threads = await db.thread.findMany({ where: { cohortId: c.id }, orderBy: { lastActivityAt: "desc" }, take: 50, select: threadSelect });
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/community">Community</Link> /</p>
        <div className="vh">
          <div>
            <h1>{c.name}</h1>
            <p className="muted">{c.description || "A private group."} Only the {c.orgs.length} member organizations can see these discussions.</p>
          </div>
        </div>
        <CommunityTabs on="discuss" />
        <div className="grid2">
          <section aria-label="Discussions"><ThreadList threads={threads} showGroup={false} /></section>
          <aside className="side">
            <section className="panel" aria-labelledby="start">
              <h2 id="start" className="sech">Start a discussion</h2>
              <ActionForm action={startThread} submitLabel="Post" className="form one">
                <input type="hidden" name="group" value="cohort" />
                <input type="hidden" name="cohortId" value={c.id} />
                <Field name="title" label="Question or topic" required />
                <Field name="body" label="Details" type="textarea" required />
                <p className="small muted">Only members of {c.name} can read this.</p>
              </ActionForm>
            </section>
            <section className="panel" aria-labelledby="who">
              <h2 id="who" className="sech">Members</h2>
              <ul className="grouplist">
                {c.orgs.map((o) => (
                  <li key={o.orgId}>{o.org.rosterPublic && o.org.slug ? <Link href={`/directory/${o.org.slug}`}><b>{o.org.name}</b><span className="small muted">See roster</span></Link> : <span><b>{o.org.name}</b></span>}</li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
