import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData, seesAllProspects } from "@/lib/permissions";
import { formatDate, todayUTC } from "@/lib/dates";
import { fit, KINDS, type Opp } from "@/lib/engage";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteOpportunity, saveOpportunity } from "@/app/report-actions";

export const metadata = { title: "Ways to engage" };

export default async function Engage() {
  const s = await requireFeature("PIPELINE");
  if (!canEditCampaignData(s.role)) redirect("/pipeline");
  const opps = await db.opportunity.findMany({ where: { orgId: s.org.id, OR: [{ date: null }, { date: { gte: todayUTC() } }] }, orderBy: [{ date: "asc" }, { createdAt: "desc" }] });
  const ps = await db.prospect.findMany({
    where: { campaign: { orgId: s.org.id }, stage: { not: "CLOSED" }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    select: { id: true, name: true, location: true, interests: true, notes: true, alumni: true, volunteer: true, boardOrCommittee: true, owner: { select: { name: true } }, research: { select: { career: true, employer: true, affiliations: true } } },
  });
  const people = ps.map((p) => ({ ...p, interests: [p.interests, p.research?.affiliations].filter(Boolean).join(", "), career: p.research?.career ?? "", employer: p.research?.employer ?? "" }));
  const kind = new Map(KINDS);
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Ways to engage</h1>
            <p className="muted">List what's going on across your organization (events, trips, class visits, tours, volunteer roles, boards) and see which donors fit each one, and why. A business-school trip to San Francisco finds your Bay Area alumni who care about startups. Each prospect's page shows its best fits too.</p>
          </div>
        </div>
        <div className="tl-grid">
          <section className="panel" aria-labelledby="op">
            <h2 id="op">Coming up ({opps.length})</h2>
            {opps.length ? opps.map((o) => {
              const fits = people.map((p) => ({ p, m: fit(o as Opp, p) })).filter((x) => x.m.score >= 25).sort((a, b) => b.m.score - a.m.score).slice(0, 6);
              return (
                <article key={o.id} className="opp">
                  <div className="vh">
                    <div><p className="tl-h"><span className="tag">{kind.get(o.kind) ?? o.kind}</span> <b>{o.title}</b></p><p className="small muted">{[o.date ? formatDate(o.date) : "Any time", o.location, o.contact && `Contact: ${o.contact}`].filter(Boolean).join(" · ")}</p></div>
                    <form action={deleteOpportunity}><input type="hidden" name="id" value={o.id} /><ConfirmButton label="Remove" confirmLabel="Click again to remove" /></form>
                  </div>
                  {o.description && <p>{o.description}</p>}
                  {fits.length ? (
                    <ul className="pals">
                      {fits.map(({ p, m }) => <li key={p.id}><span className="fitscore">{m.score}</span><span><Link href={`/pipeline/${p.id}`}><b>{p.name}</b></Link><span className="small muted">{m.why.join("; ")}{p.owner ? ` · owner ${p.owner.name}` : ""}</span></span></li>)}
                    </ul>
                  ) : <p className="small muted">No donors fit yet. Add tags (topics, city, “alumni”) or add interests to donors.</p>}
                </article>
              );
            }) : <p className="empty">Nothing listed yet. Add the first one.</p>}
          </section>
          <aside className="tl-side">
            <section className="panel" aria-labelledby="ad">
              <h2 id="ad">Add something</h2>
              <ActionForm action={saveOpportunity} submitLabel="Add" className="form one">
                <Field name="title" label="What it is" hint="e.g. Business school trek to San Francisco" />
                <Field name="kind" label="Kind" type="select" options={KINDS} />
                <Field name="date" label="Date (optional)" type="date" />
                <Field name="location" label="Where" hint="City, State" />
                <Field name="tags" label="Who it suits" hint="Topics and groups, comma-separated: business, startups, alumni" />
                <Field name="description" label="Details" type="textarea" />
                <Field name="contact" label="Who to contact" />
              </ActionForm>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
