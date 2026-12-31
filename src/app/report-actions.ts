"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { seesAllProspects } from "@/lib/permissions";
import { aiEnabled, askClaude } from "@/lib/ai";
import { refreshMentions } from "@/lib/reports";
import { audit } from "@/lib/audit";
import { fit, KIND_CODES, type Opp } from "@/lib/engage";
import { todayUTC } from "@/lib/dates";
import type { FormState } from "./actions";

const KINDS = ["VISIT", "CALL", "EMAIL", "EVENT", "NOTE"] as const;

async function prospectFor(id: string) {
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({ where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true, name: true, campaignId: true, lastContact: true, interests: true, location: true, notes: true, alumni: true, volunteer: true, boardOrCommittee: true, stage: true, research: { select: { title: true, employer: true, career: true, affiliations: true } } } });
  if (!p) throw new Error("Prospect not found.");
  return { s, p };
}

const TIDY_SCHEMA = { type: "object", additionalProperties: false, required: ["summary", "nextStep"], properties: { summary: { type: "string" }, nextStep: { type: "string" } } } as const;

/** Saves a contact report, connects anyone it names, and updates the last contact date. */
export async function saveReport(_: FormState, fd: FormData): Promise<FormState> {
  const r = z.object({
    prospectId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date"),
    kind: z.enum(KINDS),
    summary: z.string().trim().min(10, "Write at least a sentence about what happened").max(6000),
    nextStep: z.string().trim().max(300).default(""),
    followUpOn: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Choose a valid follow-up date").default(""),
  }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0].message };
  const { s, p } = await prospectFor(r.data.prospectId);
  const date = new Date(r.data.date + "T00:00:00Z");
  if (date > new Date(todayUTC().getTime() + 86_400_000)) return { error: "The date can't be in the future." };
  const followUpOn = r.data.followUpOn ? new Date(r.data.followUpOn + "T00:00:00Z") : null;
  if (followUpOn && followUpOn < todayUTC()) return { error: "The follow-up date should be today or later." };
  let { summary, nextStep } = r.data;
  let tidied = false;
  if (fd.get("tidy") === "on" && aiEnabled()) {
    const out = await askClaude({
      tier: "fast",
      system: "You turn a gift officer's rough notes into a clear contact report for a donor record. Keep every fact and name exactly as given; add nothing. Write 2 to 6 plain sentences in the past tense. Leave out sensitive personal details (health, religion, politics, family disputes). nextStep: one concrete action with a timeframe, from the notes, or an empty string.",
      messages: [{ role: "user", content: `Notes:\n${summary}\n\nNext step they wrote: ${nextStep || "(none)"}` }],
      schema: TIDY_SCHEMA as unknown as Record<string, unknown>,
      maxTokens: 800,
    });
    try { const j = JSON.parse(out ?? ""); if (j.summary) { summary = String(j.summary).slice(0, 6000); nextStep = String(j.nextStep ?? nextStep).slice(0, 300); tidied = true; } } catch {}
  }
  const rep = await db.contactReport.create({ data: { prospectId: p.id, authorId: s.user.id, authorName: s.user.name ?? "", date, kind: r.data.kind, summary, nextStep } });
  // The report closes out the old reminder and sets the next one (or none, if the date is left empty).
  await db.prospect.update({
    where: { id: p.id },
    data: {
      ...(!p.lastContact || p.lastContact < date ? { lastContact: date } : {}),
      ...(fd.has("followUpOn") ? { followUpOn, followUpNote: followUpOn ? nextStep : "" } : {}),
    },
  });
  const links = await refreshMentions(p.campaignId, [rep.id]);
  await audit(s, "report.save", p.id, p.name);
  revalidatePath(`/pipeline/${p.id}`);
  revalidatePath("/pipeline");
  revalidatePath("/dashboard");
  return { ok: `Saved${followUpOn ? `, with a reminder for ${followUpOn.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}` : ""}${tidied ? " (tidied by AI; check it reads right)" : ""}.${links ? ` Connected ${links} ${links === 1 ? "person" : "people"} you mentioned.` : ""}` };
}

export async function deleteReport(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const rep = await db.contactReport.findUnique({ where: { id }, select: { prospectId: true, authorId: true, crmPushedId: true } });
  if (!rep) return;
  const { s, p } = await prospectFor(rep.prospectId);
  if (rep.authorId !== s.user.id && !seesAllProspects(s)) return;
  await db.contactReport.delete({ where: { id } });
  // A report already sent to Salesforce comes out of Salesforce too, at the next sync.
  if (rep.crmPushedId && /^00T[A-Za-z0-9]{12,15}$/.test(rep.crmPushedId)) {
    await db.crmConnection.updateMany({ where: { orgId: s.org.id }, data: { deleteTasks: { push: rep.crmPushedId } } });
  }
  revalidatePath(`/pipeline/${p.id}`);
}

const WAYS_SCHEMA = { type: "object", additionalProperties: false, required: ["ideas"], properties: { ideas: { type: "array", items: { type: "object", additionalProperties: false, required: ["idea", "why"], properties: { idea: { type: "string" }, why: { type: "string" } } } } } } as const;

/** AI ideas for getting this person involved, from what we know about them and what's going on at the organization. */
export async function suggestWays(_: FormState, fd: FormData): Promise<FormState> {
  const { s, p } = await prospectFor(String(fd.get("prospectId") ?? ""));
  const opps = await db.opportunity.findMany({ where: { orgId: s.org.id, OR: [{ date: null }, { date: { gte: todayUTC() } }] }, orderBy: { date: "asc" }, take: 40 });
  const person = { id: p.id, name: p.name, location: p.location, interests: [p.interests, p.research?.affiliations].filter(Boolean).join(", "), notes: p.notes, alumni: p.alumni, volunteer: p.volunteer, boardOrCommittee: p.boardOrCommittee, career: p.research?.career ?? "", employer: p.research?.employer ?? "" };
  const fits = opps.map((o) => ({ o, m: fit(o as Opp, person) })).filter((x) => x.m.score > 0).sort((a, b) => b.m.score - a.m.score);
  if (!aiEnabled()) {
    if (!fits.length) return { ok: "No listed opportunities match yet. Add events, trips and volunteer roles under Donors › Ways to engage, and add this person's interests." };
    return { ok: "Best fits from your list: " + fits.slice(0, 3).map((x) => `${x.o.title} (${x.m.why.join("; ")})`).join(" · ") };
  }
  const reports = await db.contactReport.findMany({ where: { prospectId: p.id }, orderBy: { date: "desc" }, take: 5, select: { date: true, summary: true } });
  const out = await askClaude({
    tier: "fast",
    system: "You are an experienced advancement officer. Suggest 3 to 5 specific, realistic ways to engage one donor more deeply, before any ask. Prefer the organization's listed opportunities when they fit and name them exactly. Otherwise suggest concrete ideas (a student or patient meeting, a faculty or physician briefing, hosting an event, a volunteer or advisory role, a peer introduction). Use only the facts given; don't invent facts about the person. Each idea one sentence, each why one short sentence.",
    messages: [{ role: "user", content: JSON.stringify({ person: { location: person.location, interests: person.interests, career: person.career, alumni: person.alumni, volunteer: person.volunteer, board: person.boardOrCommittee, stage: p.stage, recentContact: reports.map((r) => r.summary.slice(0, 400)) }, opportunities: opps.map((o) => ({ title: o.title, kind: o.kind, date: o.date?.toISOString().slice(0, 10) ?? null, location: o.location, tags: o.tags })) }) }],
    schema: WAYS_SCHEMA as unknown as Record<string, unknown>,
    maxTokens: 1200,
  });
  try {
    const j = JSON.parse(out ?? "") as { ideas: { idea: string; why: string }[] };
    if (j.ideas?.length) return { ok: j.ideas.map((x, i) => `${i + 1}. ${x.idea} ${x.why}`).join("\n") };
  } catch {}
  return { error: "The AI couldn't suggest ideas just now. Try again in a minute." };
}

/** Adds an opportunity (event, trip, volunteer role...) to the organization's list. */
export async function saveOpportunity(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("PIPELINE");
  const r = z.object({
    title: z.string().trim().min(3, "Give it a title").max(140),
    kind: z.enum(KIND_CODES),
    amount: z.string().trim().max(20).default(""),
    priorityId: z.string().trim().max(40).default(""),
    date: z.string().optional(),
    location: z.string().trim().max(80).default(""),
    tags: z.string().trim().max(200).default(""),
    description: z.string().trim().max(1000).default(""),
    contact: z.string().trim().max(120).default(""),
  }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0].message };
  const d = r.data.date && /^\d{4}-\d{2}-\d{2}$/.test(r.data.date) ? new Date(r.data.date + "T00:00:00Z") : null;
  const amount = Number(r.data.amount.replace(/[$,\s]/g, "")) || null;
  if (r.data.kind === "GIFT" && !amount) return { error: "Add the gift amount for a giving opportunity (for example 50000)." };
  const priorityId = r.data.priorityId ? (await db.priority.findFirst({ where: { id: r.data.priorityId, campaign: { orgId: s.org.id } }, select: { id: true } }))?.id ?? null : null;
  await db.opportunity.create({ data: { orgId: s.org.id, title: r.data.title, kind: r.data.kind, date: d, location: r.data.location, tags: r.data.tags, description: r.data.description, contact: r.data.contact, amount: r.data.kind === "GIFT" ? amount : null, priorityId } });
  revalidatePath("/engage");
  return { ok: "Added. Matching donors appear below it." };
}

export async function deleteOpportunity(fd: FormData) {
  const s = await requireFeature("PIPELINE");
  await db.opportunity.deleteMany({ where: { id: String(fd.get("id") ?? ""), orgId: s.org.id } });
  revalidatePath("/engage");
}

/** Clears Salesforce's refusal on a report so the next sync sends it again (after the problem is fixed there). */
export async function retryReportSend(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const rep = await db.contactReport.findUnique({ where: { id }, select: { prospectId: true, authorId: true } });
  if (!rep) return;
  const { s, p } = await prospectFor(rep.prospectId);
  if (rep.authorId !== s.user.id && !seesAllProspects(s)) return;
  await db.contactReport.update({ where: { id }, data: { pushError: "" } });
  revalidatePath(`/pipeline/${p.id}`);
}
