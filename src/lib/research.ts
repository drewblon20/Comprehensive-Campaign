// Prospect research: turning public wealth and giving signals into an
// explainable capacity range, a rating, a confidence level and a next step.
//
// The rules are the ones taught in CC Academy Module 31. Each indicator gives a
// five-year capacity range with a reason, so a gift officer can see exactly
// why the estimate is what it is and challenge it. These are estimates for
// planning conversations, not facts about a person.

import { niceAmount } from "./crm";

export type PublicGift = { org: string; amount: number; year?: number | null };
export type Source = { label: string; url: string };

export const CAREERS = [
  ["", "Unknown"],
  ["public_exec", "Senior executive at a public company"],
  ["private_owner", "Owns or founded a private business"],
  ["senior", "Senior leader (partner, physician, VP, director)"],
  ["professional", "Professional or manager"],
  ["retired", "Retired"],
  ["other", "Other"],
] as const;
export type Career = (typeof CAREERS)[number][0];

export type ResearchInput = {
  career: string;
  realEstate: number | null;
  properties: number;
  stock: number | null;
  business: number | null;
  foundation: number | null;
  publicGifts: PublicGift[];
  /** From the prospect's own record */
  largestGift: number;
  screening: number | null;
  sources: Source[];
};

export type Indicator = { key: string; label: string; low: number; high: number; strength: "strong" | "medium" | "weak"; why: string };

export type Rating = {
  indicators: Indicator[];
  low: number;
  high: number;
  estimate: number;
  letter: string;
  band: string;
  confidence: "None" | "Low" | "Medium" | "High";
  confidenceWhy: string;
};

export const RATINGS: { letter: string; min: number; label: string }[] = [
  { letter: "A", min: 5_000_000, label: "$5M or more" },
  { letter: "B", min: 1_000_000, label: "$1M to $5M" },
  { letter: "C", min: 500_000, label: "$500K to $1M" },
  { letter: "D", min: 250_000, label: "$250K to $500K" },
  { letter: "E", min: 100_000, label: "$100K to $250K" },
  { letter: "F", min: 25_000, label: "$25K to $100K" },
  { letter: "G", min: 0, label: "Under $25K" },
];

const $ = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

/** Weak floors from career alone, used only when nothing better is known. */
const CAREER_RANGE: Record<string, [number, number]> = {
  public_exec: [100_000, 1_000_000],
  private_owner: [50_000, 500_000],
  senior: [25_000, 100_000],
  professional: [5_000, 25_000],
};

export function indicators(r: ResearchInput): Indicator[] {
  const out: Indicator[] = [];
  if (r.screening && r.screening > 0) {
    out.push({ key: "screening", label: "Wealth screening", low: r.screening * 0.75, high: r.screening * 1.25, strength: "strong", why: `A screening vendor estimated ${$(r.screening)}. Treated as plus or minus 25%.` });
  }
  if (r.realEstate && r.realEstate > 0) {
    const multi = r.properties >= 2;
    out.push({
      key: "realEstate",
      label: "Real estate",
      low: r.realEstate * 0.05,
      high: r.realEstate * (multi ? 0.15 : 0.1),
      strength: "medium",
      why: `${$(r.realEstate)} in property${r.properties > 1 ? ` across ${r.properties} properties` : ""}. Rule of thumb: 5 to 10% of real estate value over five years${multi ? ", up to 15% with a second home, which signals wealth beyond the primary residence" : ""}. Mortgages are not public, so this is a rough guide.`,
    });
  }
  if (r.stock && r.stock > 0) {
    out.push({ key: "stock", label: "Public stock holdings", low: r.stock * 0.05, high: r.stock * 0.1, strength: "strong", why: `${$(r.stock)} in stock reported in SEC filings. 5 to 10% of known holdings over five years; appreciated stock is also an ideal gift asset.` });
  }
  if (r.business && r.business > 0) {
    out.push({ key: "business", label: "Business ownership or sale", low: r.business * 0.05, high: r.business * 0.1, strength: "strong", why: `${$(r.business)} in business value or sale proceeds. 5 to 10% over five years. A recent sale (a liquidity event) is the best window for a gift.` });
  }
  if (r.foundation && r.foundation > 0) {
    out.push({ key: "foundation", label: "Family foundation", low: r.foundation * 0.05, high: r.foundation * 0.25, strength: "strong", why: `A family foundation with ${$(r.foundation)} in assets must give out about 5% a year: up to 25% over five years, shared among all its grantees.` });
  }
  const pub = Math.max(0, ...r.publicGifts.map((g) => g.amount || 0));
  const largest = Math.max(pub, r.largestGift || 0);
  if (largest > 0) {
    const where = pub >= (r.largestGift || 0) ? `to ${r.publicGifts.find((g) => g.amount === pub)?.org || "another organization"}` : "to your organization";
    out.push({ key: "giving", label: "Giving history", low: largest * 3, high: largest * 10, strength: "strong", why: `Largest known gift ${$(largest)} ${where}. People usually give their largest gifts to their top priority: 3 to 10 times their largest known gift over five years.` });
  }
  if (CAREER_RANGE[r.career]) {
    const [low, high] = CAREER_RANGE[r.career];
    out.push({ key: "career", label: "Career", low, high, strength: "weak", why: `${CAREERS.find(([k]) => k === r.career)?.[1]}. Titles say little about wealth on their own; used only when nothing better is known.` });
  }
  return out;
}

export function rate(r: ResearchInput): Rating {
  const all = indicators(r);
  // Weak evidence (career) only counts when there is nothing better.
  const used = all.some((i) => i.strength !== "weak") ? all.filter((i) => i.strength !== "weak") : all;
  let low = used.length ? Math.max(...used.map((i) => i.low)) : 0;
  const high = used.length ? Math.max(...used.map((i) => i.high)) : 0;
  low = Math.min(low, high);
  const estimate = used.length ? niceAmount(Math.sqrt(Math.max(low, 1) * high)) : 0;
  const rating = RATINGS.find((x) => estimate >= x.min)!;
  const kinds = new Set(used.filter((i) => i.strength !== "weak").map((i) => i.key)).size;
  const sourced = r.sources.filter((s) => s.url).length;
  let confidence: Rating["confidence"] = kinds === 0 ? (used.length ? "Low" : "None") : kinds === 1 ? "Low" : kinds === 2 ? "Medium" : "High";
  let confidenceWhy =
    kinds === 0 ? (used.length ? "Based on career alone." : "No wealth or giving signals yet.")
    : `${kinds} independent ${kinds === 1 ? "signal" : "signals"}.`;
  if (confidence !== "None" && sourced < 2) {
    if (confidence === "High") confidence = "Medium";
    confidenceWhy += ` ${sourced ? "Only one source is" : "No sources are"} recorded; add at least two so others can verify.`;
  }
  return { indicators: all, low, high, estimate, letter: estimate ? rating.letter : "–", band: estimate ? rating.label : "Not rated", confidence, confidenceWhy };
}

export type NextStep = { title: string; detail: string; lessons: number[] };

/**
 * The next step once research is done, from capacity, inclination (affinity),
 * confidence and stage. Lesson numbers are positions in Academy Module 31.
 */
export function researchNextStep(o: { rating: Rating; affinity: number; stage: string; age: number | null; career: string; foundation: number | null }): NextStep[] {
  const { rating, affinity } = o;
  const steps: NextStep[] = [];
  const share = affinity >= 75 ? 1 : affinity >= 55 ? 0.6 : affinity >= 35 ? 0.35 : 0.2;
  const ask = niceAmount(rating.estimate * share);
  if (rating.confidence === "None" || rating.confidence === "Low") {
    steps.push({ title: "Confirm who they are and add sources", detail: "Make sure every record belongs to this person (common names are the biggest research error), then find a second independent signal: property, SEC filings, a foundation 990-PF or gifts listed in annual reports.", lessons: [1, 3] });
  }
  if (rating.estimate >= 100_000 && affinity < 35) {
    steps.push({ title: "Book a qualification visit, not an ask", detail: "The capacity is there, but the connection isn't yet. Use the visit to learn what they care about and whether this organization is among their priorities. Set a time limit: if nothing changes in two or three contacts, move on.", lessons: [4, 5] });
  } else if (rating.estimate >= 100_000 && affinity < 55) {
    steps.push({ title: "Cultivate toward an ask", detail: `Involve them in something tied to their interests (a tour, a briefing, a role) and test interest in a priority. A first ask in the range of ${$(niceAmount(rating.estimate * 0.2))} to ${$(ask)} is realistic once interest is confirmed.`, lessons: [4] });
  } else if (rating.estimate >= 25_000 && affinity >= 55) {
    steps.push({
      title: o.stage === "ASK_READY" || o.stage === "ASKED" ? "Prepare the ask" : "Move toward an ask",
      detail: `Capacity and connection are both there. A suggested ask is about ${$(ask)} (rated ${rating.letter}, ${rating.band}), paid over up to five years. Rehearse it on the Prepare page before the meeting.`,
      lessons: [2, 4],
    });
  } else if (rating.estimate > 0 && rating.estimate < 25_000) {
    steps.push({ title: "Keep in annual and leadership giving", detail: "Research doesn't show major gift capacity. Thank them well, invite an upgrade and watch for signals like a business sale or inheritance.", lessons: [4] });
  }
  if (o.foundation && o.foundation > 0) steps.push({ title: "Look at the family foundation", detail: "Read its 990-PF for past grants, typical size and who decides. A gift can come partly from the foundation and partly from the family.", lessons: [2] });
  if ((o.age ?? 0) >= 70 || o.career === "retired") steps.push({ title: "Raise planned giving options", detail: "Assets often matter more than income at this stage. A bequest, IRA gift or gift annuity may let them give more than an outright gift.", lessons: [4] });
  return steps;
}

/** Validates and cleans AI or form input for public gifts and sources. */
export function cleanGifts(x: unknown): PublicGift[] {
  if (!Array.isArray(x)) return [];
  return x
    .map((g) => ({ org: String(g?.org ?? "").slice(0, 120).trim(), amount: Math.max(0, Number(g?.amount) || 0), year: Number(g?.year) || null }))
    .filter((g) => g.org && g.amount > 0)
    .slice(0, 20);
}

export function cleanSources(x: unknown): Source[] {
  if (!Array.isArray(x)) return [];
  return x
    .map((s) => ({ label: String(s?.label ?? "").slice(0, 160).trim(), url: String(s?.url ?? "").trim() }))
    .filter((s) => s.label || /^https:\/\//.test(s.url))
    .map((s) => ({ ...s, url: /^https:\/\/[^\s]+$/.test(s.url) ? s.url.slice(0, 500) : "" }))
    .slice(0, 20);
}
