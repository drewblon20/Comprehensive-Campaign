import Link from "next/link";
import { cookies } from "next/headers";
import { requireSession, sha256, mfaRequiredFor, IDLE_MINUTES, SESSION_DAYS } from "@/lib/auth";
import { db } from "@/lib/db";
import { AUDIT_LABEL } from "@/lib/audit";
import { changePassword, regenerateCodes, signOutOthers, turnOffMfa } from "../../../mfa-actions";
import { ActionForm } from "@/components/ActionForm";
import { CodeForm } from "@/components/MfaForms";
import { Field } from "@/components/Field";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Sign-in and security" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ off?: string }> }) {
  const s = await requireSession();
  const { off } = await searchParams;
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id }, select: { totpEnabledAt: true, recoveryCodes: true, isSuperAdmin: true } });
  const org = await db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { mfaRequired: true } });
  const required = mfaRequiredFor({ isSuperAdmin: u.isSuperAdmin, totpEnabledAt: null }, org.mfaRequired, s.role);
  const token = (await cookies()).get("cc_session")?.value;
  const sessions = await db.session.findMany({ where: { userId: s.user.id, mfaPending: false, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } });
  const others = sessions.filter((x) => x.id !== (token ? sha256(token) : ""));
  const recent = await db.auditEvent.findMany({ where: { userId: s.user.id, action: { startsWith: "login" } }, orderBy: { createdAt: "desc" }, take: 8 });
  const idle = u.isSuperAdmin ? `${IDLE_MINUTES.superAdmin} minutes` : `${IDLE_MINUTES.everyone / 60} hours`;
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs"><Link href="/profile">Your profile</Link> /</p>
        <h1>Sign-in and security</h1>
        <p className="muted">You&apos;re signed out after {idle} without activity, and every {SESSION_DAYS} days at most.</p>

        <section className="panel" aria-labelledby="mfa" style={{ marginTop: 20 }}>
          <div className="ph"><h2 id="mfa">Two-step sign-in</h2><span className={"secstat " + (u.totpEnabledAt ? "on" : "off")}>{u.totpEnabledAt ? "On" : "Off"}</span></div>
          {off && !u.totpEnabledAt && <p className="msg ok" role="status">Two-step sign-in is off. Your recovery codes no longer work.</p>}
          {u.totpEnabledAt ? (
            <>
              <p className="small">On since <LocalTime iso={u.totpEnabledAt.toISOString()} />. You have {u.recoveryCodes.length} unused recovery {u.recoveryCodes.length === 1 ? "code" : "codes"}.{required && " Your organization requires it."}</p>
              <details style={{ marginTop: 10 }}>
                <summary>Make new recovery codes</summary>
                <CodeForm action={regenerateCodes} label="Make new codes" hint="Enter the current code from your authenticator app. Your old recovery codes will stop working." />
              </details>
              {!required && (
                <details style={{ marginTop: 10 }}>
                  <summary>Turn off two-step sign-in</summary>
                  <ActionForm action={turnOffMfa} submitLabel="Turn it off" className="form one">
                    <Field name="code" label="Code" autoComplete="one-time-code" hint="The current code from your app, or a recovery code." required />
                  </ActionForm>
                </details>
              )}
            </>
          ) : (
            <>
              <p className="small">Add a code from your phone to your password, so a stolen password isn&apos;t enough to get in. It takes about a minute.</p>
              <p><Link className="btn sm" href="/mfa/setup">Set up two-step sign-in</Link></p>
            </>
          )}
        </section>

        <section className="panel" aria-labelledby="pw" style={{ marginTop: 20 }}>
          <h2 id="pw">Change password</h2>
          <ActionForm action={changePassword} submitLabel="Change password" className="form one" resetOnOk>
            <Field name="current" label="Current password" type="password" autoComplete="current-password" required />
            <Field name="password" label="New password" type="password" autoComplete="new-password" hint="At least 12 characters. A short phrase of three or four words works well. Passwords found in known data breaches aren't allowed." required />
          </ActionForm>
        </section>

        <section className="panel" aria-labelledby="dev" style={{ marginTop: 20 }}>
          <div className="ph"><h2 id="dev">Where you&apos;re signed in</h2></div>
          <p className="small">This device, plus {others.length} other {others.length === 1 ? "sign-in" : "sign-ins"}.</p>
          {others.length > 0 && <form action={signOutOthers}><button className="btn ghost sm" type="submit">Sign out everywhere else</button></form>}
          {recent.length > 0 && (
            <div className="tablewrap" style={{ marginTop: 14 }}>
              <table>
                <thead><tr><th>When</th><th>What</th><th>Browser and address</th></tr></thead>
                <tbody>{recent.map((e) => <tr key={e.id}><td data-l="When" className="small"><LocalTime iso={e.createdAt.toISOString()} /></td><td data-l="What">{AUDIT_LABEL[e.action] ?? e.action}</td><td data-l="Browser" className="small">{e.detail || "–"}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          <p className="small muted" style={{ marginTop: 10 }}>See something you don&apos;t recognize? Change your password and sign out everywhere else.</p>
        </section>
      </div>
    </main>
  );
}
