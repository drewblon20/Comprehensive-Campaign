import Link from "next/link";
import { saveProspect } from "../../actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { STAGES, STAGE_LABEL } from "@/lib/format";
import { toDateInput, todayUTC } from "@/lib/dates";

type P = { id: string; name: string; stage: string; ask: number; priorityId: string | null; ownerId: string | null; lastContact: Date | null; notes: string };

export function ProspectForm({
  prospect,
  priorities,
  members,
  staff,
}: {
  prospect?: P;
  priorities: { id: string; name: string }[];
  members: { id: string; name: string }[];
  staff: boolean;
}) {
  const p = prospect;
  return (
    <ActionForm action={saveProspect} submitLabel={p ? "Save changes" : "Add prospect"} footer={<Link href="/pipeline">Cancel</Link>}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field name="name" label="Name" defaultValue={p?.name} wide required />
      <Field name="stage" label="Stage" type="select" defaultValue={p?.stage ?? "IDENTIFIED"} options={STAGES.map((s) => [s, STAGE_LABEL[s]] as [string, string])} />
      <Field name="ask" label="Ask amount ($)" type="number" defaultValue={p?.ask ?? ""} required />
      <Field name="priorityId" label="Priority" type="select" defaultValue={p?.priorityId ?? ""} options={[["", "Not set"], ...priorities.map((x) => [x.id, x.name] as [string, string])]} />
      {staff ? (
        <Field name="ownerId" label="Relationship owner" type="select" defaultValue={p?.ownerId ?? ""} options={[["", "Unassigned"], ...members.map((m) => [m.id, m.name] as [string, string])]} />
      ) : (
        <p className="muted small" style={{ gridColumn: "auto", alignSelf: "end" }}>Prospects you add are assigned to you.</p>
      )}
      <Field name="lastContact" label="Last contact" type="date" defaultValue={toDateInput(p ? p.lastContact : todayUTC())} />
      <Field name="notes" label="Notes" type="textarea" defaultValue={p?.notes} wide />
    </ActionForm>
  );
}
