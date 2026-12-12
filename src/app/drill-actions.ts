"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { aiEnabled, askClaude } from "@/lib/ai";
import { checkDrill, DRILLS } from "@/lib/coach";

export type DrillResult = { score: number; notes: string[]; better: string; model: string } | { error: string } | undefined;

const SCHEMA = { type: "object", additionalProperties: false, required: ["score", "notes", "better"], properties: { score: { type: "integer" }, notes: { type: "array", items: { type: "string" } }, better: { type: "string" } } } as const;

/** Scores one drill answer (AI when configured, otherwise a quick rule check) and records it as practice. */
export async function scoreDrill(_: DrillResult, fd: FormData): Promise<DrillResult> {
  const s = await requireFeature("SIMULATOR");
  const d = DRILLS[String(fd.get("skill") ?? "")];
  const answer = String(fd.get("answer") ?? "").trim().slice(0, 1200);
  if (!d) return { error: "Choose a skill to practise." };
  if (answer.split(/\s+/).length < 3) return { error: "Write what you would actually say, in a sentence or two." };
  let res = { ...checkDrill(d, answer), better: d.model };
  if (aiEnabled()) {
    const out = await askClaude({
      tier: "fast",
      system: `You coach nonprofit gift officers. Score one short answer from 0 to 100 on this skill: ${d.skill}. The task was: ${d.task} Be specific and kind. notes: at most 3 short sentences. better: one improved line in their voice, under 40 words.`,
      messages: [{ role: "user", content: `Donor said: "${d.donor}"\nGift officer answered: "${answer}"` }],
      schema: SCHEMA as unknown as Record<string, unknown>,
      maxTokens: 500,
    });
    try { const j = JSON.parse(out ?? ""); if (typeof j.score === "number") res = { score: Math.max(0, Math.min(100, j.score)), notes: j.notes ?? [], better: j.better || d.model }; } catch {}
  }
  await db.simSession.create({
    data: {
      userId: s.user.id, orgId: s.org.id, engine: "drill", persona: { drill: d.skill, name: "Drill" },
      transcript: [{ role: "donor", text: d.donor }, { role: "you", text: answer }],
      score: res.score, endedAt: new Date(),
      feedback: { score: res.score, summary: `Drill: ${d.skill}`, categories: [{ name: d.skill, score: Math.round(res.score / 10), note: res.notes[0] ?? "" }], strengths: [], improve: res.notes, betterLine: res.better },
    },
  });
  revalidatePath("/simulator");
  return { ...res, model: d.model };
}
