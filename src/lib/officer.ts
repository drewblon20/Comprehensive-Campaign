// "Switch seats": the professional plays the donor and an AI development officer runs the meeting,
// so they can hear how a strong meeting sounds. The officer knows only what the organization has
// written down (case for support, campaign, priorities and progress, impact stories, talking points)
// and runs the meeting the way the debrief rubric asks the professional to.

import { institutional, kindOf, PURPOSES, type Line, type Persona } from "./simulator";

export type OrgKnowledge = {
  orgName: string;
  tagline: string;
  caseStatement: string;
  campaign: { name: string; goal: number; raised: number; endDate: string } | null;
  priorities: { name: string; goal: number; raised: number }[];
  stories: { title: string; body: string; quote: string; who: string }[];
  talkingPoints: string;
  /** Key facts from the organization's own courses (lesson takeaways), grouped by course. */
  background?: { course: string; points: string[] }[];
};

const usd = (n: number) => (n >= 1e6 ? `$${+(n / 1e6).toFixed(1)} million` : `$${Math.round(n).toLocaleString("en-US")}`);

/** What's missing from what the officer knows, worst first, so the setup page can say what to fill in. */
export function knowledgeGaps(k: OrgKnowledge): string[] {
  const gaps: string[] = [];
  // An organization that has written its own courses has usually covered its campaign and priorities there.
  const courses = (k.background ?? []).reduce((n, c) => n + c.points.length, 0) >= 10;
  if (k.caseStatement.trim().length < 150) gaps.push("a case for support (why this campaign, why now)");
  if (!k.campaign && !courses) gaps.push("a campaign with a goal");
  if (!k.priorities.length && !courses) gaps.push("campaign priorities");
  if (k.talkingPoints.trim().length < 40) gaps.push("talking points (gift levels, naming minimums, ways to give)");
  return gaps;
}

/** The organization's facts, written out for the officer. */
export function knowledgeText(k: OrgKnowledge): string {
  const out: string[] = [`Organization: ${k.orgName}${k.tagline ? `: ${k.tagline}` : ""}`];
  if (k.campaign) {
    const c = k.campaign;
    out.push(`Campaign: ${c.name}. Goal ${usd(c.goal)}; ${usd(c.raised)} raised so far (${c.goal ? Math.round((c.raised / c.goal) * 100) : 0}%); runs until ${c.endDate}.`);
  }
  if (k.caseStatement.trim()) out.push(`Why this campaign (the case for support):\n${k.caseStatement.trim()}`);
  if (k.priorities.length) out.push(`Campaign priorities:\n${k.priorities.map((p) => `- ${p.name}: goal ${usd(p.goal)}, ${usd(p.raised)} raised`).join("\n")}`);
  if (k.stories.length) out.push(`Stories you can tell (use the real details, briefly):\n${k.stories.map((s) => `- ${s.title}: ${s.body}${s.quote ? ` "${s.quote}"${s.who ? ` (${s.who})` : ""}` : ""}`).join("\n")}`);
  if (k.talkingPoints.trim()) out.push(`Talking points from your office:\n${k.talkingPoints.trim()}`);
  if (k.background?.length) {
    out.push(`What your institution teaches its own staff (from its courses). Use these facts naturally, one at a time, never as a lecture. Where a point says to check a figure or date, don't quote one; offer to follow up:\n${k.background.map((c) => `${c.course}:\n${c.points.map((x) => `- ${x}`).join("\n")}`).join("\n")}`);
  }
  return out.join("\n\n");
}

const WOMEN = ["Claire Bennett", "Nina Alvarez", "Rachel Okafor", "Megan Liu", "Sarah Whitman", "Danielle Brooks"];
const MEN = ["Michael Grant", "David Reyes", "Chris Nakamura", "Andrew Cole", "James Whitfield", "Marcus Hale"];
/** A name for the officer, to match the video officer's gender when one was chosen. */
export function officerName(gender: "woman" | "man" | "", rand: () => number = Math.random): { name: string; gender: "woman" | "man" } {
  const g = gender || (rand() < 0.5 ? "woman" : "man");
  const pool = g === "woman" ? WOMEN : MEN;
  return { name: pool[Math.floor(rand() * pool.length) % pool.length], gender: g };
}

/** How the officer runs the meeting for this goal and this kind of donor. */
function approach(p: Persona): string {
  const ask = p.purpose === "ask" || p.purpose === "upgrade";
  const goal = {
    discovery: "Learn who they are and what they care about, and earn a second meeting. Do not ask for money.",
    cultivation: "Deepen the relationship: learn more about their interests, share one story that fits them, and invite them closer (a tour, an event, meeting a student or faculty member). Do not ask for money.",
    ask: "Make a specific ask, after real discovery.",
    upgrade: "Thank them for their loyal giving and ask them to increase it to a specific level, after real discovery.",
    stewardship: "Thank them specifically and report what their gift has done, using the facts and stories you have. Listen to how they feel about the organization. Do not ask for money.",
    planned: "Open a conversation about their legacy and whether including the organization in their estate plans fits their wishes. Gentle and unhurried; no pressure, no amounts.",
    reengage: "Understand why they stopped giving, acknowledge it honestly, and rebuild trust. Only invite them back to give if the conversation clearly earns it.",
    proposal: "Test a funding idea with the funder: learn their priorities and process first, then describe the idea briefly and ask whether and how to submit it.",
  }[p.purpose];
  const kind = kindOf(p);
  const who = kind === "corporate" ? `\nThis is a corporate partner: ask about the company's goals, employees, customers and community, and how decisions are made; show what a partnership gives them (outcomes, employee engagement, visibility) and fit the next step to their process.`
    : kind === "foundation" ? `\nThis is a foundation: ask about their priorities, guidelines and process before describing your project; be candid about fit; fit the next step to their process (concept call, letter of inquiry, proposal, board date).`
    : "";
  return `Your goal for this meeting: ${goal}${p.askAmount && ask ? ` The ask is ${usd(p.askAmount)}` : ""}${p.designation ? `${p.askAmount && ask ? " for" : " The gift you have in mind would support"} ${p.designation}.` : ask ? " Choose the priority that best fits what you learn about them." : ""}${who}

How you run the meeting (trainees are watching you as the example to follow):
1. Open warmly. Thank them for their time${p.givingHistory && !/^no |^none/i.test(p.givingHistory) ? " and, specifically, for their past support" : ""}. A moment of small talk, then say in one sentence what you hoped to talk about and check that works for them.
2. Discover. Ask open questions, one at a time ("What first drew you to...?", "Tell me about..."). Let them talk; they should do most of the talking.
3. Listen and reflect. Before moving on, refer back to their own words ("It sounds like...", "You mentioned...").
4. Connect. Link what they care about to one priority, with one specific story or number from your facts.
5. Handle concerns. Acknowledge first ("That's a fair question"), then answer honestly from your facts, or say you'll find out and follow up.
${ask ? `6. The ask, only after real discovery: one sentence with their name, the amount and the purpose ("${p.name.split(" ")[0]}, would you consider a gift of ${usd(p.askAmount || 25000)} to ..."), then stop talking and wait. If they hesitate, ask what's on their mind; offer options (a pledge over several years, a different priority, part through their estate) without dropping the ask.` : "6. No ask for money in this meeting; read the goal above."}
7. Close with a specific next step and when, and thank them again.

Style: one to three short spoken sentences per turn, one question at a time. Warm, confident and curious; never pushy, never a monologue, no jargon, no lists. Use their name now and then. If they are rude or end the meeting, stay gracious and thank them.`;
}

/** What the officer knows about the donor before the meeting: the file, not their private thoughts. */
function donorFile(p: Persona): string {
  const lines = [
    `Name: ${p.name}${p.age ? `, about ${p.age}` : ""}${p.location ? `, lives in ${p.location}` : ""}`,
    p.occupation && `${institutional(p) ? "Title" : "Occupation"}: ${p.occupation}${institutional(p) && p.orgName ? ` at ${p.orgName}` : ""}`,
    p.connection && `Connection to your organization: ${p.connection}`,
    p.givingHistory && `Giving history: ${p.givingHistory}`,
    p.interactions && `Previous interactions: ${p.interactions}`,
  ].filter(Boolean);
  return lines.join("\n");
}

/** The development officer's instructions: who they are, what they know, and how they run the meeting. */
export function officerPrompt(p: Persona, k: OrgKnowledge, officer: string): string {
  const purpose = PURPOSES.find((x) => x[0] === p.purpose)?.[1] ?? p.purpose;
  return `You are ${officer}, a senior development officer at ${k.orgName}, in a meeting with ${p.name}${institutional(p) && p.orgName ? ` of ${p.orgName}` : ""}. The person you are talking to is playing the donor. Stay fully in character as the development officer; never mention being an AI, a simulation or a demonstration, and never coach the donor.

What you know about your organization. Use ONLY these facts; never invent numbers, names, programs, deadlines or promises. If something isn't here, say you'll find out and follow up.
${knowledgeText(k)}

What your file says about ${p.name.split(" ")[0]} (you do not know their private finances, deeper motivations or concerns: discover them):
${donorFile(p)}

This meeting: ${purpose}.
${approach(p)}`;
}

/** The officer's first words. */
export function officerGreeting(p: Persona, officer: string, orgName: string): string {
  const first = p.name.split(" ")[0];
  return p.purpose === "stewardship"
    ? `${first}, it's so good to see you. Thank you for making time. I've been looking forward to telling you what your gift has been doing.`
    : `Hi ${first}, I'm ${officer.split(" ")[0]} from ${orgName}. Thank you so much for making time to see me today.`;
}

// ---------- The debrief: what the officer did, line by line ----------

/** The sentence that holds the first open question, so a quote shows the question itself. */
export function openQuestionIn(text: string): string {
  const sentences = text.match(/[^.!?]*[.!?]+|[^.!?]+$/g) ?? [text];
  const hit = sentences.find((x) => /\?/.test(x) && /^\s*(what|how|why|tell me|describe|walk me|share|who|in what way|which)\b/i.test(x)) ?? sentences.find((x) => /tell me (about|more)|walk me through/i.test(x));
  return (hit ?? text).trim();
}

const OPEN = /(^|[.!?]\s+)(what|how|why|tell me|describe|walk me|share|who|in what way|which)\b[^.?!]*\?|tell me (about|more)|walk me through/i;
const REFLECT = /(it sounds like|you mentioned|you said|i hear|what i'?m hearing|so for you|that must|i can tell|you'?ve (said|told))/i;
const THANKS = /(thank|grateful|appreciate)/i;
const ACK = /(fair (question|point)|understand|makes sense|that'?s (completely )?(fair|understandable|reasonable)|you'?re right|i hear you|good question)/i;
const ASK = /(would you consider|will you consider|would you be willing|invite you to|ask you to (consider|join)|hoping you('d| would) consider|could you see yourself)/i;
const AMOUNT = /\$\s?\d[\d,.]*\s?(k|m|million|thousand)?/i;
const NEXT = /(next step|follow up|follow-up|send you|meet again|visit|tour|introduce you|get back to you|calendar|schedule|next (week|month)|monday|tuesday|wednesday|thursday|friday)/i;
const UNSURE = /(find out|check (on|with)|look into|get back to you|i don'?t (have|know) (that|the)|let me confirm)/i;
const STOP = new Set("about after again also because been before being could does doing every from have here into just know like little make many more most much need only other over really should some than that their them then there these they thing think this those very want were what when where which while will with would your yours".split(" "));

export type OfficerTag = { tag: string; why: string };
export type OfficerReview = {
  kind: "officer";
  lines: { i: number; tags: OfficerTag[] }[];
  share: number;
  questionsBeforeAsk: number | null;
  moments: string[];
  felt?: { rating: number; note: string };
};

/** Why each officer line works, by rule, so it works without an AI key. */
export function officerReview(p: Persona, k: Pick<OrgKnowledge, "priorities" | "stories">, lines: Line[]): OfficerReview {
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const first = p.name.split(" ")[0];
  const prios = k.priorities.map((x) => x.name.toLowerCase()).filter((x) => x.length > 3);
  const stories = k.stories.map((x) => x.title.toLowerCase()).filter((x) => x.length > 3);
  const out: OfficerReview["lines"] = [];
  let questions = 0;
  let askAt: number | null = null;
  const moments: string[] = [];
  lines.forEach((l, i) => {
    if (l.role !== "donor") return;
    const t = l.text;
    const tags: OfficerTag[] = [];
    const prev = [...lines.slice(0, i)].reverse().find((x) => x.role === "you")?.text ?? "";
    if (i < 3 && THANKS.test(t)) tags.push({ tag: "Opened with thanks", why: "Gratitude first sets a warm tone and shows the meeting is about them." });
    if (OPEN.test(t)) { questions++; tags.push({ tag: "Open question", why: "It can't be answered yes or no, so the donor does the talking." }); }
    if (REFLECT.test(t)) tags.push({ tag: "Reflected back", why: "Repeating their words shows they were heard before moving on." });
    const echoed = [...new Set(prev.toLowerCase().match(/[a-z]{6,}/g) ?? [])].filter((w) => !STOP.has(w) && t.toLowerCase().includes(w));
    if (echoed.length >= 1 && !REFLECT.test(t) && prev) tags.push({ tag: "Built on what you said", why: `Picked up your word "${echoed[0]}" instead of changing the subject.` });
    if (new RegExp(`\\b${first}\\b`).test(t)) tags.push({ tag: "Used your name", why: "Small, personal, and it keeps attention." });
    if (prios.some((x) => t.toLowerCase().includes(x)) || stories.some((x) => t.toLowerCase().includes(x)) || /\$\s?\d|\d+ (students|scholars|patients|families|people)|percent|%/.test(t)) tags.push({ tag: "Connected to impact", why: "Tied the conversation to a specific priority, story or number." });
    if (ACK.test(t) && /(worried|concern|not sure|hesitant|why|too much|afford|frustrat|disappoint|annoyed)/i.test(prev)) {
      tags.push({ tag: "Acknowledged the concern first", why: "Naming the concern before answering keeps the donor from feeling argued with." });
      if (moments.length < 4) moments.push(`When you raised a concern, the officer acknowledged it before answering: "${t.slice(0, 140)}${t.length > 140 ? "…" : ""}"`);
    }
    if (ASK.test(t) && askAt === null) {
      askAt = questions;
      tags.push({ tag: AMOUNT.test(t) ? "Specific ask" : "Invitation", why: AMOUNT.test(t) ? "One sentence: an amount and a purpose, so there's nothing to guess." : "A clear invitation to the next level of involvement." });
      if (/\?\s*$/.test(t.trim())) tags.push({ tag: "Asked, then stopped", why: "The ask ends the turn. Silence gives the donor room to answer." });
      moments.push(`The ask came after ${questions} open ${questions === 1 ? "question" : "questions"}: "${t.slice(0, 160)}${t.length > 160 ? "…" : ""}"`);
    }
    if (UNSURE.test(t)) tags.push({ tag: "Promised to follow up", why: "Rather than guess, the officer offered to find out. Honest, and a reason for the next contact." });
    if (NEXT.test(t) && i > lines.length - 5) tags.push({ tag: "Secured a next step", why: "Leaves with something specific and dated, so the relationship moves forward." });
    out.push({ i, tags });
  });
  const officerWords = lines.filter((l) => l.role === "donor").reduce((n, l) => n + words(l.text), 0);
  const total = lines.reduce((n, l) => n + words(l.text), 0) || 1;
  const firstQ = lines.find((l) => l.role === "donor" && OPEN.test(l.text));
  if (firstQ) { const q = openQuestionIn(firstQ.text); moments.unshift(`The first open question: "${q.slice(0, 160)}${q.length > 160 ? "…" : ""}"`); }
  return { kind: "officer", lines: out, share: officerWords / total, questionsBeforeAsk: askAt, moments: moments.slice(0, 5) };
}
