"use server";
// Saving a flight-simulator scenario. The range is worked out again here from the campaign's own data, so a saved
// scenario always matches the assumptions it records.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canSimulateCampaign } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { todayUTC } from "@/lib/dates";
import { simData } from "@/lib/flightsim-data";
import { BASELINE, SIM_STAGES, simulate, type Assumptions, type Levers } from "@/lib/flightsim";
import type { FormState } from "./actions";

const num = (v: unknown, lo: number, hi: number, dflt: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };

export async function saveScenario(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("PIPELINE");
  if (!canSimulateCampaign(s)) return { error: "The campaign simulator is for vice presidents and AVPs." };
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  if (name.length < 2) return { error: "Give the scenario a name, e.g. \"Two more officers\"." };
  let raw: { levers?: Partial<Levers>; assumptions?: Partial<Assumptions>; perOfficerYear?: number };
  try { raw = JSON.parse(String(fd.get("state") ?? "{}")); } catch { return { error: "Something went wrong reading the scenario. Try again." }; }
  const today = todayUTC();
  const d = await simData(s.org.id, today);
  const l: Levers = {
    closeRate: num(raw.levers?.closeRate, -0.5, 0.5, 0), askSize: num(raw.levers?.askSize, -0.5, 1, 0),
    pace: num(raw.levers?.pace, 0.5, 2, 1), addOfficers: Math.round(num(raw.levers?.addOfficers, 0, 10, 0)), slip: num(raw.levers?.slip, 0, 0.8, 0),
  };
  const a: Assumptions = {
    rate: Object.fromEntries(SIM_STAGES.map((k) => [k, num(raw.assumptions?.rate?.[k], 0, 0.95, d.assumptions.rate[k])])) as Assumptions["rate"],
    months: Object.fromEntries(SIM_STAGES.map((k) => [k, num(raw.assumptions?.months?.[k], 0, 60, d.assumptions.months[k])])) as Assumptions["months"],
    realized: num(raw.assumptions?.realized, 0.1, 1.5, d.assumptions.realized),
  };
  const input = { ...d.input, perOfficerYear: Math.round(num(raw.perOfficerYear, 0, 1e9, d.input.perOfficerYear)) };
  const r = simulate(input, a, l);
  const changed = JSON.stringify(l) !== JSON.stringify(BASELINE);
  await db.campaignScenario.create({
    data: {
      campaignId: (await db.campaign.findUniqueOrThrow({ where: { orgId: s.org.id }, select: { id: true } })).id,
      name, note: String(fd.get("note") ?? "").trim().slice(0, 2000),
      inputs: { levers: l, assumptions: a, perOfficerYear: input.perOfficerYear },
      result: { low: Math.round(r.low), mid: Math.round(r.mid), high: Math.round(r.high), committed: Math.round(d.input.committed), goal: d.input.goal, end: d.input.end.toISOString().slice(0, 10), baseline: !changed },
      createdById: s.user.id, createdByName: s.user.name ?? "",
    },
  });
  await audit(s, "campaign.scenario", "", name);
  revalidatePath("/campaign/simulator");
  return { ok: `Saved "${name}". Compare it with what actually happens in the list below.` };
}

export async function deleteScenario(fd: FormData) {
  const s = await requireFeature("PIPELINE");
  if (!canSimulateCampaign(s)) return;
  await db.campaignScenario.deleteMany({ where: { id: String(fd.get("id") ?? ""), campaign: { orgId: s.org.id } } });
  revalidatePath("/campaign/simulator");
}
