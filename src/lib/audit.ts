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
  "policy.accept": "Agreed to policies",
  "report.save": "Wrote a contact report",
  "import.crm": "Imported CRM records",
  "export.org": "Downloaded all organization data",
  "export.log": "Downloaded the access log",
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
