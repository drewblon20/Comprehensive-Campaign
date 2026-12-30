import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData, canManageTeam, seesAllProspects } from "@/lib/permissions";
import { CrmImport } from "@/components/CrmImport";
import { CrmLive } from "@/components/CrmLive";

export const metadata = { title: "Import donors" };

export default async function ImportDonors({ searchParams }: { searchParams: Promise<{ crm?: string }> }) {
  const { crm } = await searchParams;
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
  const manager = canManageTeam(s.role);
  const logged = { prospect: { campaignId: c?.id ?? "" }, externalId: null, kind: { in: ["VISIT", "CALL", "EMAIL", "EVENT", "NOTE"] } };
  const [unsent, noId] = c && manager
    ? await Promise.all([
        db.contactReport.count({ where: { ...logged, exportedAt: null } }),
        db.contactReport.count({ where: { ...logged, exportedAt: null, prospect: { campaignId: c.id, externalId: null } } }),
      ])
    : [0, 0];
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/pipeline">Donors</Link> /</p>
        <h1>Bring your donors in</h1>
        <p className="muted">Export your files from your CRM and drop them in, one or several at once. Your CRM stays the system of record, and re-importing the same file updates donors instead of duplicating them. On Raiser&rsquo;s Edge NXT or Salesforce, a live connection can keep a portfolio in step without files.</p>
        <ol className="howto" aria-label="How importing works">
          <li><b>Export from your CRM.</b> A constituent list with giving totals, plus gifts, actions and relationships if you have them, as CSV files. The steps for each CRM are below.</li>
          <li><b>Check, then import.</b> Choose all the files together. We work out what each one is, put them in order and show what will happen before anything is saved.</li>
          <li><b>Assign and prepare.</b> Each donor lands in the pipeline with a stage and an owner, ready for follow-ups and rehearsal.</li>
        </ol>
        {manager && <CrmLive orgId={s.org.id} notice={crm} />}
        <CrmImport staff={staff} imported={imported} reports={reports} links={links} />
        {manager && (
          <section className="panel" aria-labelledby="back" style={{ marginTop: 20 }}>
            <h2 id="back">Send contact reports back to your CRM</h2>
            <p className="muted">Visits, calls and emails your team logs here can go back into your CRM, so nobody enters them twice. Download them as a file laid out for Raiser&rsquo;s Edge NXT&rsquo;s action import (other CRMs can map the same columns), then give it to advancement services to load.</p>
            <p><b>{unsent.toLocaleString("en-US")}</b> {unsent === 1 ? "report hasn't" : "reports haven't"} been sent yet.{noId ? ` ${noId} of them are for donors added here without a CRM ID; your CRM team will need to match those by name.` : ""}</p>
            <div className="tools">
              <a className="btn" href="/api/export?type=reports" aria-disabled={!unsent || undefined}>Download new reports</a>
              <a className="btn ghost" href="/api/export?type=reports&only=all">Download all reports logged here</a>
            </div>
            <p className="small muted" style={{ marginTop: 8 }}>Downloading new reports marks them as sent, so next time you get only what&rsquo;s new. Reports that came in from your CRM are never sent back. For safety, downloads ask for your password again if you haven&rsquo;t entered it recently.</p>
          </section>
        )}
        <p className="small muted" style={{ marginTop: 16 }}>Just a few donors? <Link href="/pipeline/new">Add them one at a time</Link>.</p>
      </div>
    </main>
  );
}
