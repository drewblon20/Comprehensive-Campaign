import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData, seesAllProspects } from "@/lib/permissions";
import { CrmImport } from "@/components/CrmImport";

export const metadata = { title: "Import donors" };

export default async function ImportDonors() {
  const s = await requireFeature("PIPELINE");
  const staff = canEditCampaignData(s.role) && seesAllProspects(s);
  const c = await db.campaign.findUnique({ where: { orgId: s.org.id }, select: { id: true } });
  const [imported, reports, links] = c
    ? await Promise.all([
        db.prospect.count({ where: { campaignId: c.id, crm: { not: "" } } }),
        db.contactReport.count({ where: { prospect: { campaignId: c.id } } }),
        db.mention.count({ where: { source: { campaignId: c.id } } }),
      ])
    : [0, 0, 0];
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/pipeline">Donors</Link> /</p>
        <h1>Bring your donors in</h1>
        <p className="muted">Export a list from your CRM and drop the file in. Your CRM stays the system of record: nothing is sent back to it, and re-importing the same file updates donors instead of duplicating them.</p>
        <ol className="howto" aria-label="How importing works">
          <li><b>Export from your CRM.</b> A constituent list with giving totals, as a CSV file. The steps for each CRM are below.</li>
          <li><b>Import it here.</b> We read the columns and match them for you. Import constituents first, then gifts, contact reports and relationships if you have them.</li>
          <li><b>Assign and prepare.</b> Each donor lands in the pipeline with a stage and an owner, ready for follow-ups and rehearsal.</li>
        </ol>
        <CrmImport staff={staff} imported={imported} reports={reports} links={links} />
        <p className="small muted" style={{ marginTop: 16 }}>Just a few donors? <Link href="/pipeline/new">Add them one at a time</Link>.</p>
      </div>
    </main>
  );
}
