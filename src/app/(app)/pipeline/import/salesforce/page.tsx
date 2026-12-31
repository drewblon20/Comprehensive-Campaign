import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { SF_PROVIDER, sfSetupInfo } from "@/lib/sfsync";
import { eventTypesDefault, parseFieldMap } from "@/lib/sfapi";
import { ActionForm } from "@/components/ActionForm";
import { saveFieldMap } from "@/app/crm-actions";

export const metadata = { title: "Your Salesforce setup" };

export default async function SalesforceSetup() {
  const s = await requireFeature("PIPELINE", canManageTeam);
  const conn = await db.crmConnection.findUnique({ where: { orgId: s.org.id }, select: { provider: true, fieldMap: true } });
  if (!conn || conn.provider !== SF_PROVIDER) redirect("/pipeline/import");
  const info = await sfSetupInfo(s.org.id).catch(() => null);
  const map = parseFieldMap(conn.fieldMap);
  const chosenTypes = map.eventTypes ?? (info ? eventTypesDefault(info.campaignTypes) : []);
  const select = (name: "officer" | "capacity" | "interests", label: string, hint: string) => (
    <div className="field">
      <label htmlFor={`f_${name}`}>{label}</label>
      <select id={`f_${name}`} name={name} defaultValue={map[name] ?? ""}>
        <option value="">{name === "officer" ? "The contact's owner (standard)" : "None"}</option>
        {info![name].map((f) => <option key={f.name} value={f.name}>{f.label} ({f.name})</option>)}
      </select>
      <p className="small muted">{hint}</p>
    </div>
  );
  return (
    <main className="band">
      <div className="wrap stackgap">
        <p className="small"><Link href="/pipeline/import">← Import and CRM connection</Link></p>
        <div>
          <h1>Your Salesforce setup</h1>
          <p className="muted">Every school sets up Salesforce its own way. Check what CC found, and point it at the fields your team uses.</p>
        </div>
        {!info ? <p className="msg warn">Salesforce didn&rsquo;t answer. Try again in a minute.</p> : <>
          <section className="panel">
            <h2>What your Salesforce runs</h2>
            <p><b>{info.setup.name}</b></p>
            <p className="small muted">CC reads contacts, won opportunities as gifts, open opportunities as asks, completed tasks as contact reports{info.setup.name.includes("NPSP") ? ", and NPSP relationships" : ""}.</p>
            {info.setup.gaps.map((g) => <p key={g} className="msg warn">{g}</p>)}
          </section>
          <section className="panel">
            <h2>Fields your team uses</h2>
            <ActionForm action={saveFieldMap} submitLabel="Save" className="form">
              {select("officer", "Gift officer", "Many schools keep the assigned officer in their own field instead of the record owner. Donors then belong to that person, through the matches on Match Salesforce users.")}
              {select("capacity", "Capacity rating", "Replaces the capacity in CC at each sync. A range like \"$1M - $4.9M\" counts as its low end.")}
              {select("interests", "Interests", "Shown on the donor's page and used to suggest ways to engage.")}
              <fieldset className="field">
                <legend>Campaign types that are events</legend>
                {info.campaignTypes.length ? info.campaignTypes.map((t) => (
                  <label key={t} className="check"><input type="checkbox" name="eventTypes" value={t} defaultChecked={chosenTypes.includes(t)} /> {t}</label>
                )) : <p className="small muted">Your campaigns have no types set.</p>}
                <p className="small muted">People marked as responded on campaigns of these types count as events attended, at each weekly full sync. Leave mailings and email appeals unticked: responding there means giving, not attending.</p>
              </fieldset>
            </ActionForm>
          </section>
        </>}
      </div>
    </main>
  );
}
