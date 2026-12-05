import Link from "next/link";
import { saveGift } from "../../actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { SOURCES } from "@/lib/format";
import { toDateInput, todayUTC } from "@/lib/dates";

type G = { id: string; donorName: string; amount: number; kind: string; source: string; priorityId: string | null; date: Date; giftCount: number; notes: string };

export function GiftForm({ gift, priorities }: { gift?: G; priorities: { id: string; name: string }[] }) {
  const g = gift;
  return (
    <ActionForm action={saveGift} submitLabel={g ? "Save changes" : "Record gift"} footer={<Link href="/gifts">Cancel</Link>}>
      {g && <input type="hidden" name="id" value={g.id} />}
      <Field name="donorName" label="Donor" defaultValue={g?.donorName} wide required hint="Use the same spelling each time so repeat gifts add up on the gift chart." />
      <Field name="amount" label="Amount ($)" type="number" defaultValue={g?.amount ?? ""} required />
      <Field name="kind" label="Type" type="select" defaultValue={g?.kind ?? "CASH"} options={[["CASH", "Cash received"], ["PLEDGE", "Pledge (paid over time)"]]} />
      <Field name="priorityId" label="Priority" type="select" defaultValue={g?.priorityId ?? priorities[0]?.id ?? ""} options={[...priorities.map((p) => [p.id, p.name] as [string, string]), ["", "Unrestricted"]]} />
      <Field name="source" label="Came from" type="select" defaultValue={g?.source ?? "Direct ask"} options={[...SOURCES]} />
      <Field name="date" label="Date" type="date" defaultValue={toDateInput(g?.date ?? todayUTC())} required />
      <Field name="giftCount" label="Number of gifts" type="number" defaultValue={g?.giftCount ?? 1} hint="More than 1 when this row groups many gifts, like a giving day total." />
      <Field name="notes" label="Notes" type="textarea" defaultValue={g?.notes} wide />
    </ActionForm>
  );
}
