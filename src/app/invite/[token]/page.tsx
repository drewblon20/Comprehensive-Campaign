import { acceptInvite } from "../../actions";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { AuthShell } from "../../AuthShell";

export const metadata = { title: "Join your team" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await db.invite.findUnique({ where: { tokenHash: sha256(token) }, include: { org: true } });
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
    return (
      <AuthShell title="This invite has expired" intro="Invite links work once and expire after 14 days. Ask whoever invited you to send a new one.">
        <a href="/login" className="btn">Go to log in</a>
      </AuthShell>
    );
  }
  const existing = await db.user.findUnique({ where: { email: invite.email }, select: { id: true } });
  return (
    <AuthShell
      title={`Join ${invite.org.name}`}
      intro={`You've been invited as ${ROLE_LABEL[invite.role].toLowerCase()} for ${invite.email}. ${existing ? "Enter your password to accept." : "Set up your account to accept."}`}
    >
      <ActionForm action={acceptInvite} submitLabel="Accept invite" className="form one">
        <input type="hidden" name="token" value={token} />
        {!existing && <Field name="name" label="Your name" autoComplete="name" required />}
        <Field name="password" label={existing ? "Your password" : "Choose a password"} type="password" autoComplete={existing ? "current-password" : "new-password"} hint={existing ? undefined : "At least 10 characters."} required />
      </ActionForm>
    </AuthShell>
  );
}
