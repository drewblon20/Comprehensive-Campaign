"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { pastPlans } from "@/lib/strategist-past";
import { donorRecord, portfolio } from "@/lib/handoff-data";
import { DONOR_STRATEGY_SCHEMA, DONOR_STRATEGY_SYSTEM, historyText, portfolioText } from "@/lib/handoff";
import { seesAllProspects } from "@/lib/permissions";
import { todayUTC } from "@/lib/dates";
import { audit } from "@/lib/audit";
import { requireFeature } from "@/lib/auth";
import type { FormState } from "./actions";
import type { Line } from "@/lib/simulator";
import { askClaude, aiEnabled } from "@/lib/ai";
import { callPlan } from "@/lib/coldcall";
import { deleteVideo, endVideo, fetchTranscript, startStrategistVideo, sweepOpenVideos, videoEnabled } from "@/lib/tavus";
import { docsNote, FOCUSES, PLAN_SCHEMA, ROLES, SESSIONS_PER_PERSON, STRATEGIST_MINUTES, planFrom, strategistGreeting, strategistName, strategistPrompt, type StrategistPlan, type StrategistSetup } from "@/lib/strategist";
import { loadKnowledge } from "./sim-actions";
import { hadAllOfLastMonth, monthStart, withRollover } from "@/lib/rollover";

/** Strategist sessions this person started in a calendar month (0 = this month, 1 = last month). */
export async function strategistSessionsThisMonth(userId: string, orgId: string, monthsAgo = 0): Promise<number> {
  return db.simSession.count({ where: { userId, orgId, mode: "strategist", videoStart: { gte: monthStart(monthsAgo), lt: monthStart(monthsAgo - 1) } } });
}

/** This month's strategist sessions for one person: the plan's number plus unused sessions carried from last month. */
export async function strategistAllowance(userId: string, orgId: string, features: readonly string[]): Promise<{ allowed: number; carried: number }> {
  const base = SESSIONS_PER_PERSON[callPlan(features)];
  const m = await db.membership.findFirst({ where: { userId, orgId }, select: { createdAt: true } });
  if (!m || !hadAllOfLastMonth(m.createdAt)) return { allowed: base, carried: 0 };
  const allowed = withRollover(base, await strategistSessionsThisMonth(userId, orgId, 1));
  return { allowed, carried: allowed - base };
}

/** Books a video session with the strategist, within the person's monthly allowance. */
export async function startStrategist(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("SIMULATOR");
  if (!videoEnabled() || !s.org.features.includes("SIMULATOR_VIDEO")) return { error: "The video strategist isn't turned on for your organization." };
  const { allowed } = await strategistAllowance(s.user.id, s.org.id, s.org.features);
  if ((await strategistSessionsThisMonth(s.user.id, s.org.id)) >= allowed) return { error: `You've used your ${allowed} strategist session${allowed === 1 ? "" : "s"} this month. New sessions arrive on the 1st.` };
  const today = await db.simSession.count({ where: { userId: s.user.id, mode: "strategist", createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= 3) return { error: "You've started 3 strategist sessions today. Come back tomorrow." };

  const v = (k: string) => String(fd.get(k) ?? "").trim();
  const member = await db.membership.findFirst({ where: { userId: s.user.id, orgId: s.org.id }, select: { title: true, team: true } });
  const role = ROLES.find((r) => r.key === v("role"))?.key ?? ROLES.find((r) => r.key === member?.team)?.key ?? "Major Gifts";
  const focus = FOCUSES.find((f) => f[0] === v("focus"))?.[0] ?? "situation";
  const g = v("face");
  const past = await pastPlans(s.user.id, s.org.id);
  // The same strategist as last time, unless they asked for a different face.
  const prev = past[0]?.strategist;
  const keep = prev && (g === "" || g === prev.gender);
  const setup: StrategistSetup = {
    strategist: keep ? prev : strategistName(g === "woman" || g === "man" ? g : ""),
    role,
    focus,
    situation: v("situation").slice(0, 1200),
    person: { name: s.user.name || "there", title: member?.title ?? "" },
  };
  // A real donor, if they chose one they can see: the strategist reads the full record, every officer's history included.
  const donors: { donor?: string; portfolio?: string } = {};
  const pid = v("prospectId");
  if (pid) {
    const ok = await db.prospect.findFirst({ where: { id: pid, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true } });
    const rec = ok ? await donorRecord(pid, s.org.id) : null;
    if (rec) { setup.prospectId = rec.id; setup.prospectName = rec.facts.name; donors.donor = historyText(rec.facts, rec.reports); }
  }
  if (focus === "onboard") {
    const mine = await portfolio(s.user.id, s.org.id);
    if (!mine.length) return { error: "You don't have any donors assigned yet. Ask your manager to assign your portfolio, then come back for the briefing." };
    donors.portfolio = portfolioText(mine);
  }
  // Documents they chose from their own library, once the strategist has read them.
  const picked = fd.getAll("doc").map(String).slice(0, 5);
  const docs = picked.length ? await db.strategistDoc.findMany({ where: { id: { in: picked }, userId: s.user.id, orgId: s.org.id, status: "ready", tavusId: { not: null } } }) : [];
  if (docs.length) setup.docs = docs.map((d) => d.name);
  const sim = await db.simSession.create({ data: { persona: setup, mode: "strategist", seat: "pro", engine: aiEnabled() ? "ai" : "practice", userId: s.user.id, orgId: s.org.id } });

  // One video at a time per person: close any earlier call they left open.
  await sweepOpenVideos({ userId: s.user.id, anyAge: true }).catch(() => 0);
  const k = await loadKnowledge(s.org.id);
  const org = await db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { strategyNotes: true } });
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const go = () => startStrategistVideo(sim.id, {
    gender: setup.strategist.gender,
    name: `Strategy session with ${setup.person.name}`,
    context: strategistPrompt(setup, k, org.strategyNotes, past.map((x) => x.plan), donors) + docsNote(setup.docs ?? []),
    greeting: strategistGreeting(setup, k.orgName, past[0]?.plan),
    minutes: STRATEGIST_MINUTES,
    documents: docs.map((d) => d.tavusId!),
  }, base);
  let r = await go();
  if ("error" in r && r.error === "busy") {
    await new Promise((ok) => setTimeout(ok, 4000));
    r = await go();
  }
  if ("error" in r) {
    await db.simSession.delete({ where: { id: sim.id } });
    return { error: r.error === "busy" ? "The video service is busy with another session. Try again in a few minutes." : "The strategist couldn't start. Try again in a minute." };
  }
  await db.simSession.update({ where: { id: sim.id }, data: { videoId: r.id, videoUrl: r.url, videoStart: new Date() } });
  if (docs.length) await db.strategistDoc.updateMany({ where: { id: { in: docs.map((d) => d.id) } }, data: { lastUsed: new Date() } });
  redirect(`/strategist/${sim.id}`);
}

async function own(id: string) {
  const s = await requireFeature("SIMULATOR");
  return db.simSession.findFirst({ where: { id, userId: s.user.id, orgId: s.org.id, mode: "strategist" } });
}

/** Adds the call's transcript, once, when the video service has it. */
async function mergeTranscript(id: string): Promise<boolean> {
  const sim = await db.simSession.findUnique({ where: { id }, select: { videoId: true, videoTranscriptAt: true, transcript: true } });
  if (!sim?.videoId || sim.videoTranscriptAt) return true;
  const lines = await fetchTranscript(sim.videoId);
  if (!lines) return false;
  await db.simSession.update({ where: { id }, data: { transcript: [...(sim.transcript as Line[]), ...lines].slice(-200), videoTranscriptAt: new Date() } });
  await deleteVideo(sim.videoId);
  return true;
}

/** Writes the plan from the session and closes it. */
async function closeSession(id: string) {
  const sim = await db.simSession.findUnique({ where: { id } });
  if (!sim || sim.endedAt) return;
  const lines = sim.transcript as Line[];
  let plan: StrategistPlan | null = null;
  if (aiEnabled() && lines.length >= 2) {
    const text = await askClaude({
      tier: "fast",
      effort: "low",
      maxTokens: 1500,
      schema: PLAN_SCHEMA as unknown as Record<string, unknown>,
      system: "You turn a coaching session between an advancement strategist and a fundraising or advancement professional into the professional's written plan. Use only what was said. Plain, specific, short.",
      messages: [{ role: "user", content: lines.map((l) => `${l.role === "you" ? "PROFESSIONAL" : "STRATEGIST"}: ${l.text}`).join("\n") }],
    });
    try { if (text) plan = JSON.parse(text) as StrategistPlan; } catch { plan = null; }
  }
  plan ??= planFrom(lines);
  // Donor strategy, drafted for the officer to review. Nothing reaches the donor's record until they save it.
  const setup = sim.persona as unknown as StrategistSetup;
  let donorDraft: { summary: string; nextStep: string } | null = null;
  if (setup.prospectId && setup.prospectName) {
    if (aiEnabled() && lines.length >= 2) {
      const out = await askClaude({ tier: "fast", effort: "low", maxTokens: 800, schema: DONOR_STRATEGY_SCHEMA as unknown as Record<string, unknown>, system: DONOR_STRATEGY_SYSTEM(setup.prospectName), messages: [{ role: "user", content: lines.map((l) => `${l.role === "you" ? "FUNDRAISER" : "STRATEGIST"}: ${l.text}`).join("\n") }] });
      try { const j = JSON.parse(out ?? ""); if (j.summary) donorDraft = { summary: String(j.summary).slice(0, 4000), nextStep: String(j.nextStep ?? "").slice(0, 300) }; } catch { donorDraft = null; }
    }
    if (!donorDraft && plan?.summary) donorDraft = { summary: plan.summary, nextStep: plan.steps[0] ?? "" };
  }
  await db.simSession.update({ where: { id }, data: { endedAt: new Date(), feedback: { plan, ...(donorDraft ? { donorDraft } : {}) } } });
  revalidatePath("/strategist");
}

/** Ends the session. The plan follows once the transcript arrives. */
export async function endStrategist(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const sim = await own(id);
  if (!sim || sim.endedAt) redirect(`/strategist/${id}`);
  if (sim.videoId && !sim.videoEnd) {
    await endVideo(sim.videoId);
    await db.simSession.update({ where: { id }, data: { videoEnd: new Date() } });
  }
  if (await mergeTranscript(id)) await closeSession(id);
  redirect(`/strategist/${id}`);
}

/** Polled after the call: writes the plan once the transcript arrives, or after two minutes regardless. */
export async function finishStrategist(id: string): Promise<{ done: boolean }> {
  const sim = await own(id);
  if (!sim || sim.endedAt) return { done: true };
  if (!sim.videoEnd) await db.simSession.update({ where: { id }, data: { videoEnd: new Date() } });
  const waited = Date.now() - (sim.videoEnd ?? new Date()).getTime();
  const merged = await mergeTranscript(id);
  if (merged || waited > 120_000) {
    await closeSession(id);
    return { done: true };
  }
  return { done: false };
}

/** Saves the reviewed donor strategy from a session to the donor's record, where the next officer will find it. */
export async function saveDonorStrategy(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("SIMULATOR");
  const id = String(fd.get("id") ?? "");
  const sim = await own(id);
  if (!sim || !sim.endedAt) return { error: "The session isn't finished yet." };
  const setup = sim.persona as unknown as StrategistSetup;
  const fb = (sim.feedback ?? {}) as Record<string, unknown>;
  if (!setup.prospectId || fb.donorSaved) return { error: "Nothing to save." };
  const ok = await db.prospect.findFirst({ where: { id: setup.prospectId, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true } });
  if (!ok) return { error: "You no longer have access to this donor." };
  const summary = String(fd.get("summary") ?? "").trim().slice(0, 4000);
  const nextStep = String(fd.get("nextStep") ?? "").trim().slice(0, 300);
  if (summary.length < 10) return { error: "Write at least a sentence, or choose not to save." };
  await db.contactReport.create({ data: { prospectId: setup.prospectId, authorId: s.user.id, authorName: s.user.name ?? "", date: todayUTC(), kind: "STRATEGY", summary, nextStep } });
  await db.simSession.update({ where: { id }, data: { feedback: { ...fb, donorSaved: true } as object } });
  await audit(s, "strategy.save", setup.prospectId);
  revalidatePath(`/strategist/${id}`);
  return { ok: `Saved to ${setup.prospectName}'s record. The rest of this session stays private.` };
}

/** Chooses not to save anything from this session to the donor's record. */
export async function skipDonorStrategy(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const sim = await own(id);
  if (sim?.endedAt) await db.simSession.update({ where: { id }, data: { feedback: { ...((sim.feedback ?? {}) as object), donorSaved: "skipped" } as object } });
  redirect(`/strategist/${id}`);
}
