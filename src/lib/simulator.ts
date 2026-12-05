// Donor meeting simulator: a donor the professional builds, a conversation,
// and a scored debrief. With an AI key, Claude plays the donor and coaches;
// without one, a built-in practice donor responds from the persona and the
// debrief uses the rubric rules below. Either way it costs nothing extra to run.

export const PURPOSES = [
  ["discovery", "Discovery visit (first meeting)"],
  ["cultivation", "Cultivation: deepen the relationship"],
  ["ask", "Make the ask"],
  ["stewardship", "Stewardship: thank and report impact"],
  ["upgrade", "Ask for an upgrade"],
  ["planned", "Planned gift conversation"],
  ["reengage", "Re-engage a lapsed donor"],
] as const;
export type Purpose = (typeof PURPOSES)[number][0];

export const PERSONALITIES = [
  ["warm", "Warm and talkative"],
  ["analytical", "Analytical: wants numbers and outcomes"],
  ["skeptical", "Skeptical of the institution"],
  ["busy", "Busy and direct"],
  ["reserved", "Reserved: slow to open up"],
] as const;
export type Personality = (typeof PERSONALITIES)[number][0];

export type Persona = {
  name: string;
  age: number | null;
  location: string;
  occupation: string;
  connection: string;
  givingHistory: string;
  largestGift: number;
  capacity: string;
  interactions: string;
  interests: string;
  family: string;
  objections: string;
  purpose: Purpose;
  askAmount: number;
  designation: string;
  personality: Personality;
  difficulty: "easy" | "realistic" | "tough";
};

export const PRESETS: { key: string; label: string; p: Persona }[] = [
  {
    key: "alumna",
    label: "Loyal alumna, first major gift",
    p: { name: "Dana Whitfield", age: 54, location: "Charlotte, NC", occupation: "Partner at a regional accounting firm", connection: "Class of 1993, business school; former student government treasurer", givingHistory: "Gave $1,000 to $2,500 to the annual fund for 18 consecutive years", largestGift: 2500, capacity: "$100K–$250K over five years", interactions: "Attended two reunions and a regional reception last spring; met the dean once", interests: "First-generation students, financial literacy, women in business", family: "Married, two children in college elsewhere", objections: "Tuition at other schools is a stretch right now; wonders why the university needs more money with its endowment", purpose: "ask", askAmount: 100000, designation: "An endowed scholarship for first-generation business students", personality: "warm", difficulty: "realistic" },
  },
  {
    key: "entrepreneur",
    label: "Skeptical entrepreneur, discovery",
    p: { name: "Marcus Okafor", age: 41, location: "Austin, TX", occupation: "Founder of a logistics software company (recently acquired)", connection: "Engineering alumnus, left before graduating", givingHistory: "No gifts on record", largestGift: 0, capacity: "Wealth screening suggests $1M+", interactions: "Ignored two letters; accepted a coffee after a faculty member he admires reached out", interests: "Startups, applied AI, students who work while in school", family: "Single", objections: "Thinks universities are slow and wasteful; doesn't want his name on anything", purpose: "discovery", askAmount: 0, designation: "", personality: "skeptical", difficulty: "tough" },
  },
  {
    key: "widow",
    label: "Longtime donor, legacy conversation",
    p: { name: "Eleanor Price", age: 78, location: "Rochester, NY", occupation: "Retired schoolteacher", connection: "Late husband was a chemistry professor for 30 years", givingHistory: "$500 a year for 26 years to the chemistry department", largestGift: 1500, capacity: "Modest income, significant home and retirement assets", interactions: "Comes to the annual lecture in her husband's name; handwritten notes to the department chair", interests: "Chemistry students, the lecture series, keeping her husband's memory alive", family: "Two adult children, four grandchildren", objections: "Wants to provide for her grandchildren first; finds estate talk uncomfortable", purpose: "planned", askAmount: 0, designation: "Endowing the lecture series through her estate", personality: "reserved", difficulty: "realistic" },
  },
  {
    key: "lapsed",
    label: "Lapsed donor, re-engagement",
    p: { name: "Raj Mehta", age: 47, location: "Chicago, IL", occupation: "Physician", connection: "Parent of a 2019 graduate", givingHistory: "Gave $5,000 a year to the parents fund 2015–2019, nothing since", largestGift: 5000, capacity: "$25K–$50K a year", interactions: "Complained in 2020 about how a housing issue for his son was handled; no visit since", interests: "Pre-med advising, mental health services", family: "Married; younger daughter applying to colleges", objections: "Still annoyed about the housing issue; feels forgotten after graduation", purpose: "reengage", askAmount: 5000, designation: "Student mental health services", personality: "busy", difficulty: "realistic" },
  },
  {
    key: "foundation",
    label: "Foundation program officer",
    p: { name: "Teresa Alvarez", age: 45, location: "Denver, CO", occupation: "Senior program officer, a regional family foundation", connection: "Foundation funded a small pilot two years ago", givingHistory: "$50,000 pilot grant for summer bridge programs", largestGift: 50000, capacity: "Grants up to $500K over three years", interactions: "Received the final report; one call with the program director", interests: "Measurable outcomes, rural students, sustainability after the grant ends", family: "", objections: "Board wants evidence and a plan to sustain the program without them", purpose: "ask", askAmount: 300000, designation: "Expanding the summer bridge program over three years", personality: "analytical", difficulty: "tough" },
  },
];

export type Line = { role: "you" | "donor"; text: string };

export function donorSystemPrompt(p: Persona): string {
  const purpose = PURPOSES.find((x) => x[0] === p.purpose)?.[1] ?? p.purpose;
  const style = PERSONALITIES.find((x) => x[0] === p.personality)?.[1] ?? p.personality;
  const level = { easy: "Be fairly open and forthcoming; reward reasonable effort.", realistic: "Behave like a real donor: share more as trust builds, raise your concerns naturally, don't make it easy.", tough: "Be guarded. Make the professional earn every piece of information. Push back on vague claims and premature asks." }[p.difficulty];
  return `You are role-playing a donor in a practice meeting with a fundraising professional at a nonprofit. Stay fully in character as the donor; never act as the fundraiser, never coach, never mention being an AI or a simulation.

The donor:
Name: ${p.name}${p.age ? `, age ${p.age}` : ""}${p.location ? `, lives in ${p.location}` : ""}
Occupation: ${p.occupation || "not stated"}
Connection to the organization: ${p.connection || "not stated"}
Giving history: ${p.givingHistory || "none"}${p.largestGift ? ` (largest gift $${p.largestGift.toLocaleString("en-US")})` : ""}
Private financial picture (never state it directly): ${p.capacity || "unknown"}
Previous interactions: ${p.interactions || "none"}
What they care about: ${p.interests || "not stated"}
Family: ${p.family || "not stated"}
Concerns and likely objections: ${p.objections || "none in particular"}
Personality: ${style}

The professional's goal for this meeting: ${purpose}${p.askAmount ? `, likely asking for about $${p.askAmount.toLocaleString("en-US")}` : ""}${p.designation ? ` for ${p.designation}` : ""}. You do not know their goal unless they reveal it.

How to play it: ${level} Reply in 1 to 4 natural spoken sentences, as you would across a table; no stage directions, lists or markdown. Reveal personal motivations only when asked good open questions. Raise your objections when they become relevant. If asked for a gift, respond honestly given your capacity, interest and how well the meeting has gone: you may say yes, ask for time, counter with a different amount, or decline. If the professional is pushy, talks too much or ignores what you said, become cooler.`;
}

export const COACH_SYSTEM = `You are an expert major-gift fundraising coach scoring a practice donor meeting. Score fairly against the rubric, quoting or pointing to specific moments. Plain sentences, no markdown.
Rubric categories, each 0 to 10: Rapport and opening; Discovery questions; Listening and reflecting; Connecting to impact; Purpose achieved (the ask, the invitation or the next step the meeting was for); Handling objections; Clear next step.
Overall score 0 to 100 reflects the whole meeting. Give 2 to 4 strengths, 2 to 4 things to improve, and one better line: a sentence the professional could have said at a key moment.`;

export const FEEDBACK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["score", "summary", "categories", "strengths", "improve", "betterLine"],
  properties: {
    score: { type: "integer" },
    summary: { type: "string" },
    categories: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "score", "note"], properties: { name: { type: "string" }, score: { type: "integer" }, note: { type: "string" } } } },
    strengths: { type: "array", items: { type: "string" } },
    improve: { type: "array", items: { type: "string" } },
    betterLine: { type: "string" },
  },
} as const;

export type Feedback = { score: number; summary: string; categories: { name: string; score: number; note: string }[]; strengths: string[]; improve: string[]; betterLine: string };

// ---------- Built-in practice donor ----------

const OPEN_Q = /^(what|how|why|tell me|describe|walk me|share|when you|who|in what way|could you tell)/i;
const isOpen = (t: string) => t.split(/(?<=[?.!])\s+/).some((s) => OPEN_Q.test(s.trim()) && /\?|tell me|walk me|describe/i.test(s));
const ASK_RE = /(would you consider|will you consider|ask you to|invite you to (join|make|consider)|could you (give|make|commit)|would you be willing to (give|make|commit|invest)|hoping you('d| would) (consider|join))/i;
const AMOUNT = /\$\s?\d[\d,.]*\s?(k|m|million|thousand)?/i;
const IMPACT = /(student|scholar|impact|outcome|change|lives|research|patients|program|graduat|first-gen|community)/i;
const REFLECT = /(it sounds like|you mentioned|you said|i hear|what i'm hearing|so for you|that must|i can tell)/i;
const THANKS = /(thank|grateful|appreciate)/i;
const NEXT = /(next step|follow up|follow-up|send you|meet again|visit|tour|introduce you|get back to you|calendar|schedule)/i;

/** Picks a reply from the persona and the conversation so far. Deterministic per turn so it feels consistent. */
export function practiceReply(p: Persona, history: Line[], said: string): string {
  const turn = history.filter((l) => l.role === "you").length;
  const pick = <T,>(a: T[]) => a[(turn + said.length) % a.length];
  const interests = p.interests.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  const objection = p.objections.split(/[;.]/).map((s) => s.trim()).filter(Boolean);
  const cool = p.personality === "skeptical" || p.personality === "busy" || p.difficulty === "tough";
  const asked = history.some((l) => l.role === "you" && ASK_RE.test(l.text));
  const openCount = history.filter((l) => l.role === "you" && isOpen(l.text)).length + (isOpen(said) ? 1 : 0);

  if (turn === 0) {
    return cool ? pick([`I've got about thirty minutes. What did you want to talk about?`, `Thanks for coming. I'll be honest, I wasn't sure about this meeting.`]) : pick([`It's lovely to meet you. Please, sit down. How are things on campus?`, `Thank you for making the trip. I always enjoy hearing what's new.`]);
  }
  if (ASK_RE.test(said)) {
    const amt = AMOUNT.exec(said)?.[0];
    if (openCount < 2) return `That's a big request, and frankly you haven't asked me much about what I care about. I'm not ready to talk numbers.`;
    if (!amt) return `I appreciate you asking. What amount did you have in mind, and what exactly would it do?`;
    if (objection[0] && p.difficulty !== "easy") return `${amt}. That's more than I've ever given. ${objection[0]}. Help me understand why now.`;
    return p.difficulty === "easy" ? `You know, I think I could do that. Let me talk with my family, but I'm inclined to say yes.` : `I need to think about it and talk with my advisor. It's not a no. Can you send me something in writing about how it would be used?`;
  }
  if (asked && /(understand|completely|of course|take your time|no pressure|what questions)/i.test(said)) return `Thank you for not pushing. Send me the proposal and let's talk again in a couple of weeks.`;
  if (REFLECT.test(said)) return interests[0] ? `Yes, exactly. ${interests[0]} matters to me because I've seen what it does for people who didn't have a head start. Nobody's really asked me about that before.` : `Yes, that's right. You've been listening.`;
  if (isOpen(said)) {
    const topics = [
      p.connection && `Well, ${p.connection.charAt(0).toLowerCase() + p.connection.slice(1)}. That shaped a lot of who I am.`,
      interests[0] && `I care about ${interests.slice(0, 2).join(" and ")}. That's where I'd want to make a difference.`,
      p.interactions && `I've been to a few things over the years. ${p.interactions.split(/[;.]/)[0]}. Honestly, I'm not sure anyone followed up.`,
      p.family && `My family comes first. ${p.family}.`,
      objection[0] && `If I'm candid: ${objection[0].charAt(0).toLowerCase() + objection[0].slice(1)}.`,
    ].filter(Boolean) as string[];
    return topics[Math.min(openCount - 1, topics.length - 1)] ?? `That's a good question. Let me think about it.`;
  }
  if (IMPACT.test(said) && /\d/.test(said)) return p.personality === "analytical" ? `Those numbers help. How do you measure whether it's working, and what happens when the funding ends?` : `That's encouraging to hear. Tell me more about one of those students.`;
  if (THANKS.test(said)) return `That's kind of you to say. I give because I believe in the place, mostly.`;
  if (said.split(/\s+/).length > 90) return cool ? `I'm sorry, you lost me there. What are you actually asking me?` : `That's a lot of information. What does it mean for someone like me?`;
  if (NEXT.test(said)) return `That works. Have someone send me the details and we'll find a time.`;
  if (/\?$/.test(said.trim())) return cool ? `Yes. Or no, it depends. What are you really trying to find out?` : `I suppose so, yes. ${interests[0] ? `I've always been drawn to ${interests[0]}.` : ""}`;
  return cool ? pick([`Mm-hmm. Go on.`, `Okay. And?`, `I've heard that before from your office.`]) : pick([`That's interesting.`, `I didn't know that. Tell me more.`, `Mm, I see.`]);
}

/** Rubric scoring for the practice donor (used when no AI key is set). */
export function ruleFeedback(p: Persona, lines: Line[]): Feedback {
  const you = lines.filter((l) => l.role === "you");
  const words = (ls: Line[]) => ls.reduce((n, l) => n + l.text.split(/\s+/).length, 0);
  const ratio = words(you) / Math.max(1, words(lines));
  const open = you.filter((l) => isOpen(l.text)).length;
  const reflect = you.filter((l) => REFLECT.test(l.text)).length;
  const impact = you.filter((l) => IMPACT.test(l.text)).length;
  const askIdx = you.findIndex((l) => ASK_RE.test(l.text));
  const askLine = askIdx >= 0 ? you[askIdx].text : "";
  const next = you.some((l) => NEXT.test(l.text));
  const thanks = you.slice(0, 3).some((l) => THANKS.test(l.text));
  const wantsAsk = p.purpose === "ask" || p.purpose === "upgrade";
  const c = (n: number) => Math.max(0, Math.min(10, Math.round(n)));
  const cats = [
    { name: "Rapport and opening", score: c((thanks ? 5 : 2) + (you[0] && !ASK_RE.test(you[0].text) ? 4 : 0) + (you.length > 3 ? 1 : 0)), note: thanks ? "You opened with appreciation." : "Open by thanking them for their past support or time." },
    { name: "Discovery questions", score: c(open * 2.5), note: `${open} open-ended questions (what, how, why, tell me).` },
    { name: "Listening and reflecting", score: c(reflect * 3 + (ratio < 0.5 ? 4 : ratio < 0.65 ? 2 : 0)), note: `You spoke ${Math.round(ratio * 100)}% of the words; aim for under 50%. You reflected back what you heard ${reflect === 1 ? "once" : `${reflect} times`}.` },
    { name: "Connecting to impact", score: c(impact * 2.5), note: impact ? "You tied the conversation to outcomes." : "Connect their interests to specific outcomes and people." },
    { name: "Purpose achieved", score: wantsAsk ? c(askIdx < 0 ? 0 : (AMOUNT.test(askLine) ? 6 : 3) + (askIdx >= 2 ? 3 : 0) + (p.designation && IMPACT.test(askLine) ? 1 : 0)) : c((open >= 3 ? 5 : open * 1.5) + (next ? 5 : 0)), note: wantsAsk ? (askIdx < 0 ? "The meeting was for an ask, and no ask was made." : AMOUNT.test(askLine) ? "You made a specific ask." : "Name a specific amount and purpose when you ask.") : "For this purpose, success is learning their motivations and securing the next step." },
    { name: "Handling objections", score: c(you.some((l) => /(understand|fair question|good point|that's fair|i hear you)/i.test(l.text)) ? 8 : 4), note: "Acknowledge a concern before you answer it." },
    { name: "Clear next step", score: next ? 9 : 2, note: next ? "You agreed a next step." : "Close with a specific next step and a date." },
  ];
  const score = Math.round((cats.reduce((n, x) => n + x.score, 0) / (cats.length * 10)) * 100);
  const strengths = cats.filter((x) => x.score >= 7).map((x) => `${x.name}: ${x.note}`);
  const improve = cats.filter((x) => x.score < 6).map((x) => `${x.name}: ${x.note}`);
  return {
    score,
    summary: you.length < 4 ? "A short practice. Try a full conversation of eight or more exchanges for a fuller picture." : `${score >= 75 ? "A strong meeting." : score >= 50 ? "A solid start with clear room to grow." : "Keep practising; focus on questions and listening."} Scored by the built-in rubric.`,
    categories: cats,
    strengths: strengths.length ? strengths : ["You showed up and practised, which is how this gets easier."],
    improve: improve.length ? improve.slice(0, 4) : ["Try the same donor on a tougher difficulty."],
    betterLine: wantsAsk ? `"${p.name.split(" ")[0]}, would you consider a gift of $${(p.askAmount || 25000).toLocaleString("en-US")} to ${p.designation || "the priority we discussed"}?" Then stop talking and wait.` : `"What would you most want your support to make possible here?"`,
  };
}
