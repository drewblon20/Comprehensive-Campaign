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
