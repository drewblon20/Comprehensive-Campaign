// Salesforce (Nonprofit Success Pack and plain Sales Cloud): turning its records into ours, and ours into its.
// Pure functions only (no database, no network), so every rule here is covered by tests.
// Objects and fields follow Salesforce's REST API and the NPSP data model:
// Contact (people), Opportunity (gifts; NPSP links the donor in npsp__Primary_Contact__c),
// Task (calls, emails, meetings) and npe4__Relationship__c (relationships).
import type { ImportedAction, ImportedGift, ImportedProspect, ImportedRelation } from "@/lib/crm";
import { REPORT_MAX } from "./crm";
import { statusFromSfStage, type AskStatus } from "./asks";

export const SALESFORCE = "Salesforce NPSP";
export const SF_API = "v62.0";

/** Salesforce record IDs are 15 or 18 letters and digits; anything else never goes into a query. */
export const isSfId = (s: string | null | undefined): s is string => typeof s === "string" && /^[a-zA-Z0-9]{15}([a-zA-Z0-9]{3})?$/.test(s);
export const soqlIds = (ids: string[]) => ids.filter(isSfId).map((i) => `'${i}'`).join(",");

/** A SOQL datetime literal (no quotes, no milliseconds). */
export const soqlTime = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

/** A full sync re-reads everything at least this often, to catch what a quick sync can't see (removals, reassignments). */
export const FULL_EVERY_DAYS = 7;
/** Quick syncs start a little before the last one began, so a record saved while it ran isn't missed. */
export const OVERLAP_MS = 10 * 60_000;
/**
 * Whether a sync can ask only for what changed. It needs a finished sync to start from, of the same portfolio, and a
 * full one in the last week; Salesforce keeps the list of deleted records for about 15 days, so a week is well inside it.
 */
export function syncPlan(c: { listId: string; syncedListId: string; syncedFrom: Date | null; fullSyncAt: Date | null }, now: Date, force = false):
  { mode: "full"; why: string } | { mode: "quick"; since: Date } {
  if (force) return { mode: "full", why: "asked for" };
  if (!c.syncedFrom || !c.fullSyncAt) return { mode: "full", why: "first sync" };
  if (c.syncedListId !== c.listId) return { mode: "full", why: "portfolio changed" };
  if (now.getTime() - c.fullSyncAt.getTime() >= FULL_EVERY_DAYS * 86_400_000) return { mode: "full", why: "weekly check" };
  return { mode: "quick", since: new Date(c.syncedFrom.getTime() - OVERLAP_MS) };
}

export type SfContact = {
  Id: string; Name?: string | null; FirstName?: string | null; LastName?: string | null;
  MailingCity?: string | null; MailingState?: string | null; Birthdate?: string | null; npsp__Deceased__c?: boolean | null; OwnerId?: string | null;
};
export type SfOpportunity = {
  Id: string; Amount?: number | null; CloseDate?: string | null; Type?: string | null; StageName?: string | null;
  Name?: string | null; IsClosed?: boolean | null; IsWon?: boolean | null; Owner?: { Name?: string | null } | null;
  RecordType?: { Name?: string | null } | null; Campaign?: { Name?: string | null } | null;
  npsp__Primary_Contact__c?: string | null; ContactId?: string | null;
  /** Plain Sales Cloud ties a gift to a person through contact roles. */
  OpportunityContactRoles?: { records?: { ContactId?: string | null; IsPrimary?: boolean | null }[] } | null;
};
export type SfTask = { Id: string; WhoId?: string | null; Subject?: string | null; Description?: string | null; ActivityDate?: string | null; CreatedDate?: string | null; Type?: string | null; Owner?: { Name?: string | null } | null };
export type SfRelationship = { npe4__Contact__c?: string | null; npe4__RelatedContact__c?: string | null; npe4__Type__c?: string | null };

const day = (s: string | null | undefined): Date | null => {
  const m = s ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
};
function ageFrom(b: string | null | undefined, now: Date): number | null {
  const d = day(b);
  if (!d) return null;
  let a = now.getUTCFullYear() - d.getUTCFullYear();
  if (now.getUTCMonth() < d.getUTCMonth() || (now.getUTCMonth() === d.getUTCMonth() && now.getUTCDate() < d.getUTCDate())) a--;
  return a > 0 && a < 120 ? a : null;
}

/** A contact as a donor. The Salesforce ID is both the CRM ID and the record ID. Giving comes from their gifts. */
export function fromContact(c: SfContact, now = new Date()): (ImportedProspect & { recordId: string }) | null {
  const name = (c.Name ?? "").trim() || [c.FirstName, c.LastName].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
  if (!name || !isSfId(c.Id) || c.npsp__Deceased__c) return null;
  const where = [c.MailingCity, c.MailingState].map((x) => (x ?? "").trim()).filter(Boolean).join(", ");
  return {
    recordId: c.Id, externalId: c.Id, crmOwnerId: isSfId(c.OwnerId) ? c.OwnerId : null, name: name.slice(0, 120), location: where.slice(0, 120), age: ageFrom(c.Birthdate, now), capacity: null,
    lifetimeGiving: 0, largestGift: 0, lastGiftDate: null, firstGiftYear: null, giftYears: 0, eventsAttended: 0,
    alumni: false, volunteer: false, boardOrCommittee: false, notes: "", interests: "",
  };
}

/** A closed-won opportunity as a gift, tied to its donor (NPSP's primary contact, or the standard contact field). */
export function fromOpportunity(o: SfOpportunity, donor: Map<string, string>): ImportedGift | null {
  const roles = o.OpportunityContactRoles?.records ?? [];
  const role = [...roles.filter((r) => r.IsPrimary), ...roles].map((r) => r.ContactId ?? "").find((c) => donor.has(c));
  const who = [o.npsp__Primary_Contact__c, o.ContactId, role].find((c): c is string => !!c && donor.has(c)) ?? "";
  const name = donor.get(who);
  const date = day(o.CloseDate);
  const amount = o.Amount ?? 0;
  if (!name || !date || !(amount > 0)) return null;
  const type = ((o.RecordType?.Name ?? "") || (o.Type ?? "")).trim();
  return {
    externalId: o.Id, constituentId: who, donorName: name.slice(0, 120), amount, date, pledge: false,
    fund: "", type: type.slice(0, 60), campaign: (o.Campaign?.Name ?? "").slice(0, 120), appeal: "",
  };
}

/** An opportunity as an ask: open ones are asks in progress; closed ones only update an ask already here. */
export type ImportedAsk = { externalId: string; constituentId: string; amount: number; purpose: string; decisionBy: Date | null; status: AskStatus; crmStage: string; solicitor: string; closed: boolean };
export function askFromOpportunity(o: SfOpportunity, donor: Map<string, string>): ImportedAsk | null {
  const roles = o.OpportunityContactRoles?.records ?? [];
  const role = [...roles.filter((r) => r.IsPrimary), ...roles].map((r) => r.ContactId ?? "").find((c) => donor.has(c));
  const who = [o.npsp__Primary_Contact__c, o.ContactId, role].find((c): c is string => !!c && donor.has(c)) ?? "";
  const amount = o.Amount ?? 0;
  if (!who || !(amount > 0) || !isSfId(o.Id)) return null;
  const stage = (o.StageName ?? "").trim();
  // A won opportunity is closed whatever else came back.
  const closed = !!o.IsClosed || !!o.IsWon;
  return {
    externalId: o.Id, constituentId: who, amount, purpose: (o.Name ?? "").trim().slice(0, 200), decisionBy: day(o.CloseDate),
    status: statusFromSfStage(stage, closed, !!o.IsWon), crmStage: stage.slice(0, 80), solicitor: officer(o.Owner?.Name), closed,
  };
}

// Salesforce's own activity type decides first, then how the subject starts ("Call: ..."), then words anywhere in it.
function KIND(type: string, subject: string): string {
  const pick = (t: string) => /^\s*(call|phone)/i.test(t) ? "CALL" : /^\s*e-?mail/i.test(t) ? "EMAIL" : /^\s*(meeting|visit|lunch|dinner|coffee|breakfast|tour)/i.test(t) ? "VISIT" : /^\s*(event|reception|gala)/i.test(t) ? "EVENT" : /^\s*note/i.test(t) ? "NOTE" : "";
  return pick(type) || pick(subject) || (/call|phone/i.test(subject) ? "CALL" : /e-?mail/i.test(subject) ? "EMAIL" : /meet|visit|lunch|dinner|coffee|tour/i.test(subject) ? "VISIT" : /event|reception|gala/i.test(subject) ? "EVENT" : "NOTE");
}

/** A completed task as a contact report. */
// The task's owner is the officer who had the contact, unless it's one of Salesforce's built-in system users.
const SYSTEM_USER = /^(integration user|automated process|platform integration user|security user|chatter expert|data\.com clean)$/i;
const officer = (n: string | null | undefined) => { const v = (n ?? "").trim(); return v && !SYSTEM_USER.test(v) ? v.slice(0, 120) : ""; };

export function fromTask(t: SfTask): ImportedAction | null {
  const date = day(t.ActivityDate) ?? day(t.CreatedDate);
  const summary = [t.Subject, t.Description].map((x) => (x ?? "").trim()).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join("\n\n");
  if (!date || !summary || !isSfId(t.WhoId)) return null;
  return { externalId: t.Id, constituentId: t.WhoId, name: "", date, kind: KIND(t.Type ?? "", t.Subject ?? ""), summary: summary.slice(0, REPORT_MAX), nextStep: "", solicitor: officer(t.Owner?.Name) };
}

/** An NPSP relationship between two donors we both hold. */
export function fromSfRelationship(r: SfRelationship, held: Set<string>): ImportedRelation | null {
  const a = r.npe4__Contact__c ?? "", b = r.npe4__RelatedContact__c ?? "";
  if (!held.has(a) || !held.has(b) || a === b) return null;
  return { fromId: a, toId: b, label: ((r.npe4__Type__c ?? "").trim() || "Related").slice(0, 60) };
}

const TYPE: Record<string, string> = { VISIT: "Meeting", CALL: "Call", EMAIL: "Email", EVENT: "Meeting", NOTE: "Other" };
const LABEL: Record<string, string> = { VISIT: "Visit", CALL: "Call", EMAIL: "Email", EVENT: "Event", NOTE: "Note" };
export const SF_PUSHABLE = Object.keys(TYPE);

/** A contact report logged here, as a completed task on the contact. */
export function toTask(r: { date: Date; kind: string; summary: string; nextStep: string; authorName: string }, contactId: string) {
  const first = r.summary.replace(/\s+/g, " ").trim();
  const head = first.length > 200 ? first.slice(0, 197).replace(/\s+\S*$/, "").replace(/[.,;:!?]+$/, "") + "..." : first;
  const extra = [r.nextStep ? `Next step: ${r.nextStep}` : "", r.authorName ? `Logged by ${r.authorName} in The Comprehensive Campaign` : "Logged in The Comprehensive Campaign"].filter(Boolean).join("\n");
  return {
    WhoId: contactId, Subject: `${LABEL[r.kind] ?? "Note"}: ${head}`.slice(0, 255), Description: `${r.summary.trim()}\n\n${extra}`.slice(0, 32000),
    ActivityDate: r.date.toISOString().slice(0, 10), Status: "Completed", Type: TYPE[r.kind] ?? "Other",
  };
}

// Asks recorded in CC, sent to Salesforce as opportunities.
export type SfStage = { ApiName?: string | null; MasterLabel?: string | null; IsClosed?: boolean; IsWon?: boolean; IsActive?: boolean; SortOrder?: number | null };

/**
 * Which of this org's opportunity stages each ask status is sent as. An accepted ask is never sent as won: in Salesforce
 * a won opportunity is a booked gift, and gift processing books gifts. It stays at the decision stage until they do.
 */
export function stagesFor(stages: SfStage[]): Record<AskStatus, string> | null {
  const name = (s: SfStage) => (s.ApiName || s.MasterLabel || "").trim();
  const live = stages.filter((s) => s.IsActive !== false && name(s)).sort((a, b) => (a.SortOrder ?? 0) - (b.SortOrder ?? 0));
  const open = live.filter((s) => !s.IsClosed);
  const lost = live.filter((s) => s.IsClosed && !s.IsWon);
  if (!open.length) return null;
  const planned = name(open[0]);
  const presented = name(open.find((s) => /proposal|ask|solicit|submitted|presented|quote|decision/i.test(name(s))) ?? open.find((s) => statusFromSfStage(name(s), false, false) === "PRESENTED") ?? open[open.length - 1]);
  const declined = name(lost.find((s) => /lost|declin/i.test(name(s))) ?? lost.find((s) => !/defer|postpone|hold/i.test(name(s))) ?? lost[0] ?? open[0]);
  const deferred = name(lost.find((s) => /defer|postpone|hold/i.test(name(s))) ?? open[0]);
  return { PLANNED: planned, PRESENTED: presented, ACCEPTED: presented, DECLINED: lost.length ? declined : planned, DEFERRED: deferred };
}

const VEHICLE_NAME: Record<string, string> = { OUTRIGHT: "Outright gift", PLEDGE: "Pledge", PLANNED: "Planned gift", STOCK: "Stock", DAF: "Donor-advised fund", OTHER: "Other" };

/** The opportunity for an ask. Notes and objections stay in CC; only what describes the solicitation goes across. */
export function toOpportunity(a: { amount: number; purpose: string; vehicle: string; status: AskStatus; decisionBy: Date | null; decidedOn: Date | null; presentedOn: Date | null; solicitorName: string }, stage: Record<AskStatus, string>, today: Date) {
  const close = a.decidedOn ?? a.decisionBy ?? new Date(today.getTime() + 90 * 86_400_000);
  const lines = [
    `Added from The Comprehensive Campaign${a.solicitorName ? ` by ${a.solicitorName}` : ""}.`,
    a.vehicle && VEHICLE_NAME[a.vehicle] ? `Vehicle: ${VEHICLE_NAME[a.vehicle]}.` : "",
    a.presentedOn ? `Presented ${a.presentedOn.toISOString().slice(0, 10)}.` : "",
    a.status === "ACCEPTED" ? `The donor said yes${a.decidedOn ? ` on ${a.decidedOn.toISOString().slice(0, 10)}` : ""}: close it as won when the gift or pledge is booked.` : "",
    a.status === "DEFERRED" ? "The donor asked to revisit this later." : "",
  ].filter(Boolean);
  return { Name: (a.purpose || "Gift").slice(0, 120), Amount: Math.round(a.amount * 100) / 100, StageName: stage[a.status], CloseDate: close.toISOString().slice(0, 10), Description: lines.join(" ").slice(0, 32000) };
}
