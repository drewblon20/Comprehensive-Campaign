"use server";

import { revalidatePath } from "next/cache";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiEnabled, askClaude } from "@/lib/ai";
import { SCENARIO_CATEGORIES, SCENARIOS } from "@/lib/guides";
import { scenariosOn } from "@/lib/content-server";
import { GEN_PER_DAY, parseGenerated, SCENARIO_SCHEMA, scenarioSystem } from "@/lib/scenario-gen";
import { tierName } from "@/lib/hierarchy";
import type { FormState } from "./actions";

/** Saves that someone answered a scenario, and whether they got it right the first time. */
export async function recordScenario(key: string, correct: boolean) {
  const s = await requireFeature("ACADEMY");
  if (!/^(bank:\d{1,4}|gen:[a-z0-9]{10,40})$/.test(key)) return;
  await db.scenarioAnswer.upsert({ where: { userId_key: { userId: s.user.id, key } }, create: { userId: s.user.id, key, correct }, update: {} });
}

/** Writes new scenarios for an area once the built-in ones are done. */
export async function generateScenarios(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("ACADEMY");
  const category = String(fd.get("category") ?? "");
  if (!SCENARIO_CATEGORIES.includes(category) || !scenariosOn(s.org.content, category)) return { error: "Choose an area." };
  const bankKeys = SCENARIOS.map((x, i) => ({ x, key: `bank:${i + 1}` })).filter((b) => b.x.category === category).map((b) => b.key);
  const answered = await db.scenarioAnswer.count({ where: { userId: s.user.id, key: { in: bankKeys } } });
  if (answered < bankKeys.length) return { error: `Finish the ${bankKeys.length} scenarios in this area first (${answered} done).` };
  const mine = await db.generatedScenario.findMany({ where: { userId: s.user.id, category }, select: { id: true, title: true } });
  const open = await db.scenarioAnswer.count({ where: { userId: s.user.id, key: { in: mine.map((m) => `gen:${m.id}`) } } });
  if (mine.length - open >= 5) return { error: "Answer the new scenarios you already have before making more." };
  if (!aiEnabled()) return { error: "New scenarios are written by AI, which turns on when your administrator adds the AI key." };
  const today = await db.generatedScenario.count({ where: { userId: s.user.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= GEN_PER_DAY * 5) return { error: "You've made plenty of new scenarios today. Come back tomorrow for more." };
  const m = await db.membership.findUnique({ where: { userId_orgId: { userId: s.user.id, orgId: s.org.id } }, select: { tier: true, title: true } });
  const level = [m?.title, m?.tier ? tierName(m.tier) : ""].filter(Boolean).join(", ") || "a fundraiser";
  const avoid = [...SCENARIOS.filter((x) => x.category === category).map((x) => x.title), ...mine.map((x) => x.title)];
  const text = await askClaude({
    tier: "smart",
    system: scenarioSystem(category, level, avoid),
    messages: [{ role: "user", content: `Write the next ${5} scenarios for "${category}".` }],
    maxTokens: 6000,
    effort: "low",
    schema: SCENARIO_SCHEMA as unknown as Record<string, unknown>,
  });
  const list = text ? parseGenerated(text, category) : [];
  if (!list.length) return { error: "The AI couldn't write scenarios just now. Try again in a minute." };
  await db.generatedScenario.createMany({ data: list.map((x) => ({ userId: s.user.id, category, title: x.title, situation: x.situation, question: x.question, choices: x.choices, answer: x.answer, why: x.why })) });
  revalidatePath("/learn/scenarios");
  return { ok: `${list.length} new scenarios added below.` };
}
