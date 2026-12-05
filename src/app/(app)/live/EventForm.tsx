import Link from "next/link";
import { saveEvent } from "../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { DateTimeField } from "@/components/LocalTime";

type E = { id: string; title: string; description: string; startsAt: Date; status: string; access: string; videoUrl: string; goal: number; raised: number };

export function EventForm({ ev }: { ev?: E }) {
  return (
    <ActionForm action={saveEvent} submitLabel={ev ? "Save event" : "Schedule event"} footer={<Link href="/live">Cancel</Link>}>
      {ev && <input type="hidden" name="id" value={ev.id} />}
      <Field name="title" label="Title" defaultValue={ev?.title} wide required />
      <DateTimeField name="startsAt" label="Starts" defaultIso={ev?.startsAt.toISOString()} />
      <Field name="status" label="Status" type="select" defaultValue={ev?.status ?? "SCHEDULED"} options={[["SCHEDULED", "Scheduled"], ["LIVE", "Live now"], ["REPLAY", "Replay"]]} />
      <Field name="access" label="Who can watch" type="select" defaultValue={ev?.access ?? "PUBLIC"} options={[["PUBLIC", "Everyone (public page)"], ["TEAM", "Team only"]]} />
      <Field name="videoUrl" label="Stream or video link" defaultValue={ev?.videoUrl} hint="A YouTube Live, YouTube or Vimeo link. It plays right on the page." />
      <Field name="goal" label="Giving goal ($)" type="number" defaultValue={ev?.goal ?? 0} />
      <Field name="raised" label="Raised so far ($)" type="number" defaultValue={ev?.raised ?? 0} hint="Update it during the event and the giving bar moves." />
      <Field name="description" label="Description" type="textarea" defaultValue={ev?.description} wide />
    </ActionForm>
  );
}
