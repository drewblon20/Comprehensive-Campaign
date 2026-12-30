// The advancement hierarchy: eight tiers from support and operations to the
// cabinet, and the functional areas that mirror it. A person's approved tier
// decides how much campaign information they see (see tierLevel).
import type { Level } from "@prisma/client";

export type Tier = {
  n: number;
  name: string;
  titles: string[];
  scope: string;
};

export const TIERS: Tier[] = [
  {
    n: 1,
    name: "Support and operations",
    titles: ["Development associate", "Advancement coordinator", "Gift processing specialist", "Prospect research analyst", "Stewardship and donor relations coordinator", "Development assistant"],
    scope: "Non-frontline support: the CRM database, gift entry, event logistics and prospect identification.",
  },
  {
    n: 2,
    name: "Entry-level frontline",
    titles: ["Assistant director of development", "Development officer / gift officer", "Leadership annual giving officer (LAGO)", "Assistant director of annual giving or alumni relations"],
    scope: "The first frontline tier: qualifying donors, discovery visits and leadership annual gifts ($1,000 to $25,000).",
  },
  {
    n: 3,
    name: "Mid-level frontline",
    titles: ["Associate director of development", "Senior development officer", "Major gift officer"],
    scope: "Manages a standard portfolio (typically 100 to 150 prospects) through cultivation, solicitation and stewardship.",
  },
  {
    n: 4,
    name: "Senior frontline / manager",
    titles: ["Director of development", "Director of major gifts", "Director of principal gifts, gift planning, CFR, annual giving or donor relations"],
    scope: "Senior individual contributor or small-team manager with a high-capacity portfolio ($50K to $1M+) or a specialized program.",
  },
  {
    n: 5,
    name: "Unit / team leader",
    titles: ["Executive director of development", "Senior director of development", "Managing director (principal gifts or regional)"],
    scope: "Leads fundraising for a whole school or college, athletics or a region; manages frontline fundraisers; reports to a dean and/or AVP.",
  },
  {
    n: 6,
    name: "Junior executive",
    titles: ["Assistant vice president (regional development, health sciences, CFR, annual giving)"],
    scope: "Oversees a cluster of colleges, a campaign pillar or a large department; manages directors and budgets.",
  },
  {
    n: 7,
    name: "Senior executive",
    titles: ["Senior associate vice president", "Associate vice president (principal gifts, central development, constituent programs, advancement services)", "Deputy vice president"],
    scope: "Directs major divisions, manages executive and senior directors, sets policy and is second-in-command to the VP.",
  },
  {
    n: 8,
    name: "Cabinet / C-suite",
    titles: ["Senior vice president for advancement", "Vice president for advancement or development", "Vice chancellor for advancement", "Chief advancement officer", "President and CEO, university foundation"],
    scope: "Sits on the president's cabinet; owns campaign strategy, foundation board governance and the institution's fundraising goals.",
  },
];

export const TIER_BY_N: Record<number, Tier> = Object.fromEntries(TIERS.map((t) => [t.n, t]));
export const tierName = (n: number | null | undefined) => (n && TIER_BY_N[n] ? `Tier ${n} · ${TIER_BY_N[n].name}` : "");
export const isTier = (n: number) => Number.isInteger(n) && n >= 1 && n <= 8;

/**
 * What each tier can see. Cabinet and senior executives see everything,
 * including Leadership; junior executives and unit leaders see team activity;
 * frontline officers and support staff (who run the data) see all prospects;
 * entry-level officers see their own portfolio.
 */
export function tierLevel(n: number): Level {
  if (n >= 7) return "EXECUTIVE";
  if (n >= 5) return "DIRECTOR";
  if (n === 2) return "ASSOCIATE";
  return "OFFICER";
}

export const TIER_OPTS: [string, string][] = TIERS.map((t) => [String(t.n), `${t.n}. ${t.name}`]);

export type Area = { name: string; short: string; ladder: string; what: string };

/** The functional areas of advancement. Used as each person's team. */
export const AREAS: Area[] = [
  { name: "Leadership", short: "Leadership", ladder: "AVP → Deputy VP → VP / Chief advancement officer", what: "The advancement cabinet: campaign strategy, budgets, the foundation board and the president's fundraising agenda." },
  { name: "Major Gifts", short: "Major gifts", ladder: "Development officer → Major gift officer → Director → Senior / Executive director → AVP for central or regional development", what: "Frontline fundraisers who carry portfolios of individual donors who can give $25,000 to $1M+, often assigned to a college, program or region." },
  { name: "Principal Gifts", short: "Principal gifts", ladder: "Principal gifts officer → Director of principal gifts → Senior director → Executive director → AVP for principal gifts", what: "The institution's very largest relationships ($1M to $100M+). Small portfolios, long cultivation, close work with the president and deans." },
  { name: "Gift Planning", short: "Gift planning", ladder: "Planned giving officer → Associate director → Director of gift planning → Senior director → Executive director / AVP for estate and gift planning", what: "Bequests, charitable gift annuities, trusts, retirement-account gifts and gifts of property or stock, often in partnership with donors' advisors." },
  { name: "Corporate and Foundation Relations", short: "CFR", ladder: "CFR officer → Associate director → Director of CFR → Senior director → Executive director / AVP for corporate engagement", what: "Grants and partnerships with private foundations and companies: matching faculty work to funder priorities, proposals and reporting." },
  { name: "Annual Giving", short: "Annual giving", ladder: "Annual giving coordinator → Assistant / Associate director → Director of annual giving → Senior director → AVP for annual giving", what: "Broad-based giving each year: appeals, giving days, phone and digital programs, leadership annual giving and the pipeline to major gifts." },
  { name: "Alumni Relations", short: "Alumni relations", ladder: "Alumni coordinator → Assistant / Associate director → Director of alumni relations → Senior director → Executive director / AVP for alumni engagement", what: "Keeping graduates connected through events, chapters, volunteering and communications; engagement is the foundation for later giving." },
  { name: "Advancement Services", short: "Advancement services", ladder: "Prospect research analyst / Gift specialist → Associate director → Director of prospect development or advancement operations → Senior director → AVP for advancement services / COO", what: "The engine room: the CRM, gift processing and receipting, prospect research and management, data, reporting and compliance." },
  { name: "Donor Relations and Stewardship", short: "Donor relations", ladder: "Stewardship coordinator → Associate director → Director of donor relations → Senior director", what: "Thanking, recognition, endowment and impact reporting, and the experiences that lead donors to give again." },
  { name: "Communications and Marketing", short: "Communications", ladder: "Coordinator → Manager → Director of advancement communications → Senior director", what: "Campaign messaging, the case for support, proposals, digital and print, and stories of impact." },
  { name: "Board", short: "Board", ladder: "", what: "Trustees and campaign cabinet members who give, open doors and help ask." },
  { name: "Volunteers", short: "Volunteers", ladder: "", what: "Alumni and friends who help with events, calls and introductions." },
];

// The tier a job title usually means, for spotting a title and tier that
// disagree (a "Vice President" on tier 3). Most specific patterns first.
const TITLE_TIERS: [RegExp, number][] = [
  [/\b(senior|sr\.?)\s+associate\s+vice\s+(president|chancellor)\b|\bdeputy\s+vice\s+(president|chancellor)\b|\bassociate\s+vice\s+(president|chancellor)\b|\bavp\b(?!.*assistant)/i, 7],
  [/\bassistant\s+vice\s+(president|chancellor)\b/i, 6],
  [/\bvice\s+(president|chancellor)\b|\bvp\b|\bsvp\b|\bchief\s+(advancement|development)\s+officer\b|\bpresident\b/i, 8],
  [/\b(executive|senior|sr\.?|managing)\s+director\b/i, 5],
  [/\bassociate\s+director\b/i, 3],
  [/\bassistant\s+director\b/i, 2],
  [/\bdirector\b/i, 4],
  [/\b(senior|sr\.?)\s+(development|gift)\s+officer\b|\bmajor\s+gifts?\s+officer\b/i, 3],
  [/\b(development|gift|giving)\s+officer\b|\blago\b/i, 2],
  [/\b(coordinator|assistant|associate|specialist|analyst)\b/i, 1],
];

/** The tier a title usually means, or null when the title says nothing clear. */
export function tierFromTitle(title: string): number | null {
  const t = title.trim();
  if (!t) return null;
  for (const [re, n] of TITLE_TIERS) if (re.test(t)) return n;
  return null;
}

/**
 * A short warning when a title and tier are two or more tiers apart. Titles
 * vary between institutions, so a one-tier gap is normal and not flagged.
 */
export function tierMismatch(title: string, tier: number): string | null {
  const want = tierFromTitle(title);
  if (want === null || !isTier(tier) || Math.abs(want - tier) < 2) return null;
  return `This title usually means tier ${want} (${TIER_BY_N[want].name.toLowerCase()}), but their tier is set to ${tier}.`;
}
