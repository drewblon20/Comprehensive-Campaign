// Spreadsheet export of an organization's own prospects or gifts, for owners and admins.
import { getApiSession, recentStepUp } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { audit, AUDIT_LABEL } from "@/lib/audit";
import { STAGE_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  let s = v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep spreadsheets from running formulas
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: unknown[][]) => "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

// Raiser's Edge NXT action categories: Phone Call, Meeting, Mailing, Email, Task/Other.
const RE_CATEGORY: Record<string, [string, string]> = { VISIT: ["Meeting", "Visit"], CALL: ["Phone Call", "Call"], EMAIL: ["Email", "Email"], EVENT: ["Meeting", "Event"], NOTE: ["Task/Other", "Note"] };
const REPORT_HEAD = ["Constituent ID", "Constituent name", "Action date", "Action category", "Action type", "Action status", "Completed", "Solicitor", "Summary", "Notes", "Next step", "CC report ID"];
type Rep = { id: string; date: Date; kind: string; summary: string; nextStep: string; authorName: string; author: { name: string } | null; prospect: { name: string; externalId: string | null } };
function reportRow(r: Rep): unknown[] {
  const [cat, typ] = RE_CATEGORY[r.kind] ?? RE_CATEGORY.NOTE;
  const text = r.summary.replace(/\s+/g, " ").trim();
  // The Summary field in Raiser's Edge holds 255 characters; the full report goes in Notes.
  const summary = text.length > 250 ? text.slice(0, 247).replace(/\s+\S*$/, "").replace(/[.,;:!?]+$/, "") + "..." : text;
  const d = `${r.date.getUTCMonth() + 1}/${r.date.getUTCDate()}/${r.date.getUTCFullYear()}`; // the date style Raiser's Edge imports expect
  return [r.prospect.externalId ?? "", r.prospect.name, d, cat, typ, "Completed", "Yes", r.author?.name || r.authorName, summary, r.summary, r.nextStep, r.id];
}

export async function GET(req: Request) {
  const s = await getApiSession();
  if (!s || !canManageTeam(s.role)) return new Response("Not allowed", { status: 403 });
  // Downloads need a fresh password check (Settings › Your data).
  if (!(await recentStepUp())) return Response.redirect(new URL("/settings/data?confirm=1", req.url), 303);
  const type = new URL(req.url).searchParams.get("type");
  const day = new Date().toISOString().slice(0, 10);
  if (type === "log") {
    const ev = await db.auditEvent.findMany({ where: { orgId: s.org.id, createdAt: { gte: new Date(Date.now() - 365 * 86_400_000) } }, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true, email: true } } } });
    await audit(s, "export.log", "", "Access log (CSV)");
    const rows = [["When (UTC)", "Person", "Email", "Action", "Record", "Detail"], ...ev.map((e) => [e.createdAt.toISOString().replace("T", " ").slice(0, 19), e.user?.name ?? "Removed user", e.user?.email ?? "", AUDIT_LABEL[e.action] ?? e.action, e.target, e.detail])];
    return new Response(csv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="access-log-${day}.csv"`, "Cache-Control": "no-store" } });
  }
  const c = await db.campaign.findUnique({ where: { orgId: s.org.id }, select: { id: true } });
  if (!c) return new Response("No campaign", { status: 404 });
  let body: string;
  if (type === "prospects") {
    const ps = await db.prospect.findMany({ where: { campaignId: c.id }, orderBy: { name: "asc" }, include: { owner: { select: { name: true } }, priority: { select: { name: true } } } });
    body = csv([
      ["Name", "Stage", "Ask", "Priority", "Owner", "Last contact", "CRM ID", "Location", "Capacity", "Lifetime giving", "Largest gift", "Last gift date", "Years of giving", "Events attended", "Alumni", "Volunteer", "Board or committee", "Notes"],
      ...ps.map((p) => [p.name, STAGE_LABEL[p.stage], Number(p.ask), p.priority?.name, p.owner?.name, p.lastContact, p.externalId, p.location, p.capacity == null ? "" : Number(p.capacity), Number(p.lifetimeGiving), Number(p.largestGift), p.lastGiftDate, p.giftYears, p.eventsAttended, p.alumni ? "Yes" : "No", p.volunteer ? "Yes" : "No", p.boardOrCommittee ? "Yes" : "No", p.notes]),
    ]);
  } else if (type === "gifts") {
    const gs = await db.gift.findMany({ where: { campaignId: c.id }, orderBy: { date: "asc" }, include: { priority: { select: { name: true } } } });
    body = csv([["Date", "Donor", "Amount", "Kind", "Source", "Priority", "Number of gifts", "Notes"], ...gs.map((g) => [g.date, g.donorName, Number(g.amount), g.kind, g.source, g.priority?.name, g.giftCount, g.notes])]);
  } else if (type === "reports") {
    // Contact reports in the layout Raiser's Edge NXT's action import expects (other CRMs map the same columns).
    // only=new (default): reports logged in CC that haven't been sent before. only=all: every report logged in CC.
    const q = new URL(req.url).searchParams;
    const fresh = q.get("only") !== "all";
    const since = /^\d{4}-\d{2}-\d{2}$/.test(q.get("since") ?? "") ? new Date(q.get("since") + "T00:00:00Z") : null;
    const rs = await db.contactReport.findMany({
      where: { prospect: { campaignId: c.id }, externalId: null, kind: { in: ["VISIT", "CALL", "EMAIL", "EVENT", "NOTE"] }, ...(fresh ? { exportedAt: null } : {}), ...(since ? { date: { gte: since } } : {}) },
      orderBy: { date: "asc" },
      include: { prospect: { select: { name: true, externalId: true, crm: true } }, author: { select: { name: true } } },
    });
    body = csv([REPORT_HEAD, ...rs.map(reportRow)]);
    if (rs.length) await db.contactReport.updateMany({ where: { id: { in: rs.map((r) => r.id) } }, data: { exportedAt: new Date() } });
    await audit(s, "export.reports", "", `${rs.length} contact reports`);
    return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="contact-reports-for-crm-${day}.csv"`, "Cache-Control": "no-store" } });
  } else return new Response("Unknown export", { status: 400 });
  await audit(s, `export.${type}`, "", "");
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${type}-${day}.csv"`, "Cache-Control": "no-store" } });
}
