import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "../actions";
import { getSession } from "@/lib/auth";
import { ssoEnabled } from "@/lib/sso";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { AuthShell } from "../AuthShell";

export const metadata = { title: "Log in" };

export default async function LoginPage() {
  if (await getSession()) redirect("/dashboard");
  // The university link shows only once some account is actually connected, not as soon as the keys exist.
  const sso = ssoEnabled() && (await db.organization.count({ where: { ssoOrgId: { not: null }, features: { has: "SSO" } } })) > 0;
  return (
    <AuthShell title="Log in" intro="Welcome back. Pick up where your campaign left off.">
      <ActionForm action={login} submitLabel="Log in" className="form one" footer={<span className="small"><Link href="/forgot">Forgot your password?</Link> · New here? <Link href="/signup">Create an account</Link>{sso && <> · <Link href="/login/sso">Sign in with your university</Link></>}</span>}>
        <Field name="email" label="Email" type="email" autoComplete="email" required />
        <Field name="password" label="Password" type="password" autoComplete="current-password" required />
      </ActionForm>
    </AuthShell>
  );
}
