"use server";
import { removeDocsOf } from "@/lib/strategist-docs";
import { checkNewPassword, MIN_PASSWORD } from "@/lib/password-rules";
import { auditRaw, ccAudit } from "@/lib/audit";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, hashPassword, newToken, requireSession, requireSuperAdmin, sha256 } from "@/lib/auth";
import { appUrl, emailEnabled, layout, sendEmail } from "@/lib/email";
import type { FormState } from "./actions";

const HOUR = 3_600_000;
const tries = new Map<string, number[]>();

/** Starts a password reset. The answer is the same whether or not the email has an account. */
export async function requestReset(_: FormState, fd: FormData): Promise<FormState> {
  const em = z.string().trim().toLowerCase().email().safeParse(fd.get("email"));
  if (!em.success) return { error: "Enter the email you log in with." };
  if (!emailEnabled()) return { error: "Password reset by email isn't switched on yet. Ask your organization's admin, or contact The Comprehensive Campaign, for a reset link." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const recent = (tries.get(ip) ?? []).filter((t) => now - t < HOUR);
  if (recent.length >= 5) return { error: "Too many reset requests. Try again in an hour." };
  tries.set(ip, [...recent, now]);
  const same = { ok: "If that email has an account, a reset link is on its way. It works for one hour." };
  const user = await db.user.findUnique({ where: { email: em.data } });
  if (!user) return same;
  if ((await db.passwordReset.count({ where: { userId: user.id, createdAt: { gte: new Date(now - HOUR) } } })) >= 3) return same;
  const token = newToken();
  await db.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(now + HOUR) } });
  await sendEmail(user.email, "Reset your password", layout({
    heading: "Reset your password",
    paragraphs: [`Hi ${user.name.split(" ")[0]}, someone asked to reset the password for your Comprehensive Campaign account.`, "The link works for one hour. If you didn't ask for this, you can ignore this email; your password won't change."],
    button: { label: "Choose a new password", url: `${appUrl()}/reset/${token}` },
  }));
  return same;
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const r = z.object({ token: z.string().min(20), password: z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`).max(200) }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form." };
  const reset = await db.passwordReset.findUnique({ where: { tokenHash: sha256(r.data.token) }, include: { user: { include: { memberships: { orderBy: { createdAt: "asc" }, take: 1 } } } } });
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) return { error: "This link has expired or was already used. Ask for a new one." };
  const weak = await checkNewPassword(r.data.password, { email: reset.user.email, name: reset.user.name });
  if (weak) return { error: weak };
  await db.$transaction([
    db.user.update({ where: { id: reset.userId }, data: { passwordHash: await hashPassword(r.data.password) } }),
    db.passwordReset.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: new Date() } }),
    // Sign out everywhere else.
    db.session.deleteMany({ where: { userId: reset.userId } }),
  ]);
  const m = reset.user.memberships[0];
  if (!m) redirect("/login");
  await auditRaw(m.orgId, reset.userId, "password.reset");
  // With two-step sign-in on, the code is still asked for.
  if (await createSession(reset.userId, m.orgId)) redirect("/login/verify");
  redirect("/dashboard");
}

/** CC admins can make a reset link for anyone when email isn't available. */
export async function adminResetLink(_: FormState, fd: FormData): Promise<FormState> {
  const sa = await requireSuperAdmin();
  const user = await db.user.findUnique({ where: { id: String(fd.get("userId")) } });
  if (!user) return { error: "Person not found." };
  const first = await db.membership.findFirst({ where: { userId: user.id }, select: { orgId: true } });
  await ccAudit(sa.user.id, first?.orgId ?? null, "cc.reset_link", user.name);
  const token = newToken();
  await db.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 24 * HOUR) } });
  return { ok: `Reset link for ${user.name}. Send it to them; it works for 24 hours:`, link: `${appUrl()}/reset/${token}` };
}

export async function setDigest(fd: FormData) {
  const s = await requireSession();
  await db.user.update({ where: { id: s.user.id }, data: { emailDigest: fd.get("digest") === "on", notifyFollowUp: fd.get("notifyFollowUp") === "on", notifyEvents: fd.get("notifyEvents") === "on", notifyAssign: fd.get("notifyAssign") === "on", notifyMention: fd.get("notifyMention") === "on", notifyMeeting: fd.get("notifyMeeting") === "on" } });
  revalidatePath("/profile");
}

/**
 * CC super admins: deletes a person's account and personal records on request (a privacy or
 * records request). The institution's records they worked on stay, without their name:
 * prospects become unassigned, contact reports and log entries show "Removed user".
 */
export async function adminDeleteUser(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSuperAdmin();
  const id = String(fd.get("userId") ?? "");
  const u = await db.user.findUnique({ where: { id }, include: { memberships: { select: { orgId: true } } } });
  if (!u) return { error: "Person not found." };
  if (u.id === s.user.id) return { error: "You can't delete your own account here." };
  if (u.isSuperAdmin) return { error: "Remove their CC admin access first." };
  if (String(fd.get("confirm") ?? "").trim().toLowerCase() !== u.email.toLowerCase()) return { error: `Type ${u.email} to confirm.` };
  const owner = await db.membership.findFirst({ where: { userId: id, role: "OWNER" }, include: { org: { select: { name: true } } } });
  if (owner) return { error: `${u.name} owns ${owner.org.name}. Make someone else the owner first.` };
  try {
    await removeDocsOf({ userId: id }).catch(() => 0);
    await db.user.delete({ where: { id } });
  } catch (e) {
    return { error: "Couldn't delete this account: " + (e instanceof Error ? e.message.split("\n").slice(-1)[0] : "unknown error") };
  }
  for (const m of u.memberships) await auditRaw(m.orgId, s.user.id, "member.delete", `Deleted the account of ${u.name} on request`);
  redirect("/admin/people?deleted=1");
}
