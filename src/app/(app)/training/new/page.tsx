import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { canEditCampaignData } from "@/lib/permissions";
import { saveCourse } from "../../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";

export const metadata = { title: "New course" };

export default async function NewCourse() {
  await requireFeature("TRAINING", canEditCampaignData);
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><div><h1>New course</h1><p className="muted">Name the course, then add lessons on the next screen.</p></div></div>
        <div className="panel">
          <ActionForm action={saveCourse} submitLabel="Create course" className="form one" footer={<Link href="/training">Cancel</Link>}>
            <Field name="title" label="Course title" required />
            <Field name="description" label="What it covers" type="textarea" />
          </ActionForm>
        </div>
      </div>
    </main>
  );
}
