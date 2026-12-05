import Link from "next/link";
import { saveEvent } from "../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { DateTimeField } from "@/components/LocalTime";
import { FORMAT_HINT, FORMAT_LABEL } from "@/lib/events";

type E = {
  id: string; title: string; description: string; startsAt: Date; status: string; access: string; videoUrl: string; goal: number; raised: number;
  format: keyof typeof FORMAT_LABEL; audience: string; presenters: string; durationMinutes: number; registration: boolean; capacity: number | null; forLeadership: boolean;
};

export function EventForm({ ev, platform = false }: { ev?: E; platform?: boolean }) {
  return (
    <ActionForm action={saveEvent} submitLabel={ev ? "Save event" : "Schedule event"} footer={<Link href="/live">Cancel</Link>}>
      {ev && <input type="hidden" name="id" value={ev.id} />}
      <h2>The event</h2>
      <Field name="title" label="Title" defaultValue={ev?.title} wide required />
      <Field name="description" label="Description" type="textarea" defaultValue={ev?.description} wide />
      <Field name="format" label="Type of event" type="select" defaultValue={ev?.format ?? "WEBINAR"} options={Object.entries(FORMAT_LABEL).map(([k, v]): [string, string] => [k, `${v}: ${FORMAT_HINT[k as keyof typeof FORMAT_HINT]}`])} />
      <Field name="audience" label="Who it's most meant for" defaultValue={ev?.audience} hint="For example: major gift officers and their directors" />
      <label className="field wide" htmlFor="f_presenters">
        <span>Presenters</span>
        <textarea id="f_presenters" name="presenters" rows={3} defaultValue={ev?.presenters} placeholder={"One per line, name then role:\nDana Ortiz, Vice President for Advancement"} />
      </label>
      <h2>When and where</h2>
      <DateTimeField name="startsAt" label="Starts" defaultIso={ev?.startsAt.toISOString()} />
      <Field name="durationMinutes" label="Length (minutes)" type="number" defaultValue={ev?.durationMinutes ?? 60} />
      <Field name="status" label="Status" type="select" defaultValue={ev?.status ?? "SCHEDULED"} options={[["SCHEDULED", "Scheduled"], ["LIVE", "Live now"], ["REPLAY", "Replay"]]} />
      <Field name="access" label="Who can watch" type="select" defaultValue={ev?.access ?? "PUBLIC"} options={platform ? [["PUBLIC", "Every organization"], ["TEAM", "CC team only"]] : [["PUBLIC", "Everyone (public page)"], ["TEAM", "Team only"]]} />
      <Field name="videoUrl" label="Stream or video link" defaultValue={ev?.videoUrl} wide hint="A YouTube Live, YouTube or Vimeo link. It plays right on the page." />
      <h2>Registration</h2>
      <label className="check wide">
        <input type="checkbox" name="registration" defaultChecked={ev?.registration ?? true} />
        <span><b>Ask people to register.</b> You&rsquo;ll see who&rsquo;s coming, and they get it on their list.</span>
      </label>
      <Field name="capacity" label="Spots available" type="number" defaultValue={ev?.capacity ?? ""} hint="Leave empty for no limit." />
      {platform && (
        <label className="check wide">
          <input type="checkbox" name="forLeadership" defaultChecked={ev?.forLeadership} />
          <span><b>Leadership briefing.</b> Only executives see it, on their Leadership page.</span>
        </label>
      )}
      <h2>Giving bar</h2>
      <Field name="goal" label="Giving goal ($)" type="number" defaultValue={ev?.goal ?? 0} />
      <Field name="raised" label="Raised so far ($)" type="number" defaultValue={ev?.raised ?? 0} hint="Update it during the event and the giving bar moves." />
    </ActionForm>
  );
}
