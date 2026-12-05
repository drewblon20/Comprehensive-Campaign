import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveCohort } from "../../../admin-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";

export const metadata = { title: "Groups · CC Admin" };

export default async function AdminGroups() {
  await requireSuperAdmin();
  const cohorts = await db.cohort.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { orgs: true, threads: true } } } });
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh"><div><h1>Groups</h1><p className="muted">Smaller groups of organizations, such as a conference (the Big 12) or a region. Each group gets a private discussion space in Community that only its members see.</p></div></div>
        <div className="grid2">
          <div>
            {cohorts.length ? (
              <div className="cards">
                {cohorts.map((c) => (
                  <Link key={c.id} href={`/admin/groups/${c.id}`} className="card">
                    <h2>{c.name}</h2>
                    {c.description && <p className="muted">{c.description}</p>}
                    <p className="small muted cardfoot">{c._count.orgs} {c._count.orgs === 1 ? "organization" : "organizations"} · {c._count.threads} {c._count.threads === 1 ? "discussion" : "discussions"}</p>
                  </Link>
                ))}
              </div>
            ) : <p className="empty panel">No groups yet.</p>}
          </div>
          <section className="panel" aria-labelledby="new">
            <h2 id="new" className="sech">New group</h2>
            <ActionForm action={saveCohort} submitLabel="Create group" className="form one">
              <Field name="name" label="Name" required hint="For example: Big 12 advancement" />
              <Field name="description" label="Description" type="textarea" />
            </ActionForm>
          </section>
        </div>
      </div>
    </main>
  );
}
