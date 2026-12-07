import "server-only";
import { db } from "./db";

/** Recorded with each acceptance. People agree once, the first time they ever sign in; later versions don't ask again. */
export const POLICY_VERSION = "2026-12-12";

export const USER_POLICIES = [
  { doc: "TERMS", title: "Terms of Service", href: "/terms", gist: "How your organization and you may use the platform, AI outputs are starting points, and our limits of liability." },
  { doc: "PRIVACY", title: "Privacy Policy", href: "/privacy", gist: "What we collect about you and your donors, who processes it, how long we keep it and your rights." },
  { doc: "AUP", title: "Acceptable Use Policy", href: "/acceptable-use", gist: "Ethical prospect research, no sensitive personal data, respectful community conduct, no misuse of AI." },
  { doc: "SECURITY", title: "Security and Data Handling", href: "/security", gist: "Your duties: protect your password, use the platform only for your organization, report incidents within 24 hours." },
] as const;

export const ORG_POLICIES = [
  { doc: "DPA", title: "Data Processing Agreement", href: "/dpa", gist: "On behalf of your organization: CC processes your donor data only on your instructions, with the safeguards and subprocessors listed." },
] as const;

export type PolicyDoc = (typeof USER_POLICIES)[number]["doc"] | (typeof ORG_POLICIES)[number]["doc"];

/** Policies this person still has to agree to (owners also accept the DPA for their organization). */
export async function missingPolicies(userId: string, orgId: string, isOwner: boolean) {
  const rows = await db.policyAcceptance.findMany({ where: { OR: [{ userId }, { orgId, doc: "DPA" }] }, select: { doc: true, userId: true, orgId: true } });
  const mine = new Set(rows.filter((r) => r.userId === userId && r.doc !== "DPA").map((r) => r.doc));
  const orgDpa = rows.some((r) => r.doc === "DPA" && r.orgId === orgId);
  const user = USER_POLICIES.filter((p) => !mine.has(p.doc));
  const org = isOwner && !orgDpa ? [...ORG_POLICIES] : [];
  return { user, org, all: [...user, ...org] };
}

export { safeNext } from "./safe-next";
