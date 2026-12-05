import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { deleteCohort, saveCohort, setCohortOrg } from "../../../../admin-actions";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field } from "@/components/Field";

export const metadata = { title: "Group · CC Admin" };

export default async function AdminGroup({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const c = await db.cohort.findUnique({ where: { id }, include: { orgs: { include: { org: { select: { id: true, name: true } } } } } });
  if (!c) notFound();
  const memberIds = new Set(c.orgs.map((o) => o.orgId));
  const others = await db.organization.findMany({ where: { id: { notIn: [...memberIds] }, isPlatform: false }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/admin/groups">Groups</Link> /</p>
        <div className="vh">
          <div><h1>{c.name}</h1><p className="muted">Members discuss privately at <Link href={`/community/g/${c.slug}`}>Community → {c.name}</Link>.</p></div>
          <form action={deleteCohort}><input type="hidden" name="id" value={c.id} /><ConfirmButton label="Delete group" confirmLabel="Click again: its discussions are deleted too" /></form>
        </div>
        <div className="grid2">
          <section className="panel" aria-labelledby="mem">
            <h2 id="mem" className="sech">Organizations in this group ({c.orgs.length})</h2>
            {c.orgs.map((o) => (
              <form key={o.orgId} action={setCohortOrg} className="reqrow">
                <input type="hidden" name="cohortId" value={c.id} /><input type="hidden" name="orgId" value={o.orgId} />
                <Link href={`/admin/orgs/${o.orgId}`}>{o.org.name}</Link>
                <button className="btn ghost sm">Remove</button>
              </form>
            ))}
            {others.length > 0 && (
              <form action={setCohortOrg} className="tools" style={{ marginTop: 16 }}>
                <input type="hidden" name="cohortId" value={c.id} /><input type="hidden" name="on" value="1" />
                <select name="orgId" aria-label="Organization to add">{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
                <button className="btn sm">Add organization</button>
              </form>
            )}
          </section>
          <section className="panel" aria-labelledby="ed">
            <h2 id="ed" className="sech">Details</h2>
            <ActionForm action={saveCohort} submitLabel="Save" className="form one">
              <input type="hidden" name="id" value={c.id} />
              <Field name="name" label="Name" defaultValue={c.name} required />
              <Field name="description" label="Description" type="textarea" defaultValue={c.description} />
            </ActionForm>
          </section>
        </div>
      </div>
    </main>
  );
}
