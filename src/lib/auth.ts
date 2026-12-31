import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { orgContent } from "./content-server";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import type { Level, Role } from "@prisma/client";
import { orgFeatures, type Feature } from "./features";
import { db } from "./db";
import { pausedFeatures } from "./settings";

const COOKIE = "cc_session";
/** Longest a sign-in lasts, however active the person is. */
export const SESSION_DAYS = 14;
/** Signed out after this long without using the app: shorter for CC super admins. */
export const IDLE_MINUTES = { superAdmin: 30, everyone: 8 * 60 };
/** Time allowed to enter the two-step code after the password. */
const PENDING_MINUTES = 10;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

/** Starts a sign-in. When the person uses two-step sign-in, it waits for their code first (see /login/verify). Returns true when a code is owed. */
export async function createSession(userId: string, orgId: string): Promise<boolean> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { totpEnabledAt: true } });
  const pending = Boolean(u?.totpEnabledAt);
  const token = newToken();
  const expiresAt = new Date(Date.now() + (pending ? PENDING_MINUTES * 60_000 : SESSION_DAYS * 86_400_000));
  await db.session.create({ data: { id: sha256(token), userId, orgId, expiresAt, mfaPending: pending } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return pending;
}

/** The sign-in waiting for a two-step code, if any. */
export async function getPendingLogin() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!s || !s.mfaPending || s.expiresAt < new Date()) return null;
  return s;
}

/** The code was right: the waiting sign-in becomes a full one. */
export async function completePendingLogin(sessionId: string) {
  const token = (await cookies()).get(COOKIE)?.value;
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.update({ where: { id: sessionId }, data: { mfaPending: false, expiresAt, lastSeenAt: new Date() } });
  if (token) (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: expiresAt });
}

/** Whether this person must turn on two-step sign-in before using the app. */
export function mfaRequiredFor(user: { isSuperAdmin: boolean; totpEnabledAt: Date | null }, orgRule: string, role: Role): boolean {
  if (user.totpEnabledAt) return false;
  if (user.isSuperAdmin) return true;
  return orgRule === "all" || (orgRule === "admins" && (role === "OWNER" || role === "ADMIN"));
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(COOKIE);
}

export type SessionInfo = {
  user: { id: string; name: string; email: string; superAdmin: boolean };
  org: { id: string; name: string; plan: "STARTER" | "PRO" | "CAMPAIGN"; isPlatform: boolean; features: Feature[]; content: string[] };
  role: Role;
  /** Two-step sign-in is required for them and not set up yet: the app sends them to /mfa/setup. */
  mfaSetupNeeded: boolean;
  /** Who the person is as an asker (OFFICER, FACULTY, ATHLETICS, BOARD). */
  audience: string;
  /** Approved access level (what the person can see). */
  level: Level;
  team: string;
  /** Advancement tier, 1 (support) to 8 (cabinet), as approved by admins */
  tier: number;
  profileDone: boolean;
};

/** The signed-in user, their organization and role, or null. Cached per request. */
export const getSession = cache(async (): Promise<SessionInfo | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({
    where: { id: sha256(token) },
    include: { user: true, org: true },
  });
  if (!s || s.expiresAt < new Date() || s.mfaPending) return null;
  const idle = (s.user.isSuperAdmin ? IDLE_MINUTES.superAdmin : IDLE_MINUTES.everyone) * 60_000;
  const since = Date.now() - s.lastSeenAt.getTime();
  if (since > idle) {
    await db.session.delete({ where: { id: s.id } }).catch(() => undefined);
    return null;
  }
  // Record activity at most every two minutes, so page loads don't each write to the database.
  if (since > 120_000) await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
  const m = await db.membership.findUnique({ where: { userId_orgId: { userId: s.userId, orgId: s.orgId } } });
  if (!m) return null;
  if (s.org.suspendedAt && !s.user.isSuperAdmin) return null;
  const paused = await pausedFeatures();
  return {
    user: { id: s.user.id, name: s.user.name, email: s.user.email, superAdmin: s.user.isSuperAdmin },
    org: { id: s.org.id, name: s.org.name, plan: s.org.plan, isPlatform: s.org.isPlatform, features: orgFeatures(s.org).filter((f) => !paused.includes(f)), content: [...orgContent(s.org)] },
    role: m.role,
    mfaSetupNeeded: mfaRequiredFor(s.user, s.org.mfaRequired, m.role),
    audience: m.audience,
    level: m.level,
    team: m.team,
    tier: m.tier,
    profileDone: !!m.profileDoneAt,
  };
});

/** For pages and actions: redirects to login if signed out, or home if the role is not allowed. */
export async function requireSession(allowed?: (r: Role) => boolean): Promise<SessionInfo> {
  const s = await getSession();
  if (!s) redirect((await getPendingLogin()) ? "/login/verify" : "/login");
  if (s.mfaSetupNeeded) redirect("/mfa/setup");
  if (allowed && !allowed(s.role)) redirect("/dashboard");
  return s;
}

/** Like requireSession, and also requires a feature to be switched on for the organization. */
export async function requireFeature(feature: Feature, allowed?: (r: Role) => boolean): Promise<SessionInfo> {
  const s = await requireSession(allowed);
  if (!s.org.features.includes(feature)) redirect("/dashboard?off=" + feature);
  return s;
}

/** CC super admins only. */
export async function requireSuperAdmin(): Promise<SessionInfo> {
  const s = await getSession();
  if (!s) redirect((await getPendingLogin()) ? "/login/verify" : "/login");
  if (s.mfaSetupNeeded) redirect("/mfa/setup");
  if (!s.user.superAdmin) redirect("/dashboard");
  return s;
}

/** For API routes: like getSession, but refuses anyone who still owes two-step setup. */
export async function getApiSession(): Promise<SessionInfo | null> {
  const s = await getSession();
  return s && !s.mfaSetupNeeded ? s : null;
}

/** How long a password re-check unlocks sensitive actions such as data downloads. */
export const STEP_UP_MINUTES = 10;

async function currentSessionRow() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return db.session.findUnique({ where: { id: sha256(token) } });
}

/** True when the person re-entered their password (and code) in the last few minutes. */
export async function recentStepUp(): Promise<boolean> {
  const s = await currentSessionRow();
  return Boolean(s?.stepUpAt && Date.now() - s.stepUpAt.getTime() < STEP_UP_MINUTES * 60_000);
}

export async function markStepUp() {
  const s = await currentSessionRow();
  if (s) await db.session.update({ where: { id: s.id }, data: { stepUpAt: new Date() } });
}
