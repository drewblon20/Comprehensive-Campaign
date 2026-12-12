// Ways to give that fit a donor's situation, from what's on their record.
// Rule-based and conservative: each suggestion says why, and points to the
// Giving vehicles guide. Tax specifics are left to the donor's advisor.
import type { Stage } from "@prisma/client";

export type WayToGive = { key: string; name: string; why: string };

export type GiverFacts = {
  stage: Stage;
  age: number | null;
  lifetimeGiving: number;
  largestGift: number;
  giftYears: number;
  capacity: number | null;
  ask: number;
  employer: string;
  /** Has stock, a business or real estate signals from research. */
  assets?: { stock?: boolean; business?: boolean; realEstate?: boolean };
};

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

export function waysToGive(f: GiverFacts, max = 4): WayToGive[] {
  const out: WayToGive[] = [];
  const add = (key: string, name: string, why: string) => { if (!out.some((w) => w.key === key)) out.push({ key, name, why }); };
  const big = (f.capacity ?? 0) >= 100_000 || f.ask >= 50_000;
  const roomToGrow = f.capacity ? f.largestGift < f.capacity * 0.25 : false;

  if (f.age !== null && f.age >= 71) add("ira-qcd", "Give from an IRA", `At ${f.age}, they can give straight from an IRA. It can count toward required withdrawals without adding to taxable income.`);
  if (f.age !== null && f.age >= 60 && (f.giftYears >= 5 || f.lifetimeGiving >= 10_000)) add("bequest", "A gift in their will", `${f.giftYears >= 5 ? `${f.giftYears} years of loyal giving` : "Steady support"} at ${f.age} is the classic sign of a future legacy gift. Ask whether they've thought about it.`);
  if (f.age !== null && f.age >= 65 && big) add("charitable-gift-annuity", "Charitable gift annuity", "Gives them fixed payments for life and a gift to you later. Appeals to donors who want income security.");
  if (roomToGrow || (f.ask && f.ask > f.largestGift * 3)) add("multi-year-pledge", "Pledge over 3–5 years", `Spreading the gift makes a bigger number possible${f.ask ? ` (for example, ${usd(f.ask / 5)} a year toward ${usd(f.ask)})` : ""}.`);
  if (f.assets?.stock || big) add("appreciated-securities", "Gift of stock", "Giving shares that have grown in value usually avoids capital gains tax, so it can cost them less than cash.");
  if (big) add("daf-grant", "Donor-advised fund", "Many donors at this level give through a donor-advised fund. Ask if they have one; grants from it are easy to recommend.");
  if (f.employer.trim()) add("matching-gift", "Employer matching gift", `Check whether ${f.employer.trim()} matches gifts. It can double what they give.`);
  if (f.assets?.business) add("closely-held-business", "Business interest", "Owners can sometimes give shares of a business, often before a sale.");
  if (f.assets?.realEstate && big) add("outright-real-estate", "Real estate", "A property they no longer need can fund a major gift.");
  if (f.stage === "CLOSED" || f.giftYears >= 3) add("endowed-gift", "Endowed fund", "A permanent fund in their name or a loved one's turns loyalty into a legacy.");
  if (!out.length) add("credit-card-and-online", "A simple first gift", "Start with a gift online or by check tied to what they care about. Starting in 2026, people who don't itemize can deduct a limited amount of cash gifts.");
  return out.slice(0, max);
}
