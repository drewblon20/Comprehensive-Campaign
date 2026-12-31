"use server";

import { MATERIALS, materialsCategory, materialsRubric, toShare } from "@/lib/materials";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { aiEnabled, askClaude } from "@/lib/ai";
import { COACH_SYSTEM, donorSystemPrompt, FEEDBACK_SCHEMA, BUILD_KINDS, PERSONALITIES, PRESETS, PURPOSES, practiceTurn, splitCouple, kindOf, institutional, kindCategory, teamReview, ruleFeedback, silentFeedback, meetingOver, isRude, LEFT_MARK, type Feedback, type Line, type Persona } from "@/lib/simulator";
import type { FormState } from "./actions";
import { personaFromProspect } from "@/lib/moves";
import { seesAllProspects } from "@/lib/permissions";
import { officerName, officerPrompt, officerReview, type OfficerReview, type OrgKnowledge } from "@/lib/officer";
import { hadAllOfLastMonth, monthStart, withRollover } from "@/lib/rollover";
import { endVideo, deleteVideo, fetchTranscript, startVideo, startOfficerVideo, sweepOpenVideos, VIDEO_ORG_MINUTES, videoEnabled } from "@/lib/tavus";
import { AGE_BANDS, randomPersona, type Locks } from "@/lib/random-donor";
import { SKILLS } from "@/lib/video-practice";

const MAX_TURNS = 40;

const PersonaSchema = z.object({
  kind: z.enum(BUILD_KINDS.map((k) => k[0]) as [Persona["kind"] & string, ...(Persona["kind"] & string)[]]).default("individual"),
  orgName: z.string().trim().max(160).default(""),
  process: z.string().trim().max(400).default(""),
  spouseName: z.string().trim().max(80).default(""),
  spouseGender: z.enum(["woman", "man", ""]).default(""),
  spouseAge: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(18).max(110).nullable()).default(null),
  spouseOccupation: z.string().trim().max(160).default(""),
  spouseInterests: z.string().trim().max(300).default(""),
  spouseView: z.string().trim().max(400).default(""),
  name: z.string().trim().min(2, "Give the donor a name.").max(80),
  gender: z.enum(["woman", "man", ""]).default(""),
  age: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(18).max(110).nullable()),
  location: z.string().trim().max(80),
  occupation: z.string().trim().max(160),
  connection: z.string().trim().max(300),
  givingHistory: z.string().trim().max(400),
  largestGift: z.preprocess((v) => (v === "" || v == null ? 0 : String(v).replace(/[$,]/g, "")), z.coerce.number().min(0).max(1e10)),
  capacity: z.string().trim().max(160),
  interactions: z.string().trim().max(600),
  interests: z.string().trim().max(300),
  family: z.string().trim().max(200),
  objections: z.string().trim().max(400),
  purpose: z.enum(PURPOSES.map((p) => p[0]) as [Persona["purpose"], ...Persona["purpose"][]]),
  askAmount: z.preprocess((v) => (v === "" || v == null ? 0 : String(v).replace(/[$,]/g, "")), z.coerce.number().min(0).max(1e10)),
  designation: z.string().trim().max(200),
  personality: z.enum(PERSONALITIES.map((p) => p[0]) as [Persona["personality"], ...Persona["personality"][]]),
  difficulty: z.enum(["easy", "realistic", "tough"]),
}).superRefine((v, ctx) => {
  if (v.kind === "couple" && v.spouseName.length < 2) ctx.addIssue({ code: "custom", message: "Give the spouse a name.", path: ["spouseName"] });
  if ((v.kind === "corporate" || v.kind === "foundation") && v.orgName.length < 2) ctx.addIssue({ code: "custom", message: `Name the ${v.kind === "corporate" ? "company" : "foundation"}.`, path: ["orgName"] });
}).transform(({ spouseName, spouseGender, spouseAge, spouseOccupation, spouseInterests, spouseView, orgName, process, ...p }): Persona => ({
  ...p,
  ...(p.kind === "couple" ? { partner: { name: spouseName, gender: spouseGender, age: spouseAge, occupation: spouseOccupation, interests: spouseInterests, view: spouseView } } : {}),
  ...(p.kind === "corporate" || p.kind === "foundation" ? { orgName, process } : {}),
}));

/** Starts the Tavus video donor for a meeting. Returns why it couldn't, if it couldn't. */
async function launchVideo(sim: { id: string; orgId: string; userId: string; persona: unknown; seat?: string }): Promise<"limit" | "error" | "busy" | "couple" | null> {
  // The video donor is one face: a couple meets by text or voice.
  if (kindOf(sim.persona as Persona) === "couple") return "couple";
  // One person is only ever in one video meeting: close their earlier one first, and any left open.
  await sweepOpenVideos({ userId: sim.userId, anyAge: true }).catch(() => 0);
  await sweepOpenVideos().catch(() => 0);
  if ((await videoMinutesUsed(sim.orgId)) >= (await videoMinutesAllowed(sim.orgId)).allowed) return "limit";
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const go = () => (sim.seat === "donor" ? startOfficerVideo : startVideo)(sim.id, sim.persona as Persona, base);
  let r = await go();
  if ("error" in r && r.error === "busy") {
    // The ended call can take a few seconds to free its slot.
    await new Promise((ok) => setTimeout(ok, 4000));
    r = await go();
  }
  if ("error" in r) return r.error === "busy" ? "busy" : "error";
  await db.simSession.update({ where: { id: sim.id }, data: { videoId: r.id, videoUrl: r.url, videoStart: new Date() } });
  return null;
}

async function start(persona: Persona, video = false, seat: "pro" | "donor" = "pro", extra: { focus?: string; fromVideo?: number } = {}) {
  const s = await requireFeature("SIMULATOR");
  const today = await db.simSession.count({ where: { userId: s.user.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= 20) return { error: "You've started 20 practice meetings today. Come back tomorrow." };
  const sim = await db.simSession.create({ data: { persona, seat, engine: aiEnabled() ? "ai" : "practice", userId: s.user.id, orgId: s.org.id, ...extra } });
  const why = video && videoEnabled() && s.org.features.includes("SIMULATOR_VIDEO") ? await launchVideo(sim) : null;
  redirect(`/simulator/${sim.id}${why ? `?video=${why}` : ""}`);
}

export async function buildDonor(_: FormState, fd: FormData): Promise<FormState> {
  const r = PersonaSchema.safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form." };
  return start(r.data, fd.get("video") === "on");
}

/** A random donor. Anything the professional chose (gender, age, personality, stage, difficulty) is kept. */
export async function surpriseDonor(_: FormState, fd: FormData): Promise<FormState> {
  const one = <T extends string>(k: string, ok: readonly T[]) => {
    const v = String(fd.get(k) ?? "");
    return (ok as readonly string[]).includes(v) ? (v as T) : undefined;
  };
  const locks: Locks = {
    gender: one("gender", ["woman", "man"] as const),
    age: one("age", AGE_BANDS.map((b) => b[0])),
    personality: one("personality", PERSONALITIES.map((p) => p[0])),
    purpose: one("purpose", PURPOSES.map((p) => p[0])),
    difficulty: one("difficulty", ["easy", "realistic", "tough"] as const),
  };
  return start(randomPersona(locks), fd.get("video") === "on");
}

/** A practice round for one skill, started from a video or lesson: a random donor for that kind of meeting. */
export async function practiceSkill(fd: FormData) {
  const purpose = String(fd.get("purpose") ?? "");
  const focus = String(fd.get("focus") ?? "");
  const no = Number(fd.get("video") ?? 0);
  const locks: Locks = { purpose: (PURPOSES.map((p) => p[0]) as string[]).includes(purpose) ? (purpose as Locks["purpose"]) : undefined, difficulty: "realistic" };
  const r = await start(randomPersona(locks), false, "pro", {
    ...(SKILLS.includes(focus) ? { focus } : {}),
    ...(Number.isInteger(no) && no > 0 && no < 1000 ? { fromVideo: no } : {}),
  });
  if (r?.error) redirect(`/simulator?limit=1`);
}

/** Rehearse the next visit with a real prospect: the practice donor is built from their record. */
export async function rehearseProspect(fd: FormData) {
  const s = await requireFeature("SIMULATOR");
  const id = String(fd.get("id") ?? "");
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    include: { priority: { select: { name: true } } },
  });
  if (!p) return;
  // The officer can practice any conversation with this donor; the default is the one their stage calls for.
  const chosen = PURPOSES.find(([k]) => k === fd.get("purpose"))?.[0];
  // Rehearsing a specific ask: the practice donor hears that amount, for that purpose.
  const ask = fd.get("askId") ? await db.ask.findFirst({ where: { id: String(fd.get("askId")), prospectId: p.id }, select: { amount: true, purpose: true } }) : null;
  await start(personaFromProspect({ ...p, ask: ask ? Number(ask.amount) : Number(p.ask), capacity: p.capacity === null ? null : Number(p.capacity), lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift), priority: ask?.purpose || p.priority?.name || null }, chosen));
}

export async function startPreset(fd: FormData) {
  const p = PRESETS.find((x) => x.key === fd.get("preset"));
  if (p) await start(p.p, fd.get("video") === "on");
}

/** Everything the organization has written down that a development officer would know. */
export async function loadKnowledge(orgId: string): Promise<OrgKnowledge> {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true, tagline: true, caseStatement: true, impactStories: true, talkingPoints: true, campaign: { include: { priorities: { orderBy: { sort: "asc" } } } } } });
  const c = org.campaign;
  const sums = c ? await db.gift.groupBy({ by: ["priorityId"], where: { campaignId: c.id }, _sum: { amount: true } }) : [];
  const raised = (id: string | null) => Number(sums.find((x) => x.priorityId === id)?._sum.amount ?? 0);
  const total = sums.reduce((n, x) => n + Number(x._sum.amount ?? 0), 0);
  const stories = (Array.isArray(org.impactStories) ? org.impactStories : []) as { title?: string; body?: string; quote?: string; who?: string }[];
  // The organization's own courses: their lesson takeaways are what its staff are taught to say.
  const courses = await db.course.findMany({ where: { orgId }, orderBy: { sort: "asc" }, take: 12, select: { title: true, lessons: { orderBy: { sort: "asc" }, select: { takeaways: true } } } });
  const background = courses
    .map((c) => ({ course: c.title, points: c.lessons.flatMap((l) => l.takeaways).filter(Boolean).slice(0, 24) }))
    .filter((c) => c.points.length);
  return {
    // A demo account's "(demo)" label is for us, not for the officer to say out loud.
    orgName: org.name.replace(/\s*\(demo\)\s*$/i, ""),
    tagline: org.tagline,
    caseStatement: org.caseStatement,
    campaign: c ? { name: c.name, goal: Number(c.goal), raised: total, endDate: c.endDate.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) } : null,
    priorities: c ? c.priorities.map((p) => ({ name: p.name, goal: Number(p.goal), raised: raised(p.id) })) : [],
    stories: stories.filter((x) => x.title || x.body).map((x) => ({ title: x.title ?? "", body: x.body ?? "", quote: x.quote ?? "", who: x.who ?? "" })),
    talkingPoints: org.talkingPoints,
    background,
  };
}

/** "Switch seats": you play the donor; an AI development officer, who knows your organization's case, leads the meeting. */
export async function startOfficer(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("SIMULATOR");
  const video = fd.get("how") !== "text";
  const canVideo = videoEnabled() && s.org.features.includes("SIMULATOR_VIDEO");
  if (video && !canVideo) return { error: "Video practice isn't turned on for your organization." };
  if (!video && !aiEnabled()) return { error: "Meeting the officer by text needs the AI key. Meet on video instead." };
  const play = String(fd.get("play") ?? "");
  const preset = PRESETS.find((x) => x.key === play && kindOf(x.p) !== "couple");
  const base: Persona = preset ? { ...preset.p } : {
    name: s.user.name || "Alex Donor", gender: "", age: null, location: "", occupation: "",
    connection: String(fd.get("connection") ?? "").trim().slice(0, 300) || "A prospective donor the officer is meeting for the first time",
    givingHistory: "", largestGift: 0, capacity: "", interactions: "", interests: "", family: "", objections: "", purpose: "discovery", askAmount: 0, designation: "", personality: "warm", difficulty: "realistic",
  };
  const purpose = PURPOSES.find((x) => x[0] === fd.get("purpose"))?.[0] ?? base.purpose;
  const k = await loadKnowledge(s.org.id);
  if (preset && String(fd.get("connection") ?? "").trim()) base.connection = String(fd.get("connection")).trim().slice(0, 300);
  const prio = k.priorities.find((x) => x.name === fd.get("priority"));
  const amount = Number(String(fd.get("askAmount") ?? "").replace(/[$,]/g, ""));
  const g = String(fd.get("officer") ?? "");
  const off = officerName(g === "woman" || g === "man" ? g : "");
  const persona: Persona = {
    ...base,
    purpose,
    askAmount: Number.isFinite(amount) && amount > 0 ? amount : purpose === "ask" || purpose === "upgrade" ? base.askAmount : 0,
    designation: prio ? prio.name : base.designation,
    officer: { name: off.name, gender: off.gender, knowledge: k },
  };
  return start(persona, video, "donor");
}

/** After an officer demonstration: how it felt to be the donor. */
export async function rateOfficer(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const sim = await own(id);
  const rating = Math.max(1, Math.min(5, Number(fd.get("rating")) || 0));
  if (sim?.seat === "donor" && sim.endedAt && rating) {
    const fb = sim.feedback as OfficerReview | null;
    if (fb) await db.simSession.update({ where: { id }, data: { feedback: { ...fb, felt: { rating, note: String(fd.get("note") ?? "").trim().slice(0, 500) } } } });
  }
  redirect(`/simulator/${id}`);
}

/** The same ready-made donor, straight onto video. */
export async function startPresetVideo(fd: FormData) {
  const p = PRESETS.find((x) => x.key === fd.get("preset"));
  if (p) await start(p.p, true);
}

/** The meeting, if this person started it or was invited into it. */
async function access(id: string) {
  const s = await requireFeature("SIMULATOR");
  const sim = await db.simSession.findFirst({ where: { id, orgId: s.org.id, OR: [{ userId: s.user.id }, { partnerId: s.user.id }] } });
  return { s, sim };
}
async function own(id: string) {
  return (await access(id)).sim;
}

/** Invite a colleague from the same organization into a meeting you started: both talk to the same donor. */
export async function inviteColleague(fd: FormData) {
  const s = await requireFeature("SIMULATOR");
  const id = String(fd.get("id") ?? "");
  const who = String(fd.get("colleague") ?? "");
  const sim = await db.simSession.findFirst({ where: { id, userId: s.user.id, endedAt: null, seat: "pro" } });
  if (!sim || who === s.user.id) redirect(`/simulator/${id}`);
  const mate = await db.membership.findFirst({ where: { userId: who, orgId: s.org.id }, select: { userId: true } });
  if (mate) await db.simSession.update({ where: { id }, data: { partnerId: mate.userId } });
  redirect(`/simulator/${id}?invited=${mate ? 1 : 0}`);
}

/** Take the colleague back out (only the person who started the meeting). */
export async function removeColleague(fd: FormData) {
  const s = await requireFeature("SIMULATOR");
  const id = String(fd.get("id") ?? "");
  await db.simSession.updateMany({ where: { id, userId: s.user.id, endedAt: null }, data: { partnerId: null } });
  redirect(`/simulator/${id}`);
}

/** The conversation so far, for a two-person meeting that refreshes as the other person speaks. */
export async function simLines(id: string): Promise<{ lines: Line[]; ended: boolean; video: boolean } | null> {
  const { sim } = await access(id);
  if (!sim) return null;
  return { lines: sim.transcript as Line[], ended: Boolean(sim.endedAt), video: Boolean(sim.videoUrl && !sim.videoEnd) };
}

/** One exchange: a professional speaks, the donor answers. In a two-person meeting either colleague can speak. */
export async function simSay(id: string, text: string): Promise<{ reply?: string; lines?: Line[]; error?: string; over?: boolean }> {
  const { s, sim } = await access(id);
  if (!sim) return { error: "This practice meeting wasn't found." };
  if (sim.endedAt) return { error: "This meeting has ended. Start a new one to keep practising." };
  const said = text.trim().slice(0, 1500);
  if (!said) return { error: "Say something first." };
  const persona = sim.persona as Persona;
  const lines = sim.transcript as Line[];
  if (meetingOver(lines)) return { error: `${persona.name} has left. End the meeting to get your feedback.`, over: true };
  if (lines.filter((l) => l.role === "you").length >= MAX_TURNS) return { error: `That's ${MAX_TURNS} exchanges. End the meeting to get your feedback.` };
  const me: Line = { role: "you", text: said, by: s.user.name || s.user.email };
  if (sim.seat === "donor") {
    // Switch seats: the AI officer answers. Text needs the AI; video carries its own.
    if (sim.engine !== "ai" || !persona.officer) return { error: "Meeting the officer by text needs the AI key. Use video." };
    const r = await askClaude({ tier: "fast", system: officerPrompt(persona, persona.officer.knowledge, persona.officer.name), effort: "low", maxTokens: 1200, messages: [...lines, me].map((l) => ({ role: l.role === "you" ? "user" : "assistant", content: l.text })) });
    if (!r?.trim()) return { error: "The officer didn't answer. Try again in a moment." };
    const next = [...lines, me, { role: "donor" as const, text: r.trim() }];
    await db.simSession.update({ where: { id }, data: { transcript: next } });
    return { reply: r.trim(), lines: next };
  }
  const couple = kindOf(persona) === "couple";
  let reply: string | null = null;
  if (sim.engine === "ai" && !isRude(said)) {
    // With two professionals, the donor needs to know who said what.
    const team = Boolean(sim.partnerId);
    reply = await askClaude({
      tier: "fast",
      system: donorSystemPrompt(persona),
      effort: "low",
      maxTokens: 1200,
      messages: [...lines, me].map((l) => ({ role: l.role === "you" ? "user" : "assistant", content: (l.role === "you" && team && l.by ? `[${l.by}] ` : "") + (l.role === "donor" && couple && l.by ? `${l.by.split(" ")[0]}: ` : "") + l.text })),
    });
  }
  let answer: Line[];
  if (reply?.trim()) {
    if (reply.includes(LEFT_MARK)) reply = reply.slice(0, reply.indexOf(LEFT_MARK)).trim() + " " + LEFT_MARK;
    answer = couple ? splitCouple(persona, reply) : [{ role: "donor", text: reply }];
  } else answer = practiceTurn(persona, lines, said);
  // Append under a row lock, so two colleagues speaking at once both land in the transcript.
  const next = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "SimSession" WHERE id = ${id} FOR UPDATE`;
    const cur = await tx.simSession.findUnique({ where: { id }, select: { transcript: true } });
    const all = [...((cur?.transcript as Line[]) ?? lines), me, ...answer];
    await tx.simSession.update({ where: { id }, data: { transcript: all } });
    return all;
  });
  return { reply: answer.map((l) => l.text).join(" "), lines: next, over: meetingOver(next) };
}

/** Minutes of video practice an organization used in a calendar month (0 = this month, 1 = last month). */
export async function videoMinutesUsed(orgId: string, monthsAgo = 0): Promise<number> {
  const now = new Date();
  const from = monthStart(monthsAgo, now);
  const to = monthStart(monthsAgo - 1, now);
  const rows = await db.simSession.findMany({ where: { orgId, mode: "meeting", videoStart: { gte: from, lt: to } }, select: { videoStart: true, videoEnd: true, endedAt: true } });
  return Math.round(rows.reduce((n, r) => n + (Math.min((r.videoEnd ?? r.endedAt ?? now).getTime(), to.getTime()) - r.videoStart!.getTime()) / 60_000, 0));
}

/** This month's video minutes for an organization: the monthly amount plus unused minutes carried from last month. */
export async function videoMinutesAllowed(orgId: string): Promise<{ allowed: number; carried: number }> {
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { createdAt: true } });
  if (!org || !hadAllOfLastMonth(org.createdAt)) return { allowed: VIDEO_ORG_MINUTES, carried: 0 };
  const allowed = withRollover(VIDEO_ORG_MINUTES, await videoMinutesUsed(orgId, 1));
  return { allowed, carried: allowed - VIDEO_ORG_MINUTES };
}

/** Starts the video donor for this meeting (Tavus), within the organization's monthly minutes. */
export async function startVideoMeeting(fd: FormData) {
  const s = await requireFeature("SIMULATOR_VIDEO");
  const id = String(fd.get("id") ?? "");
  const sim = await own(id);
  if (!sim || sim.endedAt || sim.videoUrl || !videoEnabled() || sim.orgId !== s.org.id) redirect(`/simulator/${id}`);
  const why = await launchVideo(sim);
  redirect(`/simulator/${id}${why ? `?video=${why}` : ""}`);
}

/** Adds the video call's transcript to the meeting, once, when Tavus has it. */
async function mergeVideoTranscript(id: string): Promise<boolean> {
  const sim = await db.simSession.findUnique({ where: { id }, select: { videoId: true, videoTranscriptAt: true, transcript: true } });
  if (!sim?.videoId || sim.videoTranscriptAt) return true;
  const lines = await fetchTranscript(sim.videoId);
  if (!lines) return false;
  await db.simSession.update({ where: { id }, data: { transcript: [...(sim.transcript as Line[]), ...lines].slice(-120), videoTranscriptAt: new Date() } });
  await deleteVideo(sim.videoId);
  return true;
}

/** Notes that the professional started sharing their screen in a video meeting or strategist session (for the "Using materials" score). */
export async function recordScreenShare(id: string): Promise<void> {
  const sim = await own(id);
  if (!sim || sim.endedAt || !sim.videoId) return;
  const prev = toShare(sim.screenShare);
  const firstMin = prev?.firstMin ?? Math.round(((Date.now() - (sim.videoStart ?? sim.createdAt).getTime()) / 60_000) * 10) / 10;
  await db.simSession.update({ where: { id: sim.id }, data: { screenShare: { count: (prev?.count ?? 0) + 1, firstMin } } });
}

/** Scores a meeting from its transcript and closes it. */
async function scoreSim(id: string, noTranscript = false) {
  const sim = await db.simSession.findUnique({ where: { id } });
  if (!sim || sim.endedAt) return;
  const persona = sim.persona as Persona;
  const lines = sim.transcript as Line[];
  if (sim.seat === "donor") {
    // Nothing to score: the debrief explains what the officer did and why.
    const review = officerReview(persona, persona.officer?.knowledge ?? { priorities: [], stories: [] }, lines);
    await db.simSession.update({ where: { id }, data: { endedAt: new Date(), feedback: review } });
    revalidatePath("/simulator");
    return;
  }
  const spokeWords = lines.some((l) => l.role === "you" && l.text.trim());
  let fb: Feedback | null = spokeWords ? null : silentFeedback(
    noTranscript ? "The video service didn't send a transcript of this call, so it couldn't be scored. If you spoke, check that your microphone was allowed and unmuted, then try again."
    : sim.videoId ? "Nothing you said on the call was heard, so there is nothing to score. Make sure your microphone is allowed and unmuted, and talk to the donor before ending the meeting." : "");
  if (!fb && sim.engine === "ai" && lines.length >= 2) {
    const purpose = PURPOSES.find((x) => x[0] === persona.purpose)?.[1];
    const spoken = sim.videoId ? " This was a spoken video meeting of at most ten minutes, transcribed automatically; judge it as a short spoken conversation." : "";
    const kind = kindOf(persona);
    const team = teamReview(lines);
    const extra = kind === "couple" && persona.partner ? ` This was a couple: ${persona.name} and ${persona.partner.name} (who ${persona.partner.view || "has their own view"}). Add a category named "Engaging both partners": did the professional draw out both spouses, address each by name, and make any ask to both?`
      : institutional(persona) ? ` The donor speaks for ${persona.orgName || "an institution"} (${kind}); decision process: ${persona.process || "not stated"}. Add a category named "Their priorities and process": did the professional learn the funder's priorities and decision process, and fit the next step to it?` : "";
    const share = toShare(sim.screenShare);
    const shareNote = share ? materialsRubric(share) : "";
    const teamNote = team ? ` Two professionals ran this meeting together (${team.people.map((x) => x.name).join(" and ")}); each line says who spoke. Add a category named "Teamwork" (handoffs, who made the ask, shared talking), and name each person where it helps.` : "";
    const text = await askClaude({
      tier: "smart",
      system: COACH_SYSTEM,
      effort: "medium",
      maxTokens: 6000,
      schema: FEEDBACK_SCHEMA,
      messages: [{ role: "user", content: `Meeting purpose: ${purpose}${persona.askAmount ? `; target ask $${persona.askAmount.toLocaleString("en-US")} for ${persona.designation}` : ""}.\nDonor brief: ${persona.name}, ${persona.occupation}; ${persona.givingHistory}; cares about ${persona.interests}; concerns: ${persona.objections}; difficulty ${persona.difficulty}.${spoken}${extra}${teamNote}${shareNote}${sim.focus ? ` The professional chose this round to practise "${sim.focus}": score it fairly like the rest, and make at least one point in "improve" about that skill.` : ""}\n\nTranscript:\n${lines.map((l) => `${l.role === "you" ? `PROFESSIONAL${team && l.by ? ` (${l.by})` : ""}` : `DONOR${l.by ? ` (${l.by})` : ""}`}: ${l.text}`).join("\n")}` }],
    });
    try { if (text) fb = JSON.parse(text) as Feedback; } catch { fb = null; }
  }
  if (fb && !fb.team) {
    // The AI debrief gets the same couple, funder and team measures as the rubric.
    const extra = kindCategory(persona, lines);
    if (extra && !fb.categories.some((c) => c.name === extra.name)) fb.categories.push(extra);
    const team = teamReview(lines);
    if (team) {
      fb.team = team;
      if (!fb.categories.some((c) => c.name === "Teamwork")) fb.categories.push({ name: "Teamwork", score: team.score, note: team.notes[0] });
    }
  }
  if (fb && !fb.team && !fb.categories.some((c) => c.name === MATERIALS)) {
    const shown = materialsCategory(lines, toShare(sim.screenShare));
    if (shown) fb.categories.push(shown);
  }
  fb ??= ruleFeedback(persona, lines, "", toShare(sim.screenShare));
  fb.score = Math.max(0, Math.min(100, Math.round(fb.score)));
  await db.simSession.update({ where: { id }, data: { endedAt: new Date(), score: fb.score, feedback: fb } });
  revalidatePath("/simulator");
}

/** Ends the meeting and scores it. A video meeting waits for its transcript first. */
export async function endSim(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const sim = await own(id);
  if (!sim || sim.endedAt) redirect(`/simulator/${id}`);
  if (sim.videoId && !sim.videoEnd) {
    await endVideo(sim.videoId);
    await db.simSession.update({ where: { id: sim.id }, data: { videoEnd: new Date() } });
  }
  if (sim.videoId && !(await mergeVideoTranscript(sim.id))) redirect(`/simulator/${id}?scoring=1`);
  await scoreSim(sim.id);
  redirect(`/simulator/${id}`);
}

/** Polled while a video meeting's transcript is on its way: scores once it arrives, or after two minutes regardless. */
export async function finishVideoMeeting(id: string): Promise<{ done: boolean }> {
  const sim = await own(id);
  if (!sim || sim.endedAt) return { done: true };
  const waited = Date.now() - (sim.videoEnd ?? new Date()).getTime();
  const merged = await mergeVideoTranscript(sim.id);
  if (merged || waited > 120_000) {
    await scoreSim(sim.id, !merged);
    return { done: true };
  }
  return { done: false };
}

export async function practiceAgain(fd: FormData) {
  const sim = await own(String(fd.get("id") ?? ""));
  if (sim) await start(sim.persona as Persona, fd.get("video") === "on" || sim.seat === "donor", sim.seat === "donor" ? "donor" : "pro");
}
