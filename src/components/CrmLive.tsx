// The live CRM connection panel on the import page (owners and admins): Raiser's Edge NXT or Salesforce.
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { CrmSync } from "@/components/CrmSync";
import { chooseCrmList, disconnectCrm, setCrmWriteBack } from "@/app/crm-actions";
import { CRM_NAME, liveConfigured, portfolios, type Portfolio } from "@/lib/crmlive";
import { SF_PROVIDER } from "@/lib/sfsync";
import { FULL_EVERY_DAYS } from "@/lib/sfapi";

const NOTICE: Record<string, string> = {
  connected: "Connected. Now choose what to keep in step.",
  declined: "The connection wasn't approved, so nothing changed.",
  expired: "That sign-in took too long or came from another session. Try Connect again.",
  failed: "The CRM didn't complete the connection. Try again, or ask your CRM administrator to check the app is allowed.",
  denied: "Only owners and admins can connect the CRM.",
  off: "That live connection isn't switched on for this site yet.",
};
const when = (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago", timeZoneName: "short" });

export async function CrmLive({ orgId, notice }: { orgId: string; notice?: string }) {
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  const on = liveConfigured();
  const msg = notice ? NOTICE[notice] : undefined;
  const head = <h2 id="live-h">Live connection to your CRM</h2>;

  if (!conn) {
    return (
      <section className="panel" id="live" aria-labelledby="live-h" style={{ marginTop: 20 }}>
        {head}
        {msg && <p className="msg">{msg}</p>}
        <p className="muted">Instead of exporting files, your CRM can stay in step with CC on its own: an officer&rsquo;s portfolio, with their giving, contact reports and relationships, comes in every day, and visits logged here can go back to the CRM. You approve it with your own CRM login and can withdraw it at any time.</p>
        <ul className="small">
          <li><b>Comes in:</b> the donors in one list or portfolio you choose, with their gifts, contact reports and relationships. Giving totals are worked out from the gifts.</li>
          <li><b>Goes back, only if you turn it on:</b> visits, calls and emails logged here, as completed activities on the donor&rsquo;s record.</li>
          <li><b>Never:</b> nothing in your CRM is changed or deleted, and records outside your list aren&rsquo;t read.</li>
        </ul>
        {on.blackbaud || on.salesforce ? (
          <div className="tools">
            {on.blackbaud && <a className="btn" href="/api/crm/blackbaud/connect">Connect Raiser&rsquo;s Edge NXT</a>}
            {on.salesforce && <a className="btn" href="/api/crm/salesforce/connect">Connect Salesforce</a>}
            {on.salesforce && <a className="btn ghost" href="/api/crm/salesforce/connect?sandbox=1">Connect a Salesforce sandbox</a>}
          </div>
        ) : (
          <p className="small muted">Live connections to Raiser&rsquo;s Edge NXT and Salesforce are being switched on with pilot accounts; ask us about it. Until then, the file import below brings in the same information.</p>
        )}
        {(on.blackbaud || on.salesforce) && <p className="small muted" style={{ marginTop: 8 }}>Your CRM administrator may need to allow The Comprehensive Campaign first (Raiser&rsquo;s Edge: Control panel › Applications; Salesforce: an installed connected app).</p>}
      </section>
    );
  }

  const sf = conn.provider === SF_PROVIDER;
  const name = CRM_NAME[conn.provider] ?? "your CRM";
  let lists: Portfolio[] = [];
  let listError = "";
  if (conn.status !== "error") {
    try { lists = await portfolios(orgId, conn.provider); } catch { listError = `We couldn't read your lists from ${name} just now.`; }
  }
  const resuming = !!conn.syncState;
  return (
    <section className="panel" id="live" aria-labelledby="live-h" style={{ marginTop: 20 }}>
      {head}
      {msg && <p className="msg">{msg}</p>}
      <p>
        <span className={`pill ${conn.status === "connected" ? "ok" : "warn"}`}>{conn.status === "connected" ? "Connected" : "Needs attention"}</span>{" "}
        to <b>{name}</b>{conn.environmentName ? <> ({conn.environmentName})</> : null}
        {conn.lastSyncAt ? <> · last synced {when(conn.lastSyncAt)}</> : <> · not synced yet</>}
      </p>
      {conn.lastResult && <p className="small muted">{conn.lastResult}</p>}
      {conn.status === "error" ? (
        <div className="tools"><a className="btn" href={sf ? "/api/crm/salesforce/connect" : "/api/crm/blackbaud/connect"}>Connect again</a></div>
      ) : (
        <>
          <h3>1. {sf ? "The portfolio to keep in step" : "The list to keep in step"}</h3>
          {listError ? <p className="msg err">{listError}</p> : lists.length === 0 ? (
            <p className="small muted">{sf ? "No users or active campaigns were found." : "No saved constituent lists were found. Make one in Raiser’s Edge NXT (Lists › Constituents), for example everyone assigned to an officer, then reload this page."}</p>
          ) : (
            <ActionForm action={chooseCrmList} submitLabel={conn.listId ? "Change" : "Use this"}>
              <label className="field">{sf ? "Contacts owned by a user, or a campaign’s members" : "Saved constituent list"}
                <select name="listId" defaultValue={conn.listId || ""} required>
                  <option value="" disabled>Choose one</option>
                  {lists.map((l) => <option key={l.id} value={l.id}>{l.name}{l.count != null ? ` (${l.count.toLocaleString("en-US")})` : ""}</option>)}
                </select>
              </label>
              <p className="small muted">Start with one portfolio. Donors who leave it stay here, untouched by later syncs.</p>
            </ActionForm>
          )}
          {conn.listId && (
            <>
              <h3>2. Sync</h3>
              <p className="small muted">Keeping <b>{conn.listName || "your list"}</b> in step. It syncs every morning on its own; sync now to see changes straight away.</p>
              {sf && <p className="small"><a href="/pipeline/import/salesforce">Your Salesforce setup and fields</a> · <a href="/pipeline/import/officers">Match Salesforce users to people here</a>: so donors, reports and asks land with the right officer.</p>}
              <CrmSync resume={resuming} quick={sf && conn.syncedFrom && conn.fullSyncAt && conn.syncedListId === conn.listId && Date.now() - conn.fullSyncAt.getTime() < FULL_EVERY_DAYS * 86_400_000 ? `Syncs read only what changed since the last one. A full check runs weekly; the last was ${when(conn.fullSyncAt)}.` : undefined} />
              <h3>3. Send {sf ? "contact reports and asks" : "contact reports"} to {name}</h3>
              <ActionForm action={setCrmWriteBack} submitLabel="Save">
                <label className="check"><input type="checkbox" name="writeBack" defaultChecked={conn.writeBack} /> At each sync, add visits, calls and emails logged here to the donor&rsquo;s record in {name} as completed {sf ? "tasks" : "actions"}</label>
                {sf ? <>
                  {!conn.writeBack && <label className="check"><input type="checkbox" name="older" /> Also send reports written here before today (ones already downloaded for the CRM team are never sent)</label>}
                  <p className="small muted">{conn.writeBack ? `Sending reports written here${conn.writeBackSince ? ` since ${when(conn.writeBackSince)}` : ""}. ` : "Starts with reports written from when you turn this on. "}Each is sent once, to the donor&rsquo;s contact, owned by the author&rsquo;s matched Salesforce user (or by whoever connected Salesforce). Each report shows on the donor&rsquo;s timeline whether it was sent, is waiting or was refused, and a report refused by Salesforce doesn&rsquo;t hold up the rest. Deleting a sent report here deletes the task in Salesforce at the next sync. Reports that came from Salesforce are never sent back.</p>
                </> : <p className="small muted">Only reports written in CC, for donors from this connection, are sent, each one once. Reports that came from {name} are never sent back.</p>}
                {sf && <>
                  <label className="check"><input type="checkbox" name="asksWriteBack" defaultChecked={conn.asksWriteBack} /> At each sync, add asks recorded here to Salesforce as opportunities, and send later changes to them</label>
                  <p className="small muted">Uses your org&rsquo;s own stages. Amount, purpose, status and dates go across; notes and objections stay in CC. An accepted ask isn&rsquo;t marked won: in Salesforce that books a gift, so it waits at its decision stage for gift processing to close it. Asks that started in Salesforce stay managed there.</p>
                </>}
              </ActionForm>
            </>
          )}
        </>
      )}
      <details style={{ marginTop: 16 }}>
        <summary className="small">Disconnect</summary>
        <ActionForm action={disconnectCrm} submitLabel={`Disconnect ${name}`}>
          <p className="small muted">This deletes the sign-in CC holds. Donors, gifts and reports already here stay. To withdraw access on the CRM&rsquo;s side as well, remove The Comprehensive Campaign from its connected or installed apps.</p>
        </ActionForm>
      </details>
    </section>
  );
}
