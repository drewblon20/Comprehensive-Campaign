// Raiser's Edge NXT through Blackbaud's SKY API: turning its records into ours, and ours into its.
// Pure functions only (no database, no network), so every rule here is covered by tests.
// Field names follow Blackbaud's published SKY API docs and its open-source connectors
// (github.com/blackbaud/sky-api-docs, github.com/blackbaud/powerbi-connector).
import type { ImportedAction, ImportedGift, ImportedProspect, ImportedRelation } from "@/lib/crm";
import { REPORT_MAX } from "./crm";

export const RE_NXT = "Raiser's Edge NXT";

type Fuzzy = { y?: number | null; m?: number | null; d?: number | null } | null | undefined;
export type SkyConstituent = {
  id: string; lookup_id?: string | null; name?: string | null; first?: string | null; last?: string | null;
  type?: string | null; age?: number | null; birthdate?: Fuzzy; deceased?: boolean | null; inactive?: boolean | null;
  address?: { city?: string | null; state?: string | null; country?: string | null } | null;
};
export type SkyGift = {
  id: string; lookup_id?: string | null; constituent_id?: string | null; type?: string | null; date?: string | null;
  amount?: { value?: number | null } | null; gift_status?: string | null;
  gift_splits?: { fund_id?: string | null; campaign_id?: string | null; appeal_id?: string | null }[] | null;
};
export type SkyAction = {
  id: string; constituent_id?: string | null; category?: string | null; type?: string | null; date?: string | null;
  summary?: string | null; description?: string | null; completed?: boolean | null; status?: string | null;
};
export type SkyRelationship = { id?: string; constituent_id?: string | null; relation_id?: string | null; type?: string | null; reciprocal_type?: string | null };
export type SkyList = { id: string; name?: string | null; description?: string | null; record_count?: number | null; is_public?: boolean | null };

/** The CRM ID staff know a donor by: the lookup ID, or the system ID when there isn't one. */
export const crmIdOf = (c: { id: string; lookup_id?: string | null }) => (c.lookup_id ?? "").trim() || c.id;

const day = (s: string | null | undefined): Date | null => {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};

function ageFrom(b: Fuzzy, now = new Date()): number | null {
  if (!b?.y) return null;
  let a = now.getUTCFullYear() - b.y;
  if (b.m && (now.getUTCMonth() + 1 < b.m || (now.getUTCMonth() + 1 === b.m && b.d && now.getUTCDate() < b.d))) a--;
  return a > 0 && a < 120 ? a : null;
}

/** A constituent as a donor. Giving totals come from their gifts, so they start empty here. */
export function fromConstituent(c: SkyConstituent, now = new Date()): (ImportedProspect & { recordId: string }) | null {
  const name = (c.name ?? "").trim() || [c.first, c.last].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
  if (!name || c.deceased) return null;
  const where = [c.address?.city, c.address?.state].map((x) => (x ?? "").trim()).filter(Boolean).join(", ");
  return {
    recordId: c.id, externalId: crmIdOf(c), name: name.slice(0, 120), location: where.slice(0, 120),
    age: c.age && c.age > 0 ? c.age : ageFrom(c.birthdate, now), capacity: null,
    lifetimeGiving: 0, largestGift: 0, lastGiftDate: null, firstGiftYear: null, giftYears: 0, eventsAttended: 0,
    alumni: false, volunteer: false, boardOrCommittee: false, notes: "", interests: "",
  };
}

/** Gift types that record a promise or a schedule, not money received. */
const COMMITMENT = /^(pledge|matchinggiftpledge|recurringgift|plannedgift)$/i;

export type Names = { funds: Map<string, string>; campaigns: Map<string, string>; appeals: Map<string, string> };
/**
 * A gift, tied to its donor by their CRM ID. `donor` maps a constituent's system ID to
 * their CRM ID and name; gifts for people we don't hold are skipped.
 */
export function fromGift(g: SkyGift, donor: Map<string, { crmId: string; name: string }>, names: Names): ImportedGift | null {
  const amount = g.amount?.value ?? 0;
  const date = day(g.date);
  const who = g.constituent_id ? donor.get(g.constituent_id) : undefined;
  if (!who || !date || !(amount > 0)) return null;
  if (/^(rejected|cancelled|canceled|deleted)$/i.test(g.gift_status ?? "")) return null;
  const split = g.gift_splits?.[0];
  const pick = (m: Map<string, string>, id?: string | null) => (id ? m.get(id) ?? "" : "");
  const type = (g.type ?? "").trim();
  return {
    externalId: crmIdOf(g), constituentId: who.crmId, donorName: who.name.slice(0, 120), amount, date,
    pledge: COMMITMENT.test(type), fund: pick(names.funds, split?.fund_id).slice(0, 120), type: type.slice(0, 60),
    campaign: pick(names.campaigns, split?.campaign_id).slice(0, 120), appeal: pick(names.appeals, split?.appeal_id).slice(0, 120),
  };
}

const KIND = (t: string) => /meet|visit|lunch|dinner|coffee|tour/i.test(t) ? "VISIT" : /phone|call/i.test(t) ? "CALL" : /e-?mail/i.test(t) ? "EMAIL" : /event|reception|gala/i.test(t) ? "EVENT" : "NOTE";

/** An action as a contact report. Open to-dos with nothing written are skipped. */
export function fromAction(a: SkyAction, crmId: string): ImportedAction | null {
  const date = day(a.date);
  const summary = [a.summary, a.description].map((x) => (x ?? "").trim()).filter(Boolean).filter((x, i, all) => all.indexOf(x) === i).join("\n\n");
  if (!date || !summary) return null;
  return { externalId: a.id, constituentId: crmId, name: "", date, kind: KIND(`${a.category ?? ""} ${a.type ?? ""}`), summary: summary.slice(0, REPORT_MAX), nextStep: "", solicitor: "" };
}

/** A relationship between two donors we both hold. */
export function fromRelationship(r: SkyRelationship, crmIdFor: Map<string, string>): ImportedRelation | null {
  const a = r.constituent_id ? crmIdFor.get(r.constituent_id) : undefined;
  const b = r.relation_id ? crmIdFor.get(r.relation_id) : undefined;
  if (!a || !b || a === b) return null;
  return { fromId: a, toId: b, label: ((r.type ?? "").trim() || "Related").slice(0, 60) };
}

/** Giving totals from a donor's gifts: money received only, not pledges or schedules. */
export function givingFrom(gifts: { amount: number; date: Date; kind: string }[]) {
  const paid = gifts.filter((g) => g.kind !== "PLEDGE");
  if (!paid.length) return { lifetimeGiving: 0, largestGift: 0, lastGiftDate: null, firstGiftYear: null, giftYears: 0 };
  const years = new Set(paid.map((g) => g.date.getUTCFullYear()));
  return {
    lifetimeGiving: Math.round(paid.reduce((s, g) => s + g.amount, 0)),
    largestGift: Math.round(Math.max(...paid.map((g) => g.amount))),
    lastGiftDate: new Date(Math.max(...paid.map((g) => g.date.getTime()))),
    firstGiftYear: Math.min(...years),
    giftYears: years.size,
  };
}

// Raiser's Edge NXT action categories: Phone Call, Meeting, Mailing, Email, Task/Other.
const CATEGORY: Record<string, string> = { VISIT: "Meeting", CALL: "Phone Call", EMAIL: "Email", EVENT: "Meeting", NOTE: "Task/Other" };
export const PUSHABLE_KINDS = Object.keys(CATEGORY);

/** A contact report logged here, as a completed action on the donor's record. */
export function toAction(r: { date: Date; kind: string; summary: string; nextStep: string; authorName: string; id: string }, constituentId: string) {
  const text = r.summary.replace(/\s+/g, " ").trim();
  // The action summary holds 255 characters; the full report goes in the description.
  const summary = text.length > 250 ? text.slice(0, 247).replace(/\s+\S*$/, "").replace(/[.,;:!?]+$/, "") + "..." : text;
  const iso = `${r.date.toISOString().slice(0, 10)}T00:00:00`;
  const extra = [r.nextStep ? `Next step: ${r.nextStep}` : "", r.authorName ? `Logged by ${r.authorName} in The Comprehensive Campaign` : "Logged in The Comprehensive Campaign"].filter(Boolean).join("\n");
  return { constituent_id: constituentId, category: CATEGORY[r.kind] ?? "Task/Other", date: iso, summary, description: `${r.summary.trim()}\n\n${extra}`.slice(0, 8000), completed: true, completed_date: iso };
}
