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
const SESSION_DAYS = 30;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function createSession(userId: string, orgId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { id: sha256(token), userId, orgId, expiresAt } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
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
  /** Who the person is as an asker (OFFICER, FACULTY, ATHLETICS, BOARD). */
  audience: string;
  /** Approved access level (what the person can see). */
  level: Level;
  team: string;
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
  if (!s || s.expiresAt < new Date()) return null;
  const m = await db.membership.findUnique({ where: { userId_orgId: { userId: s.userId, orgId: s.orgId } } });
  if (!m) return null;
  if (s.org.suspendedAt && !s.user.isSuperAdmin) return null;
  const paused = await pausedFeatures();
  return {
    user: { id: s.user.id, name: s.user.name, email: s.user.email, superAdmin: s.user.isSuperAdmin },
    org: { id: s.org.id, name: s.org.name, plan: s.org.plan, isPlatform: s.org.isPlatform, features: orgFeatures(s.org).filter((f) => !paused.includes(f)), content: [...orgContent(s.org)] },
    role: m.role,
    audience: m.audience,
    level: m.level,
    team: m.team,
    profileDone: !!m.profileDoneAt,
  };
});

/** For pages and actions: redirects to login if signed out, or home if the role is not allowed. */
export async function requireSession(allowed?: (r: Role) => boolean): Promise<SessionInfo> {
  const s = await getSession();
  if (!s) redirect("/login");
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
  if (!s) redirect("/login");
  if (!s.user.superAdmin) redirect("/dashboard");
  return s;
}
