// CRM import and donor scoring.
//
// Any CRM can export a CSV of constituents with giving summaries. Instead of
// asking people to map columns by hand, we recognise the column names used by
// Raiser's Edge NXT, Salesforce NPSP, Bloomerang, DonorPerfect, Virtuous,
// Neon and generic spreadsheets. Scores are computed here, in plain code, so
// they are explainable: every point comes from a named signal.

/** Parses CSV text (quoted fields, embedded commas and newlines, CRLF, BOM). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** How a CRM is named to people: the stored "Salesforce NPSP" label covers every Salesforce, NPSP or not. */
export const crmLabel = (c: string) => c.replace(/^Salesforce NPSP$/, "Salesforce");

export const CRM_SYSTEMS = ["Raiser's Edge NXT", "Salesforce NPSP", "Bloomerang", "DonorPerfect", "Virtuous", "Neon CRM", "Other or spreadsheet"] as const;

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Column names each CRM uses for the same idea, normalised (lowercase, letters and digits only). */
const ALIASES: Record<string, string[]> = {
  externalId: ["constituentid", "constituentsystemrecordid", "systemrecordid", "lookupid", "contactid", "accountid", "id", "accountnumber", "donorid", "recordid", "bloomerangid", "constituentlookupid", "contactnumber"],
  name: ["name", "fullname", "accountname", "constituentname", "contactname", "donorname", "displayname", "addressee", "primaryaddressee"],
  first: ["firstname", "first", "givenname"],
  last: ["lastname", "last", "surname", "familyname"],
  city: ["city", "preferredcity", "mailingcity", "billingcity", "primarycity", "homecity", "addresscity"],
  state: ["state", "preferredstate", "mailingstateprovince", "billingstateprovince", "mailingstate", "billingstate", "primarystate", "stateprovince", "province", "addressstate"],
  location: ["location", "region"],
  age: ["age"],
  birthdate: ["birthdate", "dateofbirth", "dob", "birthday"],
  capacity: ["wealthrating", "capacity", "estimatedcapacity", "wealthcapacity", "givingcapacity", "capacityrating", "estimatedgivingcapacity", "capacityrange", "wealthscreeningcapacity", "dsrating", "wealthrating"],
  lifetimeGiving: ["lifetimegiving", "totalgiving", "totalgifts", "lifetimegifts", "npo02totaloppamountc", "totaloppamount", "lifetimerevenue", "totalrevenue", "gifttotal", "lifetimegiftamount", "totalamount", "lifetimevalue"],
  largestGift: ["largestgift", "largestgiftamount", "npo02largestamountc", "largestamount", "maxamt", "maxgift", "highestgift", "largestgiftamt"],
  lastGiftDate: ["lastgiftdate", "npo02lastclosedatec", "lastclosedate", "lasttransactiondate", "lastgiftdt", "mostrecentgiftdate", "lastdonationdate"],
  firstGiftDate: ["firstgiftdate", "npo02firstclosedatec", "firstclosedate", "firsttransactiondate", "firstgiftdt", "firstdonationdate"],
  giftYears: ["consecutiveyears", "consecutiveyearsgiven", "yearsofgiving", "numberofyearsgiven", "givingyears", "yearsgiven", "consecutivegivingyears", "totalyearsgiven"],
  giftCount: ["numberofgifts", "giftcount", "npo02numberofclosedoppsc", "numberofclosedopps", "totalnumberofgifts", "nogifts", "transactioncount"],
  events: ["eventsattended", "eventcount", "events", "numberofevents", "eventattendance"],
  constituency: ["constituentcode", "constituentcodes", "constituency", "constituenttype", "type", "donortype", "category", "affiliation", "relationship"],
  classYear: ["classof", "classyear", "preferredclassyear", "graduationyear", "gradyear", "class"],
  alumni: ["alumni", "isalumni", "alum"],
  volunteer: ["volunteer", "isvolunteer", "volunteerhours"],
  board: ["board", "boardmember", "trustee", "committee", "boardorcommittee"],
  notes: ["notes", "summary", "description", "background", "constituentnotes"],
  interests: ["interests", "interest", "affiliations", "attributes", "constituentattributes", "hobbies"],
};

/** Contact reports from a CRM are kept word for word, up to the longest a Salesforce or Raiser's Edge description can be. */
export const REPORT_MAX = 32_000;

export type ImportedProspect = {
  externalId: string | null;
  /** The record owner's user ID in a live-connected CRM */
  crmOwnerId?: string | null;
  name: string;
  location: string;
  age: number | null;
  capacity: number | null;
  lifetimeGiving: number;
  largestGift: number;
  lastGiftDate: Date | null;
  firstGiftYear: number | null;
  giftYears: number;
  eventsAttended: number;
  alumni: boolean;
  volunteer: boolean;
  boardOrCommittee: boolean;
  notes: string;
  interests: string;
};

const num = (v: string | undefined): number | null => {
  if (!v) return null;
  // Ranges like "$100,000 - $249,999": use the lower bound.
  const m = /-?\d[\d,]*(\.\d+)?\s*([kKmM])?/.exec(v.replace(/\$/g, ""));
  if (!m) return null;
  let n = Number(m[0].replace(/[,\skKmM]/g, ""));
  if (/k/i.test(m[2] ?? "")) n *= 1_000;
  if (/m/i.test(m[2] ?? "")) n *= 1_000_000;
  return Number.isFinite(n) ? n : null;
};
const date = (v: string | undefined): Date | null => {
  if (!v?.trim()) return null;
  const t = v.trim();
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t);
  const d = us ? new Date(Date.UTC(us[3].length === 2 ? 2000 + Number(us[3]) : Number(us[3]), Number(us[1]) - 1, Number(us[2]))) : new Date(t);
  return Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1900 || d.getTime() > Date.now() + 86_400_000 ? null : d;
};
const yes = (v: string | undefined) => !!v && /^(y|yes|true|1|x|active|current)$/i.test(v.trim());

export type ImportResult = { rows: ImportedProspect[]; matched: string[]; ignored: string[]; skipped: number; total: number };

/** The file's column names that weren't read, so an import can say what it left out. */
const unread = (head: string[], idx: Map<string, number>) => { const used = new Set(idx.values()); return head.map((h, i) => (used.has(i) ? "" : h.trim())).filter(Boolean); };

/** Turns a CRM export into prospect records. */
export function mapRows(table: string[][]): ImportResult {
  const [head = [], ...body] = table;
  const idx = new Map<string, number>();
  head.forEach((h, i) => {
    const n = norm(h);
    for (const [field, names] of Object.entries(ALIASES)) if (!idx.has(field) && names.includes(n)) idx.set(field, i);
  });
  const get = (r: string[], f: string) => { const i = idx.get(f); return i === undefined ? undefined : r[i]?.trim(); };
  const thisYear = new Date().getUTCFullYear();
  const rows: ImportedProspect[] = [];
  let skipped = 0;
  for (const r of body) {
    const name = (get(r, "name") || [get(r, "first"), get(r, "last")].filter(Boolean).join(" ")).trim();
    if (!name) { skipped++; continue; }
    const codes = `${get(r, "constituency") ?? ""}`.toLowerCase();
    const birth = date(get(r, "birthdate"));
    const ageRaw = num(get(r, "age"));
    const age = ageRaw && ageRaw > 15 && ageRaw < 115 ? Math.round(ageRaw) : birth ? thisYear - birth.getUTCFullYear() : null;
    const first = date(get(r, "firstGiftDate"));
    const firstGiftYear = first?.getUTCFullYear() ?? null;
    const span = firstGiftYear ? thisYear - firstGiftYear + 1 : null;
    const yearsCol = num(get(r, "giftYears"));
    const count = num(get(r, "giftCount"));
    const giftYears = Math.max(0, Math.round(yearsCol ?? (count != null ? Math.min(count, span ?? count) : 0)));
    const location = get(r, "location") || [get(r, "city"), get(r, "state")].filter(Boolean).join(", ");
    rows.push({
      externalId: get(r, "externalId") || null,
      name: name.slice(0, 120),
      location: location.slice(0, 80),
      age,
      capacity: num(get(r, "capacity")),
      lifetimeGiving: Math.max(0, num(get(r, "lifetimeGiving")) ?? 0),
      largestGift: Math.max(0, num(get(r, "largestGift")) ?? 0),
      lastGiftDate: date(get(r, "lastGiftDate")),
      firstGiftYear,
      giftYears,
      eventsAttended: Math.max(0, Math.round(num(get(r, "events")) ?? 0)),
      alumni: yes(get(r, "alumni")) || !!get(r, "classYear") || /alum/.test(codes),
      volunteer: yes(get(r, "volunteer")) || (num(get(r, "volunteer")) ?? 0) > 0 || /volunteer/.test(codes),
      boardOrCommittee: yes(get(r, "board")) || /board|trustee|committee|council|regent/.test(codes),
      notes: (get(r, "notes") ?? "").slice(0, 1000),
      interests: (get(r, "interests") ?? "").replace(/;/g, ",").slice(0, 300),
    });
  }
  return { rows, matched: [...idx.keys()], ignored: unread(head, idx), skipped, total: body.length };
}

export const TEMPLATE_HEADERS = ["Constituent ID", "Name", "City", "State", "Age", "Estimated Capacity", "Lifetime Giving", "Largest Gift", "First Gift Date", "Last Gift Date", "Years of Giving", "Events Attended", "Constituent Code", "Volunteer", "Board", "Notes"];

// ---------- Scoring ----------

export type Scorable = {
  age: number | null;
  capacity: number | null;
  lifetimeGiving: number;
  largestGift: number;
  lastGiftDate: Date | null;
  firstGiftYear: number | null;
  giftYears: number;
  eventsAttended: number;
  alumni: boolean;
  volunteer: boolean;
  boardOrCommittee: boolean;
  lastContact?: Date | null;
};

export type Score = {
  affinity: number;
  affinityWhy: string[];
  capacity: number;
  capacitySource: "screening" | "giving";
  band: string;
  segment: "ask" | "cultivate" | "steward" | "annual";
  segmentLabel: string;
  suggestedAsk: number;
  asker: string;
  nextMove: string;
  flags: string[];
};

const YEAR = 365.25 * 86_400_000;

/** Rounds to an amount a person would actually ask for: $25,000, $250,000, $1.5M. */
export function niceAmount(n: number): number {
  if (n <= 0) return 0;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
  const mag = 10 ** Math.floor(Math.log10(n));
  const f = n / mag;
  return (steps.find((s) => s >= f - 1e-9) ?? 10) * mag;
}

export const CAPACITY_BANDS: { min: number; label: string }[] = [
  { min: 1_000_000, label: "Principal ($1M+)" },
  { min: 100_000, label: "Major ($100K–$1M)" },
  { min: 25_000, label: "Mid-level ($25K–$100K)" },
  { min: 5_000, label: "Leadership annual ($5K–$25K)" },
  { min: 0, label: "Annual (under $5K)" },
];
export const bandFor = (cap: number) => CAPACITY_BANDS.find((b) => cap >= b.min)!.label;

export function scoreProspect(p: Scorable, now = Date.now()): Score {
  const why: string[] = [];
  let a = 0;
  const add = (n: number, reason: string) => { if (n > 0) { a += n; why.push(`+${n} ${reason}`); } };
  const since = p.lastGiftDate ? (now - p.lastGiftDate.getTime()) / YEAR : null;
  if (since !== null) add(since <= 1 ? 25 : since <= 2 ? 18 : since <= 3 ? 10 : since <= 5 ? 5 : 0, since <= 1 ? "gave in the last year" : `last gift ${Math.floor(since)} years ago`);
  add(Math.min(p.giftYears, 10) * 2, `${p.giftYears} years of giving`);
  if (p.firstGiftYear && new Date(now).getUTCFullYear() - p.firstGiftYear >= 10) add(5, `donor since ${p.firstGiftYear}`);
  add(Math.min(p.eventsAttended, 5) * 3, `${p.eventsAttended} events attended`);
  if (p.alumni) add(10, "alumnus or alumna");
  if (p.volunteer) add(10, "volunteers");
  if (p.boardOrCommittee) add(15, "serves on a board or committee");
  if (p.lastContact && now - p.lastContact.getTime() < YEAR / 2) add(5, "recent conversation with staff");
  const affinity = Math.min(100, a);

  // Without a wealth screening, a giving-based estimate: people commonly give
  // a fraction of what they could. Clearly labelled as an estimate.
  const screened = p.capacity != null && p.capacity > 0;
  const capacity = screened ? p.capacity! : Math.max(p.largestGift * 10, p.lifetimeGiving * 2, 0);
  const band = bandFor(capacity);
  const highCap = capacity >= 100_000;
  const highAff = affinity >= 55;
  const segment = highCap && highAff ? "ask" : highCap ? "cultivate" : highAff ? "steward" : "annual";
  const segmentLabel = { ask: "Ready to ask", cultivate: "Cultivate", steward: "Loyal: steward and upgrade", annual: "Annual giving" }[segment];
  const share = affinity >= 75 ? 1 : affinity >= 55 ? 0.6 : affinity >= 35 ? 0.35 : 0.2;
  const suggestedAsk = niceAmount(Math.max(capacity * share, p.largestGift * 1.5, segment === "annual" ? 250 : 1_000));
  const asker =
    capacity >= 1_000_000 ? "President or VP (Tier 7–8) with a principal gifts officer"
    : capacity >= 100_000 ? "Major gift officer (Tier 3–4), with a dean or campaign leader (Tier 5–6)"
    : capacity >= 25_000 ? "Leadership annual giving or a major gift officer (Tier 3)"
    : "Annual giving team (Tier 2–3), by mail, phone, email or a peer volunteer";
  const flags: string[] = [];
  if (since !== null && since > 2 && p.lifetimeGiving > 0) flags.push("Lapsed");
  if ((p.age ?? 0) >= 65 && p.giftYears >= 8) flags.push("Planned giving candidate");
  if (!screened && capacity >= 100_000) flags.push("Confirm capacity with research");
  if (p.boardOrCommittee) flags.push("Volunteer leader");
  const nextMove =
    segment === "ask" ? `Prepare a proposal for about $${suggestedAsk.toLocaleString("en-US")} and schedule the ask meeting.`
    : segment === "cultivate" ? "Engagement is thin. Get a discovery visit, then involve them in something they care about (an event, a tour, a briefing)."
    : segment === "steward" ? (flags.includes("Planned giving candidate") ? "Thank them personally and open a conversation about a legacy gift." : "Thank them personally, show impact, and invite an upgrade to a leadership annual gift.")
    : flags.includes("Lapsed") ? "Win back with a personal note and an impact story before the next appeal." : "Keep in the annual appeal and watch for engagement.";
  return { affinity, affinityWhy: why, capacity, capacitySource: screened ? "screening" : "giving", band, segment, segmentLabel, suggestedAsk, asker, nextMove, flags };
}

// ---------- Other CRM exports: gifts, actions (contact reports) and relationships ----------

export type FileKind = "constituents" | "gifts" | "actions" | "relationships";
export const FILE_KIND_LABEL: Record<FileKind, string> = { constituents: "Constituents (people and giving summary)", gifts: "Gifts", actions: "Actions or contact reports", relationships: "Relationships" };

const has = (head: string[], ...names: string[]) => names.some((n) => head.map(norm).includes(n));

/** Which kind of export a file is, from its column names. */
export function detectKind(head: string[]): FileKind {
  if (has(head, "relatedconstituentid", "relatedconstituentname", "relatedcontactid", "reciprocal", "relationshiptype") && has(head, "relationship", "relationshiptype", "reciprocal")) return "relationships";
  if (has(head, "actionid", "actiondate", "actiontype", "actioncategory", "contactreportid", "interactiondate", "activitydate", "visitdate")) return "actions";
  if (has(head, "giftid", "giftdate", "giftamount", "donationdate", "transactiondate", "closedate") && has(head, "giftamount", "amount", "donationamount", "transactionamount")) return "gifts";
  return "constituents";
}

function indexer(head: string[], aliases: Record<string, string[]>) {
  const idx = new Map<string, number>();
  head.forEach((h, i) => { const n = norm(h); for (const [f, names] of Object.entries(aliases)) if (!idx.has(f) && names.includes(n)) idx.set(f, i); });
  return { idx, get: (r: string[], f: string) => { const i = idx.get(f); return i === undefined ? undefined : r[i]?.trim(); } };
}

export type ImportedGift = { externalId: string | null; constituentId: string | null; donorName: string; amount: number; date: Date; pledge: boolean; fund: string; type: string; campaign: string; appeal: string };
export function mapGifts(table: string[][]) {
  const [head = [], ...body] = table;
  const { idx, get } = indexer(head, {
    externalId: ["giftid", "giftsystemrecordid", "transactionid", "donationid", "opportunityid"],
    constituentId: ["constituentid", "constituentlookupid", "contactid", "accountid", "donorid"],
    name: ["constituentname", "name", "donorname", "contactname", "accountname"],
    amount: ["giftamount", "amount", "donationamount", "transactionamount"],
    date: ["giftdate", "date", "donationdate", "transactiondate", "closedate"],
    type: ["gifttype", "type", "transactiontype", "paymenttype"],
    fund: ["fund", "funddescription", "designation", "campaign", "purpose"],
    campaign: ["campaign", "campaigndescription", "campaignname"],
    appeal: ["appeal", "appealdescription", "appealname", "solicitationtype", "source"],
  });
  const rows: ImportedGift[] = [];
  let skipped = 0;
  for (const r of body) {
    const amount = num(get(r, "amount")); const d = date(get(r, "date"));
    if (!amount || amount <= 0 || !d) { skipped++; continue; }
    rows.push({ externalId: get(r, "externalId") || null, constituentId: get(r, "constituentId") || null, donorName: (get(r, "name") || "Anonymous").slice(0, 120), amount, date: d, pledge: /pledge/i.test(get(r, "type") ?? "") && !/payment/i.test(get(r, "type") ?? ""), fund: (get(r, "fund") ?? "").slice(0, 120), type: (get(r, "type") ?? "").slice(0, 60), campaign: (get(r, "campaign") ?? "").slice(0, 120), appeal: (get(r, "appeal") ?? "").slice(0, 120) });
  }
  return { rows, matched: [...idx.keys()], ignored: unread(head, idx), skipped, total: body.length };
}

export type ImportedAction = { externalId: string | null; constituentId: string | null; name: string; date: Date; kind: string; summary: string; nextStep: string; solicitor: string };
const ACTION_KIND = (t: string) => /meet|visit|lunch|dinner|coffee|tour/i.test(t) ? "VISIT" : /phone|call/i.test(t) ? "CALL" : /e-?mail|letter|mail/i.test(t) ? "EMAIL" : /event|reception|gala/i.test(t) ? "EVENT" : "NOTE";
export function mapActions(table: string[][]) {
  const [head = [], ...body] = table;
  const { idx, get } = indexer(head, {
    externalId: ["actionid", "actionsystemrecordid", "contactreportid", "interactionid", "activityid"],
    constituentId: ["constituentid", "constituentlookupid", "contactid", "accountid", "donorid"],
    name: ["constituentname", "name", "contactname", "donorname"],
    date: ["actiondate", "date", "interactiondate", "activitydate", "visitdate", "contactdate"],
    category: ["actioncategory", "category", "contacttype", "interactiontype"],
    type: ["actiontype", "type", "method"],
    summary: ["summary", "description", "notes", "actionnotes", "comments", "report", "contactreport"],
    next: ["nextstep", "nextsteps", "followup", "followupaction"],
    solicitor: ["solicitor", "solicitors", "fundraiser", "actionsolicitor", "owner", "staff", "assignedto"],
  });
  const rows: ImportedAction[] = [];
  let skipped = 0;
  for (const r of body) {
    const d = date(get(r, "date")); const summary = (get(r, "summary") ?? "").trim();
    if (!d || !summary || (!get(r, "constituentId") && !get(r, "name"))) { skipped++; continue; }
    rows.push({ externalId: get(r, "externalId") || null, constituentId: get(r, "constituentId") || null, name: get(r, "name") ?? "", date: d, kind: ACTION_KIND(`${get(r, "category") ?? ""} ${get(r, "type") ?? ""}`), summary: summary.slice(0, REPORT_MAX), nextStep: (get(r, "next") ?? "").slice(0, 300), solicitor: get(r, "solicitor") ?? "" });
  }
  return { rows, matched: [...idx.keys()], ignored: unread(head, idx), skipped, total: body.length };
}

export type ImportedRelation = { fromId: string; toId: string; label: string };
export function mapRelationships(table: string[][]) {
  const [head = [], ...body] = table;
  const { idx, get } = indexer(head, {
    from: ["constituentid", "constituentlookupid", "contactid"],
    to: ["relatedconstituentid", "relatedconstituentlookupid", "relatedcontactid"],
    label: ["relationship", "relationshiptype", "type"],
    recip: ["reciprocal", "reciprocalrelationship"],
  });
  const rows: (ImportedRelation & { reciprocal: string })[] = [];
  let skipped = 0;
  for (const r of body) {
    const from = get(r, "from"), to = get(r, "to");
    if (!from || !to || from === to) { skipped++; continue; }
    rows.push({ fromId: from, toId: to, label: (get(r, "label") || "Related").slice(0, 60), reciprocal: (get(r, "recip") ?? "").slice(0, 60) });
  }
  return { rows, matched: [...idx.keys()], ignored: unread(head, idx), skipped, total: body.length };
}

// ---------- Linking gifts to donors ----------

/** Matches a gift to a donor: CRM ID first, then exact name when only one donor has it. */
type GP = { id: string; name: string; externalId: string | null };
type GG = { crmDonorId: string; donorName: string };

export function giftMatcher(people: GP[]) {
  const byExt = new Map(people.filter((p) => p.externalId).map((p) => [p.externalId!, p.id]));
  const count = new Map<string, number>();
  for (const p of people) { const k = p.name.trim().toLowerCase(); count.set(k, (count.get(k) ?? 0) + 1); }
  const byName = new Map(people.filter((p) => count.get(p.name.trim().toLowerCase()) === 1).map((p) => [p.name.trim().toLowerCase(), p.id]));
  return (g: GG): string | null => (g.crmDonorId && byExt.get(g.crmDonorId)) || byName.get(g.donorName.trim().toLowerCase()) || null;
}

