import Link from "next/link";
import { startSso } from "@/app/sso-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { AuthShell } from "../../AuthShell";

export const metadata = { title: "Sign in with your university" };

const WHY: Record<string, string> = {
  off: "University sign-in isn't set up yet. Log in with your password.",
  expired: "That sign-in took too long or was already used. Try again.",
  failed: "Your university's login didn't confirm who you are. Try again, or log in with your password.",
  account: "Your university's login isn't connected to an account here.",
  notmember: "You're not on your organization's account yet. Ask your administrator to invite you, then sign in again.",
};

export default async function SsoLogin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <AuthShell title="Sign in with your university" intro="Use your work email and we'll send you to your university's own login.">
      {error && WHY[error] && <p className="msg err" role="alert">{WHY[error]}</p>}
      <ActionForm action={startSso} submitLabel="Continue" className="form one" footer={<span className="small"><Link href="/login">Log in with a password instead</Link></span>}>
        <Field name="email" label="Work email" type="email" autoComplete="email" required />
      </ActionForm>
    </AuthShell>
  );
}
