import Link from "next/link";
import { saveEpisode } from "../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { toDateInput } from "@/lib/dates";

type E = { id: string; number: number; title: string; guest: string; status: string; releaseDate: Date | null; summary: string; ask: string; priorityId: string | null; audioUrl: string };

export function EpisodeForm({ ep, next, priorities }: { ep?: E; next?: number; priorities: { id: string; name: string }[] }) {
  return (
    <ActionForm action={saveEpisode} submitLabel={ep ? "Save episode" : "Create episode"} footer={<Link href="/podcast">Cancel</Link>}>
      {ep && <input type="hidden" name="id" value={ep.id} />}
      <Field name="title" label="Title" defaultValue={ep?.title} wide required />
      <Field name="number" label="Episode number" type="number" defaultValue={ep?.number ?? next ?? 1} />
      <Field name="guest" label="Guest" defaultValue={ep?.guest} />
      <Field name="status" label="Status" type="select" defaultValue={ep?.status ?? "PLANNED"} options={[["PLANNED", "Planned"], ["RECORDED", "Recorded"], ["PUBLISHED", "Published (public page and RSS)"]]} />
      <Field name="releaseDate" label="Release date" type="date" defaultValue={toDateInput(ep?.releaseDate)} />
      <Field name="priorityId" label="Priority it supports" type="select" defaultValue={ep?.priorityId ?? ""} options={[["", "None"], ...priorities.map((p) => [p.id, p.name] as [string, string])]} />
      <Field name="audioUrl" label="Audio link" defaultValue={ep?.audioUrl} hint="Filled in for you when you record or upload below. Or paste a link to an MP3." />
      <Field name="summary" label="Summary for listeners" type="textarea" defaultValue={ep?.summary} wide />
      <Field name="ask" label="The ask at the end" type="textarea" defaultValue={ep?.ask} wide hint="One clear request, such as funding a student for a year." />
    </ActionForm>
  );
}
