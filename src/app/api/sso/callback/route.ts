import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { createSession, hashPassword, newToken } from "@/lib/auth";
import { profileFor, ssoEnabled } from "@/lib/sso";
import { SSO_STATE } from "@/lib/sso";

const fail = (req: NextRequest, why: string) => NextResponse.redirect(new URL(`/login/sso?error=${why}`, req.url));

/** Back from the university's login: check the state, get the profile, then sign in an existing member (or accept their invite). */
export async function GET(req: NextRequest) {
  if (!ssoEnabled()) return fail(req, "off");
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get(SSO_STATE)?.value;
  jar.delete(SSO_STATE);
  if (!code || !state || !expected || state !== expected) return fail(req, "expired");
  const p = await profileFor(code);
  if (!p) return fail(req, "failed");
  const org = await db.organization.findFirst({ where: { ssoOrgId: p.organizationId, features: { has: "SSO" } }, select: { id: true } });
  if (!org) return fail(req, "account");
  let user = await db.user.findUnique({ where: { email: p.email }, select: { id: true, memberships: { where: { orgId: org.id }, select: { id: true } } } });
  if (!user?.memberships.length) {
    // Not on the account yet: an open invite lets them join; otherwise their administrator adds them first.
    const invite = await db.invite.findFirst({ where: { orgId: org.id, email: p.email, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
    if (!invite) return fail(req, "notmember");
    const name = [p.firstName, p.lastName].filter(Boolean).join(" ") || p.email.split("@")[0];
    // They sign in with their university, so the password is a long random one nobody knows (reset it to use one).
    const id = user?.id ?? (await db.user.create({ data: { email: p.email, name, passwordHash: await hashPassword(newToken()) } })).id;
    await db.$transaction([
      db.membership.create({ data: { userId: id, orgId: org.id, role: invite.role, level: invite.level, tier: invite.tier, team: invite.team, audience: invite.audience } }),
      db.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } }),
    ]);
    user = { id, memberships: [] };
  }
  await createSession(user.id, org.id);
  return NextResponse.redirect(new URL("/agree?next=%2Fdashboard", req.url));
}
