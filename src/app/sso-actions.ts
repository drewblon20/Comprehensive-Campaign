"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { newToken } from "@/lib/auth";
import { SSO_STATE, authorizeUrl, domainMatches, domainOf, ssoEnabled } from "@/lib/sso";
import type { FormState } from "./actions";


/** Starts university sign-in for a work email: finds the account by email domain and sends the person to their university's login. */
export async function startSso(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const domain = domainOf(email);
  if (!domain) return { error: "Enter your work email." };
  if (!ssoEnabled()) return { error: "University sign-in isn't set up yet. Log in with your password." };
  const orgs = await db.organization.findMany({ where: { ssoOrgId: { not: null }, features: { has: "SSO" }, emailDomain: { contains: domain } }, select: { ssoOrgId: true, emailDomain: true } });
  const org = orgs.find((o) => domainMatches(o.emailDomain, domain));
  if (!org?.ssoOrgId) return { error: "University sign-in isn't set up for that email. Log in with your password, or ask your administrator." };
  const state = newToken();
  (await cookies()).set(SSO_STATE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
  redirect(authorizeUrl(org.ssoOrgId, state));
}
