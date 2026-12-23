"use server";
// Two-step sign-in: the code after the password, setting it up, recovery codes, turning it off,
// changing a password, signing out other devices, and the organization's rule.
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { completePendingLogin, getPendingLogin, getSession, hashPassword, markStepUp, mfaRequiredFor, requireSession, requireSuperAdmin, sha256, verifyPassword } from "@/lib/auth";
import { newRecoveryCodes, newTotpSecret, verifyTotp } from "@/lib/totp";
import { open, seal } from "@/lib/secretbox";
import { auditRaw, clientNote } from "@/lib/audit";
import { clearFailures, overLimit, recentFailures, recordFailure } from "@/lib/signin-limit";
import { missingPolicies } from "@/lib/policies";
import { checkNewPassword } from "@/lib/password-rules";
import type { FormState } from "./actions";

export type CodesState = { error?: string; ok?: string; codes?: string[] } | undefined;

const hashCode = (userId: string, code: string) => sha256(`${userId}:${code.toLowerCase().replace(/[^a-z0-9]/g, "")}`);

/** Checks a 6-digit authenticator code, or a recovery code (used up once). */
async function checkCode(user: { id: string; totpSecret: string | null; totpLastStep: number | null; recoveryCodes: string[] }, code: string): Promise<"totp" | "recovery" | null> {
  const c = code.trim();
  if (!user.totpSecret) return null;
  if (/^\d{3}\s?\d{3}$/.test(c)) {
    const step = verifyTotp(open(user.totpSecret), c, user.totpLastStep);
    if (step === null) return null;
    await db.user.update({ where: { id: user.id }, data: { totpLastStep: step } });
    return "totp";
  }
  const h = hashCode(user.id, c);
  if (!user.recoveryCodes.includes(h)) return null;
  await db.user.update({ where: { id: user.id }, data: { recoveryCodes: user.recoveryCodes.filter((x) => x !== h) } });
  return "recovery";
}

export async function verifyLoginCode(_: FormState, fd: FormData): Promise<FormState> {
  const p = await getPendingLogin();
  if (!p) return { error: "That sign-in timed out. Sign in again." };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const fails = await recentFailures(p.user.email, ip);
  if (overLimit(fails.email, fails.ip)) return { error: "Too many attempts. Wait 15 minutes and sign in again." };
  const how = await checkCode(p.user, String(fd.get("code") ?? ""));
  if (!how) {
    await recordFailure(p.user.email, ip);
    await auditRaw(p.orgId, p.userId, "login.code_fail", clientNote(h));
    return { error: "That code didn't work. Check the newest code in your authenticator app, or use a recovery code." };
  }
  await clearFailures(p.user.email);
  await completePendingLogin(p.id);
  await auditRaw(p.orgId, p.userId, how === "recovery" ? "login.recovery" : "login.ok", clientNote(h));
  const m = await db.membership.findUnique({ where: { userId_orgId: { userId: p.userId, orgId: p.orgId } } });
  const owed = await missingPolicies(p.userId, p.orgId, m?.role === "OWNER");
  redirect(owed.all.length ? "/agree" : "/dashboard");
}

/** Signed in (even before two-step setup is done). */
async function who() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/** Makes (or keeps) a not-yet-confirmed secret for the setup screen. Called by the page. */
export async function setupSecret(userId: string): Promise<string> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { totpSecret: true, totpEnabledAt: true } });
  if (u.totpSecret && !u.totpEnabledAt) return open(u.totpSecret);
  const secret = newTotpSecret();
  await db.user.update({ where: { id: userId }, data: { totpSecret: seal(secret), totpEnabledAt: null, totpLastStep: null } });
  return secret;
}

async function issueCodes(userId: string): Promise<string[]> {
  const codes = newRecoveryCodes();
  await db.user.update({ where: { id: userId }, data: { recoveryCodes: codes.map((c) => hashCode(userId, c)) } });
  return codes;
}

export async function confirmSetup(_: CodesState, fd: FormData): Promise<CodesState> {
  const s = await who();
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  if (u.totpEnabledAt) return { error: "Two-step sign-in is already on." };
  if (!u.totpSecret) return { error: "Reload the page to get a new code to scan." };
  const step = verifyTotp(open(u.totpSecret), String(fd.get("code") ?? ""));
  if (step === null) return { error: "That code didn't match. Enter the 6-digit code your app shows now." };
  await db.user.update({ where: { id: u.id }, data: { totpEnabledAt: new Date(), totpLastStep: step } });
  const codes = await issueCodes(u.id);
  await auditRaw(s.org.id, u.id, "mfa.on", clientNote(await headers()));
  return { ok: "Two-step sign-in is on.", codes };
}

export async function regenerateCodes(_: CodesState, fd: FormData): Promise<CodesState> {
  const s = await requireSession();
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  if (!u.totpEnabledAt) return { error: "Turn on two-step sign-in first." };
  if ((await checkCode(u, String(fd.get("code") ?? ""))) !== "totp") return { error: "Enter the current 6-digit code from your authenticator app." };
  const codes = await issueCodes(u.id);
  await auditRaw(s.org.id, u.id, "mfa.codes");
  return { ok: "New recovery codes are ready. The old ones no longer work.", codes };
}

export async function turnOffMfa(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  const m = await db.membership.findUnique({ where: { userId_orgId: { userId: u.id, orgId: s.org.id } } });
  const org = await db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { mfaRequired: true } });
  if (mfaRequiredFor({ isSuperAdmin: u.isSuperAdmin, totpEnabledAt: null }, org.mfaRequired, m?.role ?? "STAFF")) return { error: "Your organization requires two-step sign-in, so it can't be turned off." };
  if (!(await checkCode(u, String(fd.get("code") ?? "")))) return { error: "Enter the current 6-digit code, or a recovery code." };
  await db.user.update({ where: { id: u.id }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: [] } });
  await auditRaw(s.org.id, u.id, "mfa.off", clientNote(await headers()));
  redirect("/profile/security?off=1");
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  if (!(await verifyPassword(String(fd.get("current") ?? ""), u.passwordHash))) return { error: "Your current password isn't right." };
  const next = String(fd.get("password") ?? "");
  const weak = await checkNewPassword(next, { email: u.email, name: u.name });
  if (weak) return { error: weak };
  const token = (await cookies()).get("cc_session")?.value;
  await db.$transaction([
    db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(next) } }),
    // Sign out every other device.
    db.session.deleteMany({ where: { userId: u.id, ...(token ? { NOT: { id: sha256(token) } } : {}) } }),
  ]);
  await auditRaw(s.org.id, u.id, "password.change", clientNote(await headers()));
  return { ok: "Password changed. You've been signed out on your other devices." };
}

export async function signOutOthers(): Promise<void> {
  const s = await requireSession();
  const token = (await cookies()).get("cc_session")?.value;
  await db.session.deleteMany({ where: { userId: s.user.id, ...(token ? { NOT: { id: sha256(token) } } : {}) } });
  await auditRaw(s.org.id, s.user.id, "logout", "Signed out other devices");
  revalidatePath("/profile/security");
}

export async function setOrgMfaRule(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession((r) => r === "OWNER" || r === "ADMIN");
  const rule = String(fd.get("rule"));
  if (!["none", "admins", "all"].includes(rule)) return { error: "Choose who must use it." };
  await db.organization.update({ where: { id: s.org.id }, data: { mfaRequired: rule } });
  await auditRaw(s.org.id, s.user.id, "mfa.rule", rule);
  revalidatePath("/settings");
  const n = rule === "none" ? 0 : await db.membership.count({ where: { orgId: s.org.id, user: { totpEnabledAt: null }, ...(rule === "admins" ? { role: { in: ["OWNER", "ADMIN"] } } : {}) } });
  return { ok: rule === "none" ? "Two-step sign-in is optional for everyone." : `Saved. ${n ? `${n} ${n === 1 ? "person" : "people"} will be asked to set it up the next time they use the app.` : "Everyone it applies to already uses it."}` };
}

/** CC super admin: clears someone's two-step sign-in when they've lost their phone and codes. */
export async function adminResetMfa(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSuperAdmin();
  const id = String(fd.get("userId"));
  const u = await db.user.findUnique({ where: { id }, include: { memberships: { take: 1 } } });
  if (!u) return { error: "Person not found." };
  await db.$transaction([
    db.user.update({ where: { id }, data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: [] } }),
    db.session.deleteMany({ where: { userId: id } }),
  ]);
  if (u.memberships[0]) await auditRaw(u.memberships[0].orgId, s.user.id, "mfa.off", `CC admin reset two-step sign-in for ${u.name}`);
  return { ok: `${u.name}'s two-step sign-in is cleared. They'll set it up again at their next sign-in if it's required.` };
}

/** Re-checks the password, and the two-step code when it's on, before a sensitive action. */
export async function confirmIdentity(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const fails = await recentFailures(u.email, ip);
  if (overLimit(fails.email, fails.ip)) return { error: "Too many attempts. Wait 15 minutes and try again." };
  const okPw = await verifyPassword(String(fd.get("password") ?? ""), u.passwordHash);
  const okCode = !u.totpEnabledAt || (okPw && (await checkCode(u, String(fd.get("code") ?? ""))) !== null);
  if (!okPw || !okCode) {
    await recordFailure(u.email, ip);
    await auditRaw(s.org.id, u.id, "stepup.fail", clientNote(h));
    return { error: u.totpEnabledAt ? "That password or code isn't right." : "That password isn't right." };
  }
  await clearFailures(u.email);
  await markStepUp();
  await auditRaw(s.org.id, u.id, "stepup.ok", clientNote(h));
  const next = String(fd.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/settings/data?unlocked=1");
}
