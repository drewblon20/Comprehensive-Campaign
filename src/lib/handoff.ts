// Donor handoff: what every past officer learned about a donor, for whoever has the donor now.
// The donor record belongs to the institution. Strategist sessions stay private; only donor
// strategy the officer chooses to save becomes part of the record (as a STRATEGY report).

export type HistoryReport = { date: Date; kind: string; summary: string; nextStep: string; author: string };
export type DonorFacts = {
  name: string;
  stage: string;
  ask: number;
  owner: string;
  lastContact: Date | null;
  lifetimeGiving: number;
  largestGift: number;
  interests: string;
  notes: string;
  followUpNote: string;
};
export type Brief = {
  story: string;
  promises: string[];
  whereThingsStand: string;
  nextStep: string;
  firstCall: string;
  watchOuts: string[];
};
export type OfficerSpan = { name: string; from: Date; to: Date; count: number };

const KIND: Record<string, string> = { VISIT: "Visit", CALL: "Call", EMAIL: "Email", EVENT: "Event", NOTE: "Note", STRATEGY: "Strategy", HANDOFF: "Handoff" };
const day = (d: Date) => d.toISOString().slice(0, 10);
const year = (d: Date) => d.getUTCFullYear();
const pretty = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const monthYear = (d: Date) => d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** Who worked with the donor and when, oldest first. Handoff notes don't count as working with them. */
export function officerSpans(reports: HistoryReport[]): OfficerSpan[] {
  const by = new Map<string, OfficerSpan>();
  for (const r of reports) {
    if (r.kind === "HANDOFF" || !r.author) continue;
    const o = by.get(r.author);
    if (!o) by.set(r.author, { name: r.author, from: r.date, to: r.date, count: 1 });
    else { if (r.date < o.from) o.from = r.date; if (r.date > o.to) o.to = r.date; o.count++; }
  }
  return [...by.values()].sort((a, b) => a.from.getTime() - b.from.getTime());
}

export const spanLabel = (o: OfficerSpan) => `${o.name} (${year(o.from) === year(o.to) ? year(o.from) : `${year(o.from)}–${year(o.to)}`}, ${o.count} ${o.count === 1 ? "entry" : "entries"})`;

/** The donor's full history as plain text for a prompt, oldest first, every officer included. */
export function historyText(f: DonorFacts, reports: HistoryReport[], maxChars = 14000): string {
  const head = [
    `Donor: ${f.name}. Stage: ${f.stage}. Planned ask: $${Math.round(f.ask).toLocaleString("en-US")}.`,
    `Now assigned to: ${f.owner || "nobody"}. Last contact: ${f.lastContact ? day(f.lastContact) : "none recorded"}.`,
    `Lifetime giving $${Math.round(f.lifetimeGiving).toLocaleString("en-US")}; largest gift $${Math.round(f.largestGift).toLocaleString("en-US")}.`,
    f.interests ? `Interests: ${f.interests}.` : "",
    f.notes ? `Notes on the record: ${f.notes.slice(0, 800)}` : "",
    f.followUpNote ? `Open follow-up: ${f.followUpNote}` : "",
    officerSpans(reports).length ? `Officers who worked with them: ${officerSpans(reports).map(spanLabel).join("; ")}.` : "",
  ].filter(Boolean).join("\n");
  const lines = reports.slice().sort((a, b) => a.date.getTime() - b.date.getTime())
    .map((r) => `${day(r.date)} · ${KIND[r.kind] ?? "Note"} · ${r.author || "unknown officer"}: ${r.summary.replace(/\s+/g, " ").trim()}${r.nextStep ? ` (Next step: ${r.nextStep})` : ""}`);
  // Keep the newest history if it's long, and say what was left out.
  let body = lines.join("\n");
  if (body.length > maxChars) {
    const kept: string[] = [];
    let n = 0;
    for (let i = lines.length - 1; i >= 0 && n + lines[i].length < maxChars; i--) { kept.unshift(lines[i]); n += lines[i].length + 1; }
    body = `(${lines.length - kept.length} older entries left out)\n${kept.join("\n")}`;
  }
  return `${head}\n\nHistory, oldest first:\n${body || "No contact reports yet."}`;
}

/** A brief without AI, from the record alone. */
export function plainBrief(f: DonorFacts, reports: HistoryReport[]): Brief {
  const spans = officerSpans(reports);
  const real = reports.filter((r) => r.kind !== "HANDOFF").sort((a, b) => b.date.getTime() - a.date.getTime());
  const last = real[0];
  const steps = real.filter((r) => r.nextStep).slice(0, 3).map((r) => `${r.nextStep} (${r.author || "an earlier officer"}, ${pretty(r.date)})`);
  return {
    story: spans.length
      ? `${spans[0].name} first worked with ${f.name.split(" ")[0]} in ${monthYear(spans[0].from)}${spans.slice(1).map((o) => `; then ${o.name} took over in ${monthYear(o.from)}`).join("")}. ${real.length} recorded ${real.length === 1 ? "contact" : "contacts"} in all${last ? `, the most recent on ${pretty(last.date)}` : ""}.`
      : `No officer has logged a contact with ${f.name} yet.`,
    promises: steps,
    whereThingsStand: `${f.stage}, with a planned ask of $${Math.round(f.ask).toLocaleString("en-US")}. ${last ? `Last recorded on ${pretty(last.date)}: ${last.summary.slice(0, 240)}` : "No contact on record."}`,
    nextStep: f.followUpNote || last?.nextStep || "Call to introduce yourself as their new contact.",
    firstCall: `Introduce yourself as ${f.name.split(" ")[0]}'s new contact, thank them for their support, and ask what has mattered most to them in working with the institution.`,
    watchOuts: [],
  };
}

export const BRIEF_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["story", "promises", "whereThingsStand", "nextStep", "firstCall", "watchOuts"],
  properties: {
    story: { type: "string" },
    promises: { type: "array", items: { type: "string" } },
    whereThingsStand: { type: "string" },
    nextStep: { type: "string" },
    firstCall: { type: "string" },
    watchOuts: { type: "array", items: { type: "string" } },
  },
} as const;

export const BRIEF_SYSTEM = `You write a handoff brief for a gift officer who is taking over a donor relationship. Use ONLY the record you are given: never invent facts, amounts, names or dates. Name each earlier officer and when they worked with the donor.
- story: 3 to 6 sentences on how the relationship developed, officer by officer, oldest first.
- promises: anything the institution or an officer committed to that may still be open (visits, reports, introductions, recognition), each with who and when. Empty if none.
- whereThingsStand: 1 to 3 sentences: stage, interests, any discussed gift (amount, purpose, timing) and how warm the relationship is.
- nextStep: the single best next action, with a timeframe.
- firstCall: 2 to 3 sentences the new officer could say on the first call, acknowledging the earlier officer by name.
- watchOuts: sensitivities or risks from the record (a stalled proposal, a complaint, a preference about contact). Empty if none.
Plain, specific, short. Leave out health, religion, politics and family disputes unless the record says they bear on the gift.`;

export const DONOR_STRATEGY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "nextStep"],
  properties: { summary: { type: "string" }, nextStep: { type: "string" } },
} as const;

export const DONOR_STRATEGY_SYSTEM = (donor: string) => `From a coaching session between a fundraiser and an advancement strategist, write ONLY the strategy about the donor ${donor}, for that donor's record, which future officers will read.
- summary: 2 to 6 sentences: what was learned or decided about ${donor} (interests, the gift being discussed, timing, who to involve, the approach and the reasons for it).
- nextStep: one concrete action for ${donor}, with a timeframe, or an empty string.
Leave out EVERYTHING about the fundraiser personally: their career, performance, workload, feelings, colleagues, boss or team. Leave out other donors. If nothing specific to ${donor} was discussed, return an empty summary.`;

/** A short digest of a portfolio, for the strategist's onboarding session. */
export function portfolioText(donors: { facts: DonorFacts; reports: HistoryReport[]; brief: Brief | null }[], maxChars = 16000): string {
  const out: string[] = [];
  let n = 0;
  for (const d of donors) {
    const f = d.facts;
    const spans = officerSpans(d.reports);
    const recent = d.reports.filter((r) => r.kind !== "HANDOFF").sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 3)
      .map((r) => `    ${day(r.date)} ${r.author || "unknown"}: ${r.summary.replace(/\s+/g, " ").slice(0, 260)}${r.nextStep ? ` (next: ${r.nextStep})` : ""}`);
    const block = [
      `- ${f.name}: ${f.stage}, ask $${Math.round(f.ask).toLocaleString("en-US")}, last contact ${f.lastContact ? day(f.lastContact) : "none"}.${spans.length ? ` Earlier officers: ${spans.map(spanLabel).join("; ")}.` : ""}`,
      d.brief ? `    Brief: ${d.brief.whereThingsStand} Next: ${d.brief.nextStep}${d.brief.promises.length ? ` Open promises: ${d.brief.promises.join("; ")}` : ""}` : "",
      ...recent,
    ].filter(Boolean).join("\n");
    if (n + block.length > maxChars) { out.push(`(${donors.length - out.length} more donors not shown)`); break; }
    out.push(block); n += block.length;
  }
  return out.join("\n");
}

export const toBrief = (j: unknown): Brief | null => {
  const b = j as Partial<Brief> | null;
  if (!b || typeof b.story !== "string") return null;
  return { story: b.story, promises: Array.isArray(b.promises) ? b.promises.map(String) : [], whereThingsStand: String(b.whereThingsStand ?? ""), nextStep: String(b.nextStep ?? ""), firstCall: String(b.firstCall ?? ""), watchOuts: Array.isArray(b.watchOuts) ? b.watchOuts.map(String) : [] };
};
