import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { otpauthUrl } from "@/lib/totp";
import { confirmSetup, setupSecret } from "../../mfa-actions";
import { CodeForm } from "@/components/MfaForms";
import { AuthShell } from "../../AuthShell";

export const metadata = { title: "Set up two-step sign-in" };
export const dynamic = "force-dynamic";

export default async function MfaSetup() {
  const s = await getSession();
  if (!s) redirect("/login");
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id }, select: { totpEnabledAt: true, email: true } });
  if (u.totpEnabledAt) redirect("/profile/security");
  const secret = await setupSecret(s.user.id);
  const qr = await QRCode.toDataURL(otpauthUrl(secret, u.email), { margin: 1, width: 220, errorCorrectionLevel: "M" });
  const grouped = secret.match(/.{1,4}/g)!.join(" ");
  return (
    <AuthShell
      title="Set up two-step sign-in"
      intro={s.mfaSetupNeeded ? "Your organization asks everyone in your role to use a code from your phone as well as your password. It takes about a minute." : "Add a code from your phone to your password, so a stolen password isn't enough to get in."}
    >
      <ol className="mfasteps">
        <li>Install an authenticator app if you don&apos;t have one: Google Authenticator, Microsoft Authenticator, 1Password or Authy.</li>
        <li>
          In the app, add an account and scan this code.
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code to scan with your authenticator app" width={220} height={220} className="qr" />
          <span className="small muted keyrow">Can&apos;t scan? Enter this key instead:</span>
          <code className="mfakey">{grouped}</code>
        </li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      <CodeForm action={confirmSetup} label="Turn on two-step sign-in" next="/dashboard" hint="The code changes every 30 seconds." />
      {!s.mfaSetupNeeded && <p className="small" style={{ marginTop: 16 }}><Link href="/profile/security">Not now</Link></p>}
    </AuthShell>
  );
}
