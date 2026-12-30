import { ActionForm } from "@/components/ActionForm";
import { CRM_SYSTEMS } from "@/lib/crm";
import { importCrm } from "@/app/strategy-actions";

const SAMPLES = [["lakeshore", "University"], ["hollins-ridge", "Small college"], ["mesa-verde", "Community college foundation"], ["riverside", "Community foundation"], ["childrens-hospital", "Children's hospital foundation"], ["human-services", "Human services nonprofit"]] as const;

/** Bring donors in from a CRM's CSV export. Shared by the Donors import page and Research and strategy. */
export function CrmImport({ staff, imported = 0, reports = 0, links = 0 }: { staff: boolean; imported?: number; reports?: number; links?: number }) {
  return (
    <section className="panel" aria-labelledby="im" id="import">
      <h2 id="im">Import from your CRM</h2>
      {staff ? (
        <>
          <p className="small muted">Drop in any CSV export. We work out what it is from the columns: <b>constituents</b> (people and giving summary), <b>gifts</b>, <b>actions</b> (contact reports) or <b>relationships</b>. Import constituents first. Re-importing updates records by CRM ID instead of duplicating them. {imported ? `${imported} prospects came from a CRM import` : ""}{reports ? `, ${reports} contact reports, ${links} connections found in them` : ""}{imported ? "." : ""}</p>
          <ActionForm action={importCrm} submitLabel="Import">
            <label className="field"><span>Exported from</span>
              <select name="crm" id="f_crm" defaultValue="Raiser's Edge NXT">{CRM_SYSTEMS.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <label className="field"><span>CSV file</span><input type="file" name="file" id="f_file" accept=".csv,text/csv" /></label>
          </ActionForm>
          <details className="small" style={{ marginTop: 12 }}>
            <summary>Where to find the export in each CRM</summary>
            <ul className="brief">
              <li><b>Raiser&apos;s Edge NXT:</b> Lists, Constituents, build a list with giving summary columns, Export to CSV (or Query and Export in database view).</li>
              <li><b>Salesforce NPSP:</b> Reports, a Contacts &amp; Accounts report with Total Gifts, Largest Gift, First/Last Gift Date and Number of Gifts, Export, Details only, CSV.</li>
              <li><b>Bloomerang:</b> Reports, Constituent report with lifetime revenue and last transaction, Export.</li>
              <li><b>DonorPerfect:</b> Reports, Donor list with GIFT_TOTAL, MAX_AMT and LAST_GIFT_DATE, Export to CSV.</li>
              <li><b>Virtuous, Neon and others:</b> any contact export with name, ID and giving totals.</li>
            </ul>
            <p><a href="/strategy/template">Download a template CSV</a> to see every column we read.</p>
          </details>
          <details className="small" style={{ marginTop: 8 }}>
            <summary>Practice files (fictional Raiser&apos;s Edge exports)</summary>
            <p>Made-up donors for trying the import, research, timeline and connections. Import the files in order: 1, 2, 3, 4.</p>
            <ul className="brief">
              {SAMPLES.map(([key, label]) => (
                <li key={key}><b>{label}:</b> {["constituents", "gifts", "actions", "relationships"].map((k, i) => <span key={k}>{i ? " · " : ""}<a href={`/samples/re-nxt-${key}-${i + 1}-${k}.csv`} download>{i + 1}. {k}</a></span>)}</li>
              ))}
            </ul>
          </details>
        </>
      ) : <p className="muted">Your campaign staff can import CRM exports here. You see scores for the prospects you own.</p>}
    </section>
  );
}
