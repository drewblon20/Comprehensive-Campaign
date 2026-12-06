import type { Plan } from "@prisma/client";

export type PlanInfo = {
  id: Plan;
  name: string;
  /** Monthly base price in dollars */
  base: number;
  /** Staff seats included in the base price */
  included: number;
  /** Price per extra staff seat per month, or null if extra seats are not sold */
  extraSeat: number | null;
  features: string[];
};

export const PLANS: Record<Plan, PlanInfo> = {
  STARTER: {
    id: "STARTER",
    name: "Starter",
    base: 0,
    included: 2,
    extraSeat: null,
    features: ["CC Academy: 186 lessons, giving vehicles and scenarios", "Campaign overview and gift range chart", "Donor pipeline, up to 250 prospects", "Gift and pledge tracking", "Unlimited board members and volunteers"],
  },
  PRO: {
    id: "PRO",
    name: "Pro",
    base: 99,
    included: 5,
    extraSeat: 15,
    features: ["Everything in Starter, unlimited prospects", "AI donor simulator with scored debriefs", "Team readiness and assigned learning", "Podcast hosting and RSS", "AI coach and writing", "Board and volunteer training", "Email newsletters"],
  },
  CAMPAIGN: {
    id: "CAMPAIGN",
    name: "Campaign",
    base: 249,
    included: 15,
    extraSeat: 12,
    features: ["Everything in Pro", "Live streaming with live giving", "Supporter memberships", "Impact reports and donor portal", "Custom domain"],
  },
};

export const STARTER_PROSPECT_LIMIT = 250;

/** Yearly billing gives 2 months free. */
export const ANNUAL_MONTHS_CHARGED = 10;

export function monthlyPrice(plan: Plan, staffSeats: number, annual = false): number {
  const p = PLANS[plan];
  const seats = Math.max(1, Math.floor(staffSeats));
  const extra = Math.max(0, seats - p.included) * (p.extraSeat ?? 0);
  const monthly = p.base + extra;
  return annual ? (monthly * ANNUAL_MONTHS_CHARGED) / 12 : monthly;
}

/** Whether the plan allows this many staff seats. */
export function seatsAllowed(plan: Plan, staffSeats: number): boolean {
  const p = PLANS[plan];
  return p.extraSeat !== null || staffSeats <= p.included;
}
