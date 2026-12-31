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
  const paras = [out.join(" ")];
  if (real.length) {
    // How the relationship has gone over time.
    const per = new Map<number, number>();
    for (const r of real) per.set(r.date.getUTCFullYear(), (per.get(r.date.getUTCFullYear()) ?? 0) + 1);
    const y = today.getUTCFullYear();
    const time: string[] = [];
    const firstR = real[0];
    time.push(`First recorded contact: ${pretty(firstR.date)}${firstR.author ? ` with ${firstR.author}` : ""}, ${KIND_WORD[firstR.kind]?.[0] ?? "contact"}: ${headline(firstR.summary, 120).head.replace(/[.…]?$/, ".")}`);
    if (real.length >= 4) {
      const [busy, n] = [...per].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      const years = y - firstR.date.getUTCFullYear() + 1;
      time.push(`Busiest year was ${busy} with ${plural(n, "contact")}; about ${(real.length / Math.max(1, years)).toFixed(1)} a year overall.`);
      let gap = 0, from: Date | null = null, to: Date | null = null;
      for (let i = 1; i < real.length; i++) { const g = real[i].date.getTime() - real[i - 1].date.getTime(); if (g > gap) { gap = g; from = real[i - 1].date; to = real[i].date; } }
      const months = Math.floor(gap / MONTH);
      if (months >= 6 && from && to) time.push(`The longest quiet stretch was ${months >= 24 ? `${Math.floor(months / 12)} years` : `${months} months`}, ${monthYear(from)} to ${monthYear(to)}.`);
    }
    time.push(`${per.get(y) ?? 0} ${(per.get(y) ?? 0) === 1 ? "contact" : "contacts"} so far in ${y}, ${per.get(y - 1) ?? 0} in ${y - 1}.`);
    const visits = real.filter((r) => r.kind === "VISIT");
    if (visits.length) time.push(`Last face-to-face visit: ${pretty(visits[visits.length - 1].date)}.`);
    paras.push(time.join(" "));
    // What they care about, with how often it comes up, and their own words from the reports.
    const all = topicsOf(real, 5);
    const cares: string[] = [];
    if (all.length) {
      const counts = all.map((t) => { const re = TOPICS.find(([l]) => l === t)![1]; return `${t} (${plural(real.filter((r) => re.test(`${r.summary} ${r.nextStep}`)).length, "report")})`; });
      cares.push(`What comes up: ${list(counts)}.`);
    }
    const said: string[] = [];
    for (const r of [...real].reverse()) {
      for (const sent of r.summary.split(/(?<=[.!?])\s+|\n+/)) {
        const t = sent.trim();
        if (t.length > 20 && t.length < 220 && /\b(interested in|asked about|asked how|asked whether|wants|would like|cares|passionate|excited|concern|worried|hopes?|mentioned|prefers|plans? to|considering)\b/i.test(t) && !said.some((x) => x.startsWith(`"${t}"`))) said.push(`"${t.replace(/^[-•*]\s*/, "")}" (${monthYear(r.date)})`);
        if (said.length >= 3) break;
      }
      if (said.length >= 3) break;
    }
    if (said.length) cares.push(`From the reports: ${said.join("; ")}.`);
    if (cares.length) paras.push(cares.join(" "));
    // The latest conversations, newest first.
    const recent = [...real].reverse().slice(0, 3);
    if (recent.length > 1) paras.push(`Latest conversations: ${recent.map((r) => `${pretty(r.date)}${r.author ? `, ${r.author}` : ""} (${KIND_WORD[r.kind]?.[0] ?? "contact"}): ${headline(r.summary, 120).head.replace(/[.…]$/, "")}`).join("; ")}.`);
  }
  const close: string[] = [];
  const last = real[real.length - 1];
  if (last) {
    if (real.length === 1) close.push(`Most recent: ${pretty(last.date)}${last.author ? `, ${last.author}` : ""}: ${headline(last.summary, 140).head.replace(/[.…]?$/, ".")}`);
    const gap = Math.floor((today.getTime() - last.date.getTime()) / MONTH);
    if (gap >= 6) close.push(`No contact in ${gap} months.`);
  }
  const open = f.followUpNote || [...real].reverse().find((r) => r.nextStep)?.nextStep || "";
  if (open) close.push(`Open next step: ${open.replace(/[.]?$/, ".")}`);
  if (close.length) paras.push(close.join(" "));
  return paras.join("\n\n");
}

/** Changes whenever the record a synopsis was written from changes, so a stale one is rewritten. */
export function synopsisKey(reports: { date: Date; summary: string }[], lifetimeGiving: number): string {
  let h = 0;
  for (const r of reports) for (const ch of `${r.date.toISOString().slice(0, 10)}${r.summary.slice(0, 80)}`) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return `${reports.length}.${Math.round(lifetimeGiving)}.${(h >>> 0).toString(36)}`;
}

export const SYNOPSIS_SYSTEM = `You write the "relationship so far" paragraph at the top of a donor's record, for a gift officer about to contact them. Use ONLY the record you are given: never invent facts, amounts, names or dates.
Write 3 or 4 short paragraphs separated by blank lines, no headings or lists, covering the WHOLE history in depth: how the relationship began and developed over the years, naming each officer and roughly when, and any long quiet stretches; what the donor cares about and keeps returning to, quoting their own words from the reports where they help; their giving pattern; what happened in the latest conversations and how warm things are now; and the open thread or next step. Prefer specifics from the reports (dates, programs, people, amounts) to generalities. Leave out health, religion, politics and family disputes unless the record says they bear on the gift.`;
