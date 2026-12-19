// The giving vehicles guide and the scenario practice bank (static content).
import vehicles from "../../prisma/academy/vehicles.json";
import s1 from "../../prisma/academy/scenarios-1.json";
import s2 from "../../prisma/academy/scenarios-2.json";
import s3 from "../../prisma/academy/scenarios-3.json";
import s4 from "../../prisma/academy/scenarios-4.json";
import s5 from "../../prisma/academy/scenarios-5.json";

export type Vehicle = {
  key: string; name: string; category: string; what: string; howItWorks: string; bestWhen: string[]; avoidWhen: string[];
  donorProfile: string; taxNote: string; typicalSize: string; whoToInvolve: string; timeline: string; scenario: string; sayItLikeThis: string;
};
export type Scenario = { category: string; title: string; situation: string; question: string; choices: string[]; answer: number; why: string };

export const VEHICLES = vehicles as Vehicle[];
export const VEHICLE_CATEGORIES = [...new Set(VEHICLES.map((v) => v.category))];
export const SCENARIOS = [...s1, ...s2, ...s3, ...s4, ...s5] as Scenario[];
export const SCENARIO_CATEGORIES = [...new Set(SCENARIOS.map((s) => s.category))];
export const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
