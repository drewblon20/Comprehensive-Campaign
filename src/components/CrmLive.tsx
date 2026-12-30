// The live Raiser's Edge NXT connection panel on the import page (owners and admins).
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { CrmSync } from "@/components/CrmSync";
import { chooseCrmList, disconnectCrm, setCrmWriteBack } from "@/app/crm-actions";
import { constituentLists, crmConfigured } from "@/lib/crmsync";
import type { SkyList } from "@/lib/skyapi";

const NOTICE: Record<string, string> = {
  connected: "Connected to Raiser's Edge NXT. Now choose the list to keep in step.",
  declined: "The connection wasn't approved in Blackbaud, so nothing changed.",
  expired: "That sign-in took too long or came from another session. Try Connect again.",
  failed: "Blackbaud didn't complete the connection. Try again, or ask your Raiser's Edge administrator to check the app is allowed.",
  denied: "Only owners and admins can connect the CRM.",
  off: "The live connection isn't switched on for this site yet.",
};
const when = (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago", timeZoneName: "short" });

export async function CrmLive({ orgId, notice }: { orgId: string; notice?: string }) {
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  const msg = notice ? NOTICE[notice] : undefined;
  if (!crmConfigured() && !conn) {
    return (
      <section className="panel" id="live" aria-labelledby="live-h" style={{ marginTop: 20 }}>
        <h2 id="live-h">Live connection to Raiser&rsquo;s Edge NXT</h2>
        <p className="muted">Instead of exporting files, your Raiser&rsquo;s Edge NXT can stay in step with CC on its own: an officer&rsquo;s portfolio list, their giving, actions and relationships come in every day, and visits logged here can go back as completed actions. It&rsquo;s being switched on with pilot accounts; ask us about it. Until then, the file import below brings in the same information.</p>
        {msg && <p className="msg">{msg}</p>}
      </section>
    );
  }
  let lists: SkyList[] = [];
  let listError = "";
  if (conn && conn.status !== "error") {
    try { lists = await constituentLists(orgId); } catch { listError = "We couldn't read your lists from Raiser's Edge just now."; }
  }
  const state = conn?.syncState ? (JSON.parse(conn.syncState) as { phase?: string }) : null;
  return (
    <section className="panel" id="live" aria-labelledby="live-h" style={{ marginTop: 20 }}>
      <h2 id="live-h">Live connection to Raiser&rsquo;s Edge NXT</h2>
      {msg && <p className="msg">{msg}</p>}
      {!conn ? (
        <>
          <p className="muted">Connect once and CC keeps a list from Raiser&rsquo;s Edge NXT in step every day, with no files to export. You approve it with your own Blackbaud login, and you can withdraw it at any time, here or in Raiser&rsquo;s Edge.</p>
          <ul className="small">
            <li><b>Comes in:</b> the donors on one saved constituent list you choose (an officer&rsquo;s portfolio, say), with their gifts, actions and relationships. Giving totals are worked out from the gifts.</li>
            <li><b>Goes back, only if you turn it on:</b> visits, calls and emails logged here, as completed actions on the donor&rsquo;s record.</li>
            <li><b>Never:</b> nothing in Raiser&rsquo;s Edge is changed or deleted, and records outside your list aren&rsquo;t read.</li>
          </ul>
          <div className="tools"><a className="btn" href="/api/crm/blackbaud/connect">Connect Raiser&rsquo;s Edge NXT</a></div>
          <p className="small muted" style={{ marginTop: 8 }}>Your Raiser&rsquo;s Edge administrator may need to allow The Comprehensive Campaign under Control panel › Applications first.</p>
        </>
      ) : (
        <>
          <p>
            <span className={`pill ${conn.status === "connected" ? "ok" : "warn"}`}>{conn.status === "connected" ? "Connected" : "Needs attention"}</span>{" "}
            {conn.environmentName ? <>to <b>{conn.environmentName}</b></> : null}
            {conn.lastSyncAt ? <> · last synced {when(conn.lastSyncAt)}</> : <> · not synced yet</>}
          </p>
          {conn.lastResult && <p className="small muted">{conn.lastResult}</p>}
          {conn.status === "error" ? (
            <div className="tools"><a className="btn" href="/api/crm/blackbaud/connect">Connect again</a></div>
          ) : (
            <>
              <h3>1. The list to keep in step</h3>
              {listError ? <p className="msg err">{listError}</p> : lists.length === 0 ? (
                <p className="small muted">No saved constituent lists were found. Make one in Raiser&rsquo;s Edge NXT (Lists › Constituents), for example everyone assigned to an officer, then reload this page.</p>
              ) : (
                <ActionForm action={chooseCrmList} submitLabel={conn.listId ? "Change list" : "Use this list"}>
                  <label className="field">Saved constituent list
                    <select name="listId" defaultValue={conn.listId || ""} required>
                      <option value="" disabled>Choose a list</option>
                      {lists.map((l) => <option key={l.id} value={l.id}>{l.name}{l.record_count != null ? ` (${l.record_count.toLocaleString("en-US")})` : ""}</option>)}
                    </select>
                  </label>
                  <p className="small muted">Start with one portfolio. Donors who leave the list stay here, untouched by later syncs.</p>
                </ActionForm>
              )}
              {conn.listId && (
                <>
                  <h3>2. Sync</h3>
                  <p className="small muted">Keeping <b>{conn.listName || "your list"}</b> in step. It syncs every morning on its own; sync now to see changes straight away.</p>
                  <CrmSync resume={!!state} />
                  <h3>3. Send contact reports to Raiser&rsquo;s Edge</h3>
                  <ActionForm action={setCrmWriteBack} submitLabel="Save">
                    <label className="check"><input type="checkbox" name="writeBack" defaultChecked={conn.writeBack} /> At each sync, add visits, calls and emails logged here to the donor&rsquo;s record in Raiser&rsquo;s Edge as completed actions</label>
                    <p className="small muted">Only reports written in CC, for donors from this list, are sent, each one once. Reports that came from Raiser&rsquo;s Edge are never sent back.</p>
                  </ActionForm>
                </>
              )}
            </>
          )}
          <details style={{ marginTop: 16 }}>
            <summary className="small">Disconnect</summary>
            <ActionForm action={disconnectCrm} submitLabel="Disconnect Raiser's Edge NXT">
              <p className="small muted">This deletes the sign-in CC holds. Donors, gifts and reports already here stay. To withdraw the app on Blackbaud&rsquo;s side as well, remove it in Raiser&rsquo;s Edge NXT under Control panel › Applications.</p>
            </ActionForm>
          </details>
        </>
      )}
    </section>
  );
}
