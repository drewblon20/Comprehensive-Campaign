import Link from "next/link";
import { requestReset } from "../account-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { AuthShell } from "../AuthShell";

export const metadata = { title: "Reset your password" };

export default function Forgot() {
  return (
    <AuthShell title="Reset your password" intro="Enter the email you log in with and we'll send a link to choose a new password.">
      <ActionForm action={requestReset} submitLabel="Send reset link" className="form one" footer={<span className="small"><Link href="/login">Back to log in</Link></span>}>
        <Field name="email" label="Email" type="email" autoComplete="email" required />
      </ActionForm>
    </AuthShell>
  );
}
