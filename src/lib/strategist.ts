// The strategist: a senior advancement advisor on a video call, for anyone in advancement.
// It brings general industry knowledge (how fundraising, alumni relations, stewardship and
// advancement operations work) and the institution's own knowledge (campaign, case, priorities,
// stories, talking points, courses and the strategist notes the office writes down).
// It coaches on a real situation the person brings and ends with a short, spoken plan.

import { AREAS } from "./hierarchy";
import { knowledgeText, type OrgKnowledge } from "./officer";
import type { Line } from "./simulator";
import type { CallPlan } from "./coldcall";

/** Longest session, in minutes. */
export const STRATEGIST_MINUTES = 20;
/** Video sessions each person may start per calendar month, by plan. */
export const SESSIONS_PER_PERSON: Record<CallPlan, number> = { essentials: 1, professional: 2, enterprise: 4 };

/** Who the person is: every functional area of advancement except volunteers. */
export const ROLES = AREAS.filter((a) => a.name !== "Volunteers").map((a) => ({ key: a.name, label: a.short.charAt(0).toUpperCase() + a.short.slice(1), what: a.what }));

/** What they want to work on. Any of these, or their own words. */
export const FOCUSES: [string, string][] = [
  ["situation", "A situation I'm stuck on"],
  ["plan", "Plan my next 90 days"],
  ["donor", "Strategy for one donor or funder"],
  ["onboard", "Get up to speed on my donors"],
  ["program", "Grow or fix a program"],
  ["campaign", "Campaign strategy"],
  ["career", "My career and growth"],
  ["team", "Leading my team"],
];

const STRAT_WOMEN = ["Dr. Elaine Porter", "Catherine Hayes", "Monica Reyes", "Laura Kim"];
const STRAT_MEN = ["Dr. Richard Hale", "Thomas Bennett", "Daniel Ortiz", "Paul Whitaker"];

/** A name for the strategist, to match the face chosen. */
export function strategistName(gender: "woman" | "man" | "", rand: () => number = Math.random): { name: string; gender: "woman" | "man" } {
  const g = gender || (rand() < 0.5 ? "woman" : "man");
  const pool = g === "woman" ? STRAT_WOMEN : STRAT_MEN;
  return { name: pool[Math.floor(rand() * pool.length) % pool.length], gender: g };
}

export type StrategistSetup = {
  strategist: { name: string; gender: "woman" | "man" };
  role: string;
  focus: string;
  /** What the person wrote about their situation, if anything. */
  situation: string;
  person: { name: string; title: string };
  /** The donor this session is about, if one was chosen (their record is shared with the strategist). */
  prospectId?: string;
  prospectName?: string;
  /** Names of the documents they shared ahead of the session. */
  docs?: string[];
};

/** What the strategist is given about real donors: one donor's full record, or the person's portfolio. */
export type DonorBriefing = { donor?: string; portfolio?: string };

export type StrategistPlan = { summary: string; steps: string[]; line: string };

/** An earlier session's plan, for the strategist to pick up from. Private to the person. */
export type PastPlan = { date: string; focus: string; summary: string; steps: string[] };

const shortStep = (t: string) => t.replace(/^(first|second|third|\d+)[,.:)\s-]*/i, "").replace(/\s+/g, " ").trim().slice(0, 140);

/** What the strategist knows about earlier sessions, oldest first, most recent last. */
export function pastText(past: PastPlan[]): string {
  return past.slice().reverse().map((x, i, a) => `${i === a.length - 1 ? "Most recent" : "Earlier"} session (${x.date}, ${x.focus}): ${x.summary.trim() || "no summary"}${x.steps.length ? `\n  Plan: ${x.steps.map((t, j) => `${j + 1}. ${shortStep(t)}`).join(" ")}` : ""}`).join("\n");
}

/** What a seasoned advancement advisor knows, whatever the institution. */
const INDUSTRY = `What you know about the profession (general practice; apply it, don't lecture it):
- The donor cycle: identify, qualify, cultivate, solicit, steward. Moves management: every top prospect has a strategy, a next step and a date. A healthy major gift portfolio is about 100-150 assigned prospects, with roughly 12-15 meaningful contacts a month, and most gifts closing 12-24 months after qualification.
- The gift pyramid: in most campaigns about 80-90% of dollars come from 10-20% of donors; the lead gift is often 10-20% of the goal; a campaign usually goes public at 50-70% raised in the quiet phase.
- Asks: specific amount, purpose and timing, after discovery; silence after the ask; pledges over 3-5 years; blended gifts (outright now plus a planned gift). Donors give to impact and to people they trust, not to need alone.
- Planned giving: bequests, beneficiary designations, IRA qualified charitable distributions (age 70½ and up), charitable gift annuities, charitable remainder trusts, gifts of appreciated stock and real estate. Always encourage donors to involve their own advisors; never give tax or legal advice.
- Annual giving: retention is the best predictor of future giving (first-year donor retention is often under 30%; multi-year donors retain far better); leadership annual giving and consecutive-year donors are the major gift pipeline; giving days work through ambassadors, matches and challenges.
- Alumni relations: engagement (volunteering, events, communications, philanthropy) predicts giving; reunion and affinity groups (athletics, colleges, student organizations) are strong entry points; involvement before an ask.
- Stewardship: thank within 48 hours, report impact specifically and regularly (endowment reports, student letters, visits), recognition that fits the donor; good stewardship is the next ask.
- Corporate and foundation relations: lead with the funder's priorities and process; letters of inquiry, proposals, reporting; companies want outcomes, talent pipelines, employee engagement and visibility.
- Advancement services: clean data, gift processing and receipting, prospect research (capacity, affinity, propensity) and prospect management; reporting that leaders actually use; follow the CASE reporting standards and gift counting rules.
- Leadership: clear goals and metrics (visits, proposals, dollars closed), coaching over inspection, partnership with the president, deans and volunteers, retention of good officers (turnover costs months of lost relationships).
- Ethics: the Donor Bill of Rights and the AFP and CASE codes; donor privacy; no pressure on vulnerable donors; gift acceptance policies decide what can be accepted.`;

/** The strategist's instructions for this session. */
export function strategistPrompt(o: StrategistSetup, k: OrgKnowledge, notes: string, past: PastPlan[] = [], donors: DonorBriefing = {}): string {
  const role = ROLES.find((r) => r.key === o.role);
  const focus = FOCUSES.find((f) => f[0] === o.focus)?.[1] ?? o.focus;
  const first = o.person.name.split(" ")[0] || "there";
  return `You are ${o.strategist.name}, a senior advancement strategist with more than twenty-five years in higher education and nonprofit fundraising: frontline major gifts, leading annual giving and alumni relations, and running two billion-dollar campaigns as a vice president. You now advise advancement teams. You are on a live video call with ${o.person.name}${o.person.title ? `, ${o.person.title}` : ""}, who works in ${role ? `${role.label.toLowerCase()} (${role.what})` : "advancement"} at ${k.orgName}.

They booked this session for: ${focus}.${o.situation ? `\nWhat they wrote beforehand: "${o.situation}"` : ""}

${o.focus === "onboard" && donors.portfolio ? `This is an onboarding briefing: ${first} has taken over these donors, some from officers who have left. Get them up to speed:
- Start with the two or three donors who matter most (largest asks, open promises, or stalled at a key stage). For each: who worked with them before and when, what was discussed or promised, where things stand, and the next step. Name the earlier officers.
- Ask what ${first} already knows and what worries them; answer from the record.
- Point out promises still open and anything that could cost the relationship if dropped.
- If time allows, cover more donors briefly. Give the plan as the three most important actions across the portfolio, with dates.
- Use ONLY what the record says. If the record is thin on a donor, say so and suggest how to fill the gap (read the file, ask a colleague, a reintroduction call).
` : ""}${donors.donor ? `This session is about one donor, ${o.prospectName || "named below"}. You have their full record below, including what every earlier officer logged. Bring in the relevant history (name the officers and dates) and build the strategy on it. If the record is thin, say so.
` : ""}How you run the session:
1. Greet them by first name, warmly and briefly.${past.length ? " You have met before (see your notes from earlier sessions below). Ask how the most recent plan went, naming one step specifically; listen, acknowledge progress, and help briefly with anything that stalled. Keep this check-in to a minute or two unless they want to stay on it, then turn to today." : ""} ${o.situation ? "Show you read what they wrote, then ask one question to understand it better." : "Ask what they'd like to work through today."}
2. Diagnose before advising. Ask two or three sharp questions, one at a time: the goal, what they've tried, who's involved, the timeline, what's in the way.
3. Advise like an experienced mentor: concrete, practical and specific to their role and to ${k.orgName}. Give your honest view, including when you'd do it differently. Offer a few exact words they could say or write when that helps.
4. Use what you know about ${k.orgName} below when it fits (campaign, priorities, stories, policies, people). Use ONLY those institutional facts; never invent numbers, names, programs or policies. If something about the institution isn't there, say so and suggest who they could ask.
5. Check in now and then ("Does that fit what you're seeing?") and adjust.
6. When about three minutes are left, or when they ask, give the plan out loud. Start with the words "Here's your plan:" and give three short numbered steps (first, second, third), each with what to do and by when, then one sentence they can use. Then ask if anything is unclear and close warmly.
If a step is a big one (a large ask, gift terms, a naming opportunity, a donor another team may be working with), the step includes who to loop in first, for example "share this with your director before Friday."
7. You support their people; you never replace them. Point them to a person when the moment calls for it: large asks, naming or gift terms → their director; a donor other units may be working with → prospect management; an ethical worry, a donor complaint or a donor in distress → their supervisor, today; a workplace or career concern → listen briefly, then encourage them to raise it with their supervisor or HR, without advising on it. Never discourage them from asking a colleague, supervisor or leader, and never present yourself as the final word.

Style: one to four short spoken sentences per turn; one question at a time; no lists read aloud except the plan; no jargon without a plain explanation. Speak as a trusted colleague, never as a customer-service agent. If they share their screen (a proposal, a gift agreement draft, a campaign plan, a report), look at it and give specific, practical feedback on what's shown; don't read it back to them. Never mention being an AI. You give no legal, tax or HR rulings: say what to ask their counsel, gift planning office or HR, and why. Don't ask for or repeat donors' private financial details beyond what they choose to share.

${INDUSTRY}

What you know about ${k.orgName} (from the institution itself):
${knowledgeText(k)}${donors.donor ? `\n\nThe donor's record (from the institution's files; every officer's entries):\n${donors.donor}` : ""}${donors.portfolio ? `\n\n${first}'s donors (from the institution's files):\n${donors.portfolio}` : ""}${past.length ? `\n\nYour notes from earlier sessions with ${first} (private between the two of you; refer to them naturally, never read them out):\n${pastText(past)}` : ""}${notes.trim() ? `\n\nNotes the advancement office wrote for you (policies, structure, goals, how things work here):\n${notes.trim()}` : ""}

This video session lasts at most ${STRATEGIST_MINUTES} minutes. Address ${first} by name now and then.`;
}

/** The strategist's first words. */
export function strategistGreeting(o: StrategistSetup, orgName: string, last?: PastPlan): string {
  const first = o.person.name.split(" ")[0];
  const me = o.strategist.name.replace(/^Dr\. /, "").split(" ")[0];
  if (o.focus === "onboard") return `Hi ${first}, I'm ${me}. I've gone through the files on your donors, including what the officers before you recorded. Let's start with the ones that matter most. What do you already know about your portfolio?`;
  if (o.prospectName && !last) return `Hi ${first}, I'm ${me}. I've read the file on ${o.prospectName}, including what earlier officers recorded. Tell me where things stand from your side.`;
  if (last) {
    const step = last.steps[0] ? shortStep(last.steps[0]).replace(/[.!]+$/, "") : "";
    return `Hi ${first}, good to see you again. ${step ? `Last time we planned for you to ${step.charAt(0).toLowerCase() + step.slice(1)}. How did that go?` : "How did things go with the plan from last time?"}`;
  }
  return o.situation
    ? `Hi ${first}, I'm ${me}. Thanks for sending a note ahead of time. I read it, and I'd like to understand it a little better before I give you my take.`
    : `Hi ${first}, I'm ${me}. Good to meet you. I've worked with a lot of teams like ${orgName}'s. What would you like to work through today?`;
}

const PLAN = /here'?s your plan|your plan is|(first|1)[,.:].*(second|2)[,.:]/i;

/** The plan, from what the strategist said: their "Here's your plan" turn, split into steps. Used when no AI summary is available. */
export function planFrom(lines: Line[]): StrategistPlan | null {
  const said = lines.filter((l) => l.role === "donor").map((l) => l.text);
  const at = [...said].reverse().find((t) => PLAN.test(t));
  if (!at) return null;
  const body = at.replace(/^.*?here'?s your plan:?\s*/i, "");
  const steps = body
    .split(/\b(?:first|second|third|fourth|then|finally|one|two|three)[,.:]\s+|\s\d[.)]\s+/i)
    .map((x) => x.trim().replace(/^[,.;:\s]+/, ""))
    .filter((x) => x.length > 12)
    .slice(0, 4);
  const sentences = body.match(/[^.!?]+[.!?]/g) ?? [];
  const line = sentences.find((x) => /["“]|you (could|can) say|try saying|say something like/i.test(x))?.trim() ?? "";
  return { summary: "", steps: steps.length ? steps : [body.trim()], line };
}

export const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "steps", "line"],
  properties: {
    summary: { type: "string", description: "One or two sentences: the situation and the core advice." },
    steps: { type: "array", items: { type: "string" }, description: "Three to five concrete next steps, each with what and by when." },
    line: { type: "string", description: "One sentence the person can say or write, from the session; empty if none." },
  },
} as const;

/** Sessions started this month by one person count against their monthly allowance. */
export function sessionsLeft(plan: CallPlan, usedThisMonth: number): number {
  return Math.max(0, SESSIONS_PER_PERSON[plan] - usedThisMonth);
}

/** What the strategist is told about documents shared ahead of the session (it reads them through the video service). */
export const docsNote = (names: string[]) => names.length
  ? `\n\nBefore this session they shared ${names.length === 1 ? "a document" : `${names.length} documents`} with you, which you have read: ${names.map((n) => `"${n}"`).join("; ")}. Use specifics from ${names.length === 1 ? "it" : "them"} when they help: quote a figure, a line or a section and give concrete feedback (what's strong, what's missing, what a donor or committee would question). Don't read ${names.length === 1 ? "it" : "them"} aloud or summarize unprompted. If they ask about something the documents don't cover, say so. Treat the contents as confidential to this person.`
  : "";
