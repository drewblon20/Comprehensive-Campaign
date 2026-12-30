// A donor's whole relationship in a few sentences, every year and every officer, plus a one-line
// headline for each contact report. Pure functions, so every rule here is covered by tests.
// Without AI the synopsis is built from the record itself; with AI it's written from the same record
// and rewritten whenever the record changes (see synopsisKey).
import { officerSpans, type HistoryReport } from "./handoff";

const MONTH = 30.44 * 86_400_000;
const pretty = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const monthYear = (d: Date) => d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * The line to show for a report before it's opened: a short subject line as it stands (CRMs often
 * start with one), otherwise the first sentence, cut at a word if it's still long. `more` says
 * whether the full note holds anything beyond it.
 */
export function headline(text: string, max = 110): { head: string; more: boolean } {
  const t = text.trim();
  const first = (t.split(/\n+/)[0] ?? "").trim();
  let head = first.length <= max ? first : (/^.{15,}?[.!?](?=\s|$)/.exec(first)?.[0] ?? first);
  if (head.length > max) head = head.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[.,;:!?]+$/, "") + "…";
  const flat = (s: string) => s.replace(/…$/, "").replace(/\s+/g, " ").trim();
  return { head, more: flat(t).length > flat(head).length + 2 };
}

// Themes advancement conversations return to. A report counts once per theme.
const TOPICS: [string, RegExp][] = [
  ["scholarships", /scholarship/i],
  ["the endowment", /endow/i],
  ["a gift in their estate plans", /planned gift|planned giving|estate|bequest|in (?:her|his|their|the) will|gift annuity|remainder trust/i],
  ["athletics", /athletic|football|basketball|stadium|tailgate/i],
  ["research", /research/i],
  ["students", /student/i],
  ["building projects", /building|renovation|facilit|capital project|construction/i],
  ["the annual fund", /annual fund/i],
  ["the arts", /\bmusic|\barts\b|performing|museum|theat/i],
  ["health and medicine", /medic|nursing|hospital|cancer|health/i],
  ["business and entrepreneurship", /business school|entrepreneur/i],
  ["engineering", /engineering/i],
  ["the library", /library/i],
  ["study abroad", /study abroad/i],
  ["veterans", /veteran/i],
  ["the environment", /environment|sustainab|climate/i],
  ["volunteering", /volunteer|mentor/i],
];

/** The themes that come up most across every report, most frequent first. */
export function topicsOf(reports: { summary: string; nextStep: string }[], max = 3): string[] {
  const count = new Map<string, number>();
  for (const r of reports) {
    const text = `${r.summary} ${r.nextStep}`;
    for (const [label, re] of TOPICS) if (re.test(text)) count.set(label, (count.get(label) ?? 0) + 1);
  }
  const floor = reports.length >= 6 ? 2 : 1;
  return [...count].filter(([, n]) => n >= floor).sort((a, b) => b[1] - a[1]).slice(0, max).map(([l]) => l);
}

export type SynopsisFacts = {
  name: string;
  lifetimeGiving: number;
  largestGift: number;
  giftYears: number;
  lastGiftDate: Date | null;
  followUpNote: string;
};

const KIND_WORD: Record<string, [string, string]> = { VISIT: ["visit", "visits"], CALL: ["call", "calls"], EMAIL: ["email", "emails"], EVENT: ["event", "events"], NOTE: ["note", "notes"], STRATEGY: ["strategy note", "strategy notes"] };

/** The synopsis without AI: what the record says, in plain sentences. */
export function plainSynopsis(f: SynopsisFacts, reports: HistoryReport[], today: Date): string {
  const first = f.name.replace(/^the\s+/i, "").split(" ")[0];
  const real = reports.filter((r) => r.kind !== "HANDOFF").sort((a, b) => a.date.getTime() - b.date.getTime());
  const out: string[] = [];
  if (!real.length) out.push(`No contacts with ${first} are recorded yet.`);
  else {
    const by = new Map<string, number>();
    for (const r of real) by.set(r.kind, (by.get(r.kind) ?? 0) + 1);
    const kinds = ["VISIT", "CALL", "EMAIL", "EVENT", "NOTE", "STRATEGY"].filter((k) => by.get(k)).map((k) => `${by.get(k)} ${KIND_WORD[k][by.get(k) === 1 ? 0 : 1]}`);
    const y1 = real[0].date.getUTCFullYear(), y2 = real[real.length - 1].date.getUTCFullYear();
    out.push(`${plural(real.length, "recorded contact")} ${y1 === y2 ? `in ${y1}` : `from ${y1} to ${y2}`}: ${list(kinds)}.`);
    const spans = officerSpans(real);
    if (spans.length === 1) out.push(`All with ${spans[0].name}.`);
    else if (spans.length > 1) out.push(`${spans.length} officers over the years: ${spans.map((o) => `${o.name} from ${monthYear(o.from)}`).join(", then ")}.`);
    const unnamed = real.filter((r) => !r.author).length;
    if (unnamed && spans.length) out.push(`${plural(unnamed, "contact")} came from the CRM without an officer named.`);
  }
  if (f.lifetimeGiving > 0) {
    out.push(`Has given ${usd(f.lifetimeGiving)} in all${f.giftYears > 1 ? ` across ${f.giftYears} years` : ""}, largest gift ${usd(f.largestGift)}${f.lastGiftDate ? `, most recently in ${monthYear(f.lastGiftDate)}` : ""}.`);
  } else out.push("No gifts recorded.");
  const topics = topicsOf(real);
  if (topics.length) out.push(`Conversations keep coming back to ${list(topics)}.`);
  const last = real[real.length - 1];
  if (last) {
    out.push(`Most recent: ${pretty(last.date)}${last.author ? `, ${last.author}` : ""}: ${headline(last.summary, 140).head.replace(/[.…]?$/, ".")}`);
    const gap = Math.floor((today.getTime() - last.date.getTime()) / MONTH);
    if (gap >= 6) out.push(`No contact in ${gap} months.`);
  }
  const open = f.followUpNote || [...real].reverse().find((r) => r.nextStep)?.nextStep || "";
  if (open) out.push(`Open next step: ${open.replace(/[.]?$/, ".")}`);
  return out.join(" ");
}

/** Changes whenever the record a synopsis was written from changes, so a stale one is rewritten. */
export function synopsisKey(reports: { date: Date; summary: string }[], lifetimeGiving: number): string {
  let h = 0;
  for (const r of reports) for (const ch of `${r.date.toISOString().slice(0, 10)}${r.summary.slice(0, 80)}`) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return `${reports.length}.${Math.round(lifetimeGiving)}.${(h >>> 0).toString(36)}`;
}

export const SYNOPSIS_SYSTEM = `You write the "relationship so far" paragraph at the top of a donor's record, for a gift officer about to contact them. Use ONLY the record you are given: never invent facts, amounts, names or dates.
Write 3 to 5 plain sentences, no headings or lists, covering the WHOLE history: how the relationship began and developed over the years, naming each officer and roughly when; what the donor cares about and keeps returning to; their giving pattern; how warm things are now; and the open thread or next step. Prefer specifics from the reports to generalities. Leave out health, religion, politics and family disputes unless the record says they bear on the gift.`;
