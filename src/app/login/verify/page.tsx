import Link from "next/link";
import { redirect } from "next/navigation";
import { getPendingLogin, getSession } from "@/lib/auth";
import { verifyLoginCode } from "../../mfa-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { AuthShell } from "../../AuthShell";

export const metadata = { title: "Enter your code" };

export default async function VerifyPage() {
  if (await getSession()) redirect("/dashboard");
  if (!(await getPendingLogin())) redirect("/login");
  return (
    <AuthShell title="Enter your code" intro="Open your authenticator app and enter the 6-digit code for The Comprehensive Campaign.">
      <ActionForm action={verifyLoginCode} submitLabel="Continue" className="form one" footer={<span className="small">Lost your phone? Enter one of your recovery codes instead. · <Link href="/login">Start over</Link></span>}>
        <Field name="code" label="Code" autoComplete="one-time-code" required />
      </ActionForm>
    </AuthShell>
  );
}
