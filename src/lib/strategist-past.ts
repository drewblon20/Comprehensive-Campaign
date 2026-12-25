import "server-only";
import { db } from "@/lib/db";
import { FOCUSES, type PastPlan, type StrategistPlan, type StrategistSetup } from "@/lib/strategist";

/** This person's last three finished sessions that produced a plan, newest first. Only ever read for the same person. */
export async function pastPlans(userId: string, orgId: string): Promise<{ id: string; strategist: StrategistSetup["strategist"]; plan: PastPlan }[]> {
  const rows = await db.simSession.findMany({ where: { userId, orgId, mode: "strategist", endedAt: { not: null } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, persona: true, feedback: true, createdAt: true } });
  const out: { id: string; strategist: StrategistSetup["strategist"]; plan: PastPlan }[] = [];
  for (const r of rows) {
    const plan = (r.feedback as { plan?: StrategistPlan | null } | null)?.plan;
    if (!plan || (!plan.summary && !plan.steps?.length)) continue;
    const p = r.persona as unknown as StrategistSetup;
    out.push({ id: r.id, strategist: p.strategist, plan: { date: r.createdAt.toLocaleDateString("en-US", { month: "long", day: "numeric" }), focus: FOCUSES.find((f) => f[0] === p.focus)?.[1] ?? "a session", summary: plan.summary ?? "", steps: plan.steps ?? [] } });
    if (out.length === 3) break;
  }
  return out;
}

