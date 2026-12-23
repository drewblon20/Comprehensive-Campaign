import { resetPassword } from "../../account-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { AuthShell } from "../../AuthShell";

export const metadata = { title: "Choose a new password" };

export default async function Reset({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthShell title="Choose a new password" intro="At least 12 characters; a short phrase works well. You'll be signed in, and signed out everywhere else.">
      <ActionForm action={resetPassword} submitLabel="Save password" className="form one">
        <input type="hidden" name="token" value={token} />
        <Field name="password" label="New password" type="password" autoComplete="new-password" required />
      </ActionForm>
    </AuthShell>
  );
}
