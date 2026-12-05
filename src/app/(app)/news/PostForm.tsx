import Link from "next/link";
import { savePost } from "../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { POST_KINDS, POST_KIND_LABEL } from "@/lib/format";

type P = { id: string; kind: string; title: string; body: string; status: string };

export function PostForm({ post, kind }: { post?: P; kind?: string }) {
  const kinds = POST_KINDS.filter((k) => k !== "UPDATE").map((k) => [k, POST_KIND_LABEL[k]] as [string, string]);
  return (
    <ActionForm action={savePost} submitLabel={post ? "Save" : "Save post"} footer={<Link href="/news">Cancel</Link>}>
      {post && <input type="hidden" name="id" value={post.id} />}
      <Field name="title" label="Title" defaultValue={post?.title} wide required />
      <Field name="kind" label="Type" type="select" defaultValue={post?.kind ?? kind ?? "NEWS"} options={kinds} />
      <Field name="status" label="Status" type="select" defaultValue={post?.status ?? "DRAFT"} options={[["DRAFT", "Draft (team only)"], ["PUBLISHED", "Published (on your public page)"]]} />
      <label className="field wide" htmlFor="f_body">
        <span>Text</span>
        <textarea id="f_body" name="body" rows={16} defaultValue={post?.body ?? ""} />
        <small className="muted">Separate paragraphs with a blank line.</small>
      </label>
    </ActionForm>
  );
}
