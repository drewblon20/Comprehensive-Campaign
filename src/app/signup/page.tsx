import Link from "next/link";
import { redirect } from "next/navigation";
import { signup } from "../actions";
import { getSession } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { AuthShell } from "../AuthShell";

export const metadata = { title: "Start free" };

export default async function SignupPage() {
  if (await getSession()) redirect("/dashboard");
  return (
    <AuthShell title="Start your campaign" intro="Board members and volunteers always join free. You'll set your goal on the next screen.">
      <ActionForm action={signup} submitLabel="Create account" className="form one" footer={<span className="small">By creating an account you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>. Have an account? <Link href="/login">Log in</Link></span>}>
        <Field name="orgName" label="Organization name" autoComplete="organization" required />
        <Field name="name" label="Your name" autoComplete="name" required />
        <Field name="email" label="Work email" type="email" autoComplete="email" required />
        <Field name="password" label="Password" type="password" autoComplete="new-password" hint="At least 12 characters. A short phrase of three or four words works well." required />
      </ActionForm>
    </AuthShell>
  );
}
