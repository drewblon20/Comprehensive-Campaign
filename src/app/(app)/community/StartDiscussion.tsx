import { GROUPS } from "@/lib/community";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { startThread } from "../../community-actions";

/** Anyone can open a discussion from the top of Community, and choose where it belongs. */
export function StartDiscussion({ group }: { group?: string }) {
  return (
    <details className="panel startdisc" open={!!group}>
      <summary><b>Start a discussion</b><span className="muted small"> Ask a question, share a win or get advice from fundraisers everywhere</span></summary>
      <ActionForm action={startThread} submitLabel="Post discussion">
        <Field name="title" label="Question or topic" wide required />
        <Field name="body" label="Details" type="textarea" wide required hint="What's the situation, and what would help? Leave out donor names and anything confidential." />
        {group ? (
          <input type="hidden" name="group" value={group} />
        ) : (
          <Field name="group" label="Topic" type="select" defaultValue="major-gifts" options={GROUPS.map((g): [string, string] => [g.slug, g.name])} />
        )}
      </ActionForm>
    </details>
  );
}
