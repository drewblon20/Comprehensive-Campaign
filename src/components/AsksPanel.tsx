// The donor's asks: every solicitation, open or decided, with its history and a button to rehearse it.
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { deleteAsk, saveAsk, setAskStatus } from "@/app/ask-actions";
import { formatDate } from "@/lib/dates";
import { moneyFull } from "@/lib/format";
import { ASK_LABEL, ASK_SHORT, ASK_STATUSES, decisionState, isOpen, VEHICLE_LABEL, VEHICLES, type AskStatus } from "@/lib/asks";

export type AskRow = {
  id: string; amount: number; purpose: string; vehicle: string; status: AskStatus; presentedOn: Date | null; decisionBy: Date | null; decidedOn: Date | null;
  committed: number | null; objections: string; nextStep: string; outcomeNote: string; solicitorName: string; externalId: string | null; crm: string; crmStage: string; sentAt: Date | null; sendPending: boolean; sendError: string;
  priorityId: string | null; priority: string | null;
  events: { id: string; to: AskStatus; from: AskStatus | null; note: string; userName: string; at: Date }[];
};

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

/** An ask from the CRM is managed there; one CC sent to the CRM is still edited here. */
/** How the CRM is named to people ("Salesforce NPSP" is the internal source label, whatever the org runs). */
const crmName = (c: string) => c.replace(/ NPSP$/, "");
const managed = (a: { externalId: string | null; sentAt: Date | null }) => !!a.externalId && !a.sentAt;

export function AsksPanel({ prospectId, name, asks, priorities, today, canPractice, sendTo = null }: { prospectId: string; name: string; asks: AskRow[]; priorities: { id: string; name: string }[]; today: Date; canPractice: boolean; sendTo?: string | null }) {
  const open = asks.filter((a) => isOpen(a.status));
  const done = asks.filter((a) => !isOpen(a.status));
  const prOpts: [string, string][] = [["", "No campaign priority"], ...priorities.map((p) => [p.id, p.name] as [string, string])];
  return (
    <section className="panel asks" id="asks" aria-labelledby="ak">
      <div className="vh">
        <h2 id="ak">Asks</h2>
        <span className="small muted">{asks.length ? `${open.length} open, ${done.length} decided` : "Each solicitation: amount, purpose, decision and outcome"}</span>
      </div>
      {!asks.length && <p className="muted">No asks recorded yet. Add one when you start preparing a proposal for {name}, even before you make it: you can rehearse it here first.</p>}
      <ul className="asklist">
        {[...open, ...done].map((a) => {
          const due = decisionState(a, today);
          return (
            <li key={a.id} className={"ask " + a.status.toLowerCase()}>
              <div className="ask-head">
                <b>{moneyFull(a.amount)}</b>
                <span>{a.purpose}</span>
                <span className={"tag" + (a.status === "PRESENTED" ? " hot" : a.status === "ACCEPTED" ? " ok" : "")}>{ASK_SHORT[a.status]}</span>
                {due === "late" && <span className="late small">Decision was due {formatDate(a.decisionBy!)}</span>}
                {due === "soon" && <span className="nm urgent small">Decision due {formatDate(a.decisionBy!)}</span>}
              </div>
              <p className="small muted">
                {[a.vehicle && VEHICLE_LABEL[a.vehicle], a.priority, a.solicitorName && `Solicitor: ${a.solicitorName}`, a.presentedOn && `Presented ${formatDate(a.presentedOn)}`, isOpen(a.status) && a.decisionBy && due === "" && `Decision expected ${formatDate(a.decisionBy)}`, a.decidedOn && `Decided ${formatDate(a.decidedOn)}`, a.status === "ACCEPTED" && a.committed && `Committed ${moneyFull(a.committed)}`, managed(a) && `From ${crmName(a.crm)}${a.crmStage ? ` (${a.crmStage})` : ""}`, a.sentAt && `In ${crmName(a.crm)}${a.crmStage ? ` (${a.crmStage})` : ""}${a.sendPending ? ": changes go at the next sync" : ""}`, sendTo && !a.externalId && !a.sendError && `Goes to ${sendTo} at the next sync`].filter(Boolean).join(" · ")}
              </p>
              {a.sendError && <p className="msg warn small">{crmName(a.crm) || "Salesforce"} didn&rsquo;t accept this ask: {a.sendError}. Edit the ask to try again at the next sync, or ask your Salesforce administrator which field the org requires.</p>}
              {a.objections && <p className="small"><b>Objections:</b> {a.objections}</p>}
              {a.nextStep && isOpen(a.status) && <p className="small"><b>Next step:</b> {a.nextStep}</p>}
              {a.outcomeNote && <p className="small"><b>Outcome:</b> {a.outcomeNote}</p>}
              <div className="ask-acts">
                {isOpen(a.status) && canPractice && <Link href={`/pipeline/${prospectId}/rehearse?ask=${a.id}`} className="btn sm">Rehearse this ask</Link>}
                <details className="inline-d">
                  <summary className="btn ghost sm">{managed(a) ? "Notes" : "Update"}</summary>
                  <div className="ask-edit">
                    {!managed(a) && (
                      <ActionForm action={setAskStatus} submitLabel="Save the status" className="form">
                        <input type="hidden" name="id" value={a.id} />
                        <Field id={`to_${a.id}`} name="to" label="Status" type="select" defaultValue={a.status} options={ASK_STATUSES.map((s) => [s, ASK_LABEL[s]])} />
                        <Field id={`cm_${a.id}`} name="committed" label="Committed, if accepted" defaultValue={a.committed ?? ""} hint="Leave blank if it's the full amount asked." />
                        <Field id={`nt_${a.id}`} name="note" label="Why, or what happened" defaultValue="" wide />
                      </ActionForm>
                    )}
                    {managed(a) && <p className="small muted">Amount, stage and dates are managed in {crmName(a.crm)} and update here on each sync. Your notes stay here.</p>}
                    <ActionForm action={saveAsk} submitLabel="Save the details" className="form">
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="prospectId" value={prospectId} />
                      {managed(a) ? <><input type="hidden" name="amount" value={a.amount} /><input type="hidden" name="purpose" value={a.purpose} /></> : <>
                        <Field id={`am_${a.id}`} name="amount" label="Amount" defaultValue={a.amount} required />
                        <Field id={`pu_${a.id}`} name="purpose" label="For" defaultValue={a.purpose} required />
                        <Field id={`pr_${a.id}`} name="presentedOn" label="Presented on" type="date" defaultValue={iso(a.presentedOn)} />
                        <Field id={`db_${a.id}`} name="decisionBy" label="Decision expected by" type="date" defaultValue={iso(a.decisionBy)} />
                      </>}
                      <Field id={`ve_${a.id}`} name="vehicle" label="Gift vehicle" type="select" defaultValue={a.vehicle} options={VEHICLES} />
                      <Field id={`pi_${a.id}`} name="priorityId" label="Campaign priority" type="select" defaultValue={a.priorityId ?? ""} options={prOpts} />
                      <Field id={`ob_${a.id}`} name="objections" label="Objections or concerns" type="textarea" defaultValue={a.objections} wide />
                      <Field id={`ns_${a.id}`} name="nextStep" label="Next step" defaultValue={a.nextStep} wide />
                    </ActionForm>
                    {a.events.length > 0 && (
                      <ol className="small ask-hist" aria-label="History">
                        {a.events.map((e) => <li key={e.id}>{formatDate(e.at)}: {e.from ? `${ASK_SHORT[e.from]} → ` : ""}{ASK_SHORT[e.to]}{e.userName ? ` · ${crmName(e.userName)}` : ""}{e.note ? ` · ${e.note.replace(/Salesforce NPSP/g, "Salesforce")}` : ""}</li>)}
                      </ol>
                    )}
                    {a.sentAt && <p className="small muted">This ask is also an opportunity in {crmName(a.crm)}. Amount, purpose, status and dates you change here go to {crmName(a.crm)} at the next sync; notes and objections stay here. To remove it, delete the opportunity in {crmName(a.crm)}.</p>}
                    {!a.externalId && <form action={deleteAsk}><input type="hidden" name="id" value={a.id} /><button className="linkbtn small">Delete this ask</button></form>}
                  </div>
                </details>
              </div>
            </li>
          );
        })}
      </ul>
      <details className="addreport" id="newask">
        <summary className="btn ghost sm">+ Add an ask</summary>
        <ActionForm action={saveAsk} submitLabel="Add the ask" className="form" resetOnOk>
          <input type="hidden" name="prospectId" value={prospectId} />
          <Field id="na_amount" name="amount" label="Amount" required />
          <Field id="na_purpose" name="purpose" label="For (what it would fund)" required />
          <Field id="na_status" name="status" label="Status" type="select" defaultValue="PLANNED" options={[["PLANNED", ASK_LABEL.PLANNED], ["PRESENTED", ASK_LABEL.PRESENTED]]} />
          <Field id="na_presented" name="presentedOn" label="Presented on (if asked)" type="date" />
          <Field id="na_decision" name="decisionBy" label="Decision expected by" type="date" />
          <Field id="na_vehicle" name="vehicle" label="Gift vehicle" type="select" options={VEHICLES} />
          <Field id="na_priority" name="priorityId" label="Campaign priority" type="select" options={prOpts} />
          <Field id="na_obj" name="objections" label="Objections you expect" type="textarea" wide />
          <Field id="na_next" name="nextStep" label="Next step" wide />
        </ActionForm>
        <p className="small muted">Marking an ask as made moves {name} to the Asked stage if they were earlier. A decline doesn&rsquo;t change the stage.</p>
      </details>
    </section>
  );
}
