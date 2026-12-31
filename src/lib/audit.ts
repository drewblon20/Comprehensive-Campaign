import "server-only";
import { db } from "./db";

type Who = { user: { id: string }; org: { id: string } };

export const AUDIT_LABEL: Record<string, string> = {
  "research.view": "Viewed research",
  "research.save": "Saved research",
  "research.ai": "Ran AI research",
  "research.apply": "Applied AI research",
  "research.capacity": "Set capacity from research",
  "export.prospects": "Exported prospects",
  "export.gifts": "Exported gifts",
  "crm.connect": "Connected a CRM",
  "crm.disconnect": "Disconnected a CRM",
  "crm.settings": "Changed the CRM connection",
  "crm.sync": "Synced with the CRM",
  "crm.officers": "Matched CRM users to people",
  "export.reports": "Exported contact reports for the CRM",
  "prospect.brief": "Opened a pre-visit brief",
  "policy.accept": "Agreed to policies",
  "report.save": "Wrote a contact report",
  "ask.create": "Added an ask",
  "ask.save": "Changed an ask",
  "ask.status": "Changed an ask's status",
  "ask.delete": "Deleted an ask",
  "steward.done": "Completed a stewardship step",
  "steward.skip": "Skipped a stewardship step",
  "steward.reopen": "Reopened a stewardship step",
  "steward.plan": "Changed the stewardship plan",
  "portfolio.reassign": "Handed off a portfolio",
  "portfolio.bulk-reassign": "Reassigned selected donors",
  "portfolio.bulk-followup": "Set follow-ups on selected donors",
  "campaign.simulator": "Opened the campaign simulator",
  "campaign.scenario": "Saved a campaign scenario",
  "import.crm": "Imported CRM records",
  "export.org": "Downloaded all organization data",
  "export.log": "Downloaded the access log",
  "stepup.ok": "Confirmed password for a download",
  "stepup.fail": "Wrong password for a download",
  "login.ok": "Signed in",
  "login.fail": "Wrong password",
  "login.code_fail": "Wrong two-step code",
  "login.recovery": "Signed in with a recovery code",
  "logout": "Signed out",
  "mfa.on": "Turned on two-step sign-in",
  "mfa.off": "Turned off two-step sign-in",
  "mfa.codes": "Made new recovery codes",
  "mfa.rule": "Changed who must use two-step sign-in",
  "password.reset": "Reset password",
  "password.change": "Changed password",
  "member.remove": "Removed a person",
  "member.role": "Changed a person's role",
  "member.delete": "Deleted a person's account",
  "cc.features": "CC admin changed features",
  "cc.content": "CC admin changed content",
  "cc.package": "CC admin changed the package",
  "cc.suspend": "CC admin suspended or restored the account",
  "cc.superadmin": "CC admin access changed",
  "cc.person.add": "CC admin added a person",
  "cc.person.update": "CC admin changed a person's access",
  "cc.person.remove": "CC admin removed a person",
  "cc.org.delete": "CC admin deleted an organization",
  "cc.sso": "CC admin changed single sign-on",
  "cc.reset_link": "CC admin made a password reset link",
};

/** Records who looked at or changed sensitive donor information. Never throws. */
export async function audit(s: Who, action: string, target = "", detail = "") {
  await db.auditEvent.create({ data: { orgId: s.org.id, userId: s.user.id, action, target, detail: detail.slice(0, 300) } }).catch(() => undefined);
}

/** Like audit, but at most once an hour per person and record, so page views don't flood the log. */
export async function auditView(s: Who, action: string, target: string, detail = "") {
  const recent = await db.auditEvent.findFirst({ where: { orgId: s.org.id, userId: s.user.id, action, target, createdAt: { gte: new Date(Date.now() - 3_600_000) } }, select: { id: true } }).catch(() => null);
  if (!recent) await audit(s, action, target, detail);
}

/** For events with no full session yet, such as a failed sign-in. Never throws. */
export async function auditRaw(orgId: string, userId: string | null, action: string, detail = "") {
  await db.auditEvent.create({ data: { orgId, userId, action, detail: detail.slice(0, 300) } }).catch(() => undefined);
}

/** The browser's address and a short device description, for sign-in entries. */
export function clientNote(h: Headers): string {
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ua = h.get("user-agent") ?? "";
  const dev = /iphone|ipad/i.test(ua) ? "iPhone/iPad" : /android/i.test(ua) ? "Android" : /mac os/i.test(ua) ? "Mac" : /windows/i.test(ua) ? "Windows" : /linux/i.test(ua) ? "Linux" : "device";
  const br = /edg\//i.test(ua) ? "Edge" : /chrome\//i.test(ua) ? "Chrome" : /firefox\//i.test(ua) ? "Firefox" : /safari\//i.test(ua) ? "Safari" : "browser";
  return `${br} on ${dev}, ${ip}`;
}

/**
 * CC super admin actions: logged in the affected organization's own access log (so customers see
 * vendor access) and in CC's platform organization. Never throws.
 */
export async function ccAudit(adminId: string, orgId: string | null, action: string, detail = "") {
  const platform = await db.organization.findFirst({ where: { isPlatform: true }, select: { id: true } }).catch(() => null);
  const targets = Array.from(new Set([orgId, platform?.id].filter((x): x is string => Boolean(x))));
  for (const t of targets) await auditRaw(t, adminId, action, detail);
}
