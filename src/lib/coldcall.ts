// Cold-call practice: a voice-only phone call to book a visit. The phone rings,
// then the donor, their spouse, their assistant or their voicemail answers.
// Scored in plain code from the transcript (and the call's timings when the
// browser has them), so every point comes from something said on the call.
import type { Line, Persona, Purpose } from "./simulator";
import { randomPersona, type Locks } from "./random-donor";

/** Longest call, in minutes; a gentle cue a minute before. */
export const CALL_MINUTES = 5;
/** Voicemail: the message after the tone, in seconds. */
export const VOICEMAIL_SECONDS = 30;
/** The number the officer leaves on voicemail drills. */
export const CALLBACK_NUMBER = "(806) 555-0147";

export const ANSWERERS = [
  ["donor", "The donor", "They pick up themselves."],
  ["spouse", "Their spouse", "The donor isn't home; win over the person who answers."],
  ["assistant", "An assistant", "A gatekeeper at the donor's office."],
  ["voicemail", "Voicemail", "Leave a message under 30 seconds. Doesn't count toward your monthly calls."],
] as const;
export type Answerer = (typeof ANSWERERS)[number][0];

export const SITUATIONS = [
  ["reengage", "Lapsed donor", "Gave for years, then stopped."],
  ["upgrade", "Loyal small donor", "Gives every year; never been visited."],
  ["discovery", "No relationship yet", "A first call to someone you've never met."],
  ["cultivation", "Came to an event", "Met briefly at a recent event."],
] as const;
export type Situation = (typeof SITUATIONS)[number][0];

export const MOODS = [
  ["warm", "Friendly"],
  ["busy", "Busy"],
  ["skeptical", "Skeptical"],
] as const;
export type Mood = (typeof MOODS)[number][0];

/** What each difficulty means on the phone, shown before the call. */
export const DIFFICULTY_NOTE: Record<"easy" | "realistic" | "tough", [string, string]> = {
  easy: ["Easy", "Patient and fairly open. One mild brush-off; rarely hangs up."],
  realistic: ["Realistic", "One or two brush-offs. Hangs up if you ramble, stumble a lot or don't say why you're calling within 30 seconds."],
  tough: ["Tough", "Two or three brush-offs and little patience. Hangs up fast if you sound unsure or push."],
};

export type CallSetup = { answerer: Answerer; situation: Situation; mood: Mood; difficulty: Persona["difficulty"]; helper?: { name: string; gender: "woman" | "man"; role: "spouse" | "assistant" }; school: string };

const pick = <T,>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];

const HELPERS = { woman: ["Karen", "Linda", "Denise", "Maria", "Beth", "Angela"], man: ["Steve", "Mark", "Carlos", "Greg", "Tom", "James"] };

/** A practice call: the donor, who answers, and how it should go. "random" picks for you. */
export function newCall(choice: { answerer?: string; situation?: string; mood?: string; difficulty?: string }, school: string, r: () => number = Math.random): { persona: Persona; call: CallSetup } {
  const answerer = (ANSWERERS.some((a) => a[0] === choice.answerer) ? choice.answerer : pick(r, ["donor", "donor", "donor", "spouse", "assistant", "voicemail"])) as Answerer;
  const situation = (SITUATIONS.some((s) => s[0] === choice.situation) ? choice.situation : pick(r, SITUATIONS.map((s) => s[0]))) as Situation;
  const mood = (MOODS.some((m) => m[0] === choice.mood) ? choice.mood : pick(r, MOODS.map((m) => m[0]))) as Mood;
  const difficulty = (["easy", "realistic", "tough"].includes(choice.difficulty ?? "") ? choice.difficulty : pick(r, ["easy", "realistic", "realistic", "tough"])) as Persona["difficulty"];
  const locks: Locks = { purpose: situation as Purpose, difficulty, personality: mood === "warm" ? "warm" : mood };
  const persona = randomPersona(locks, r);
  if (situation === "upgrade") {
    // A loyal small donor: a modest yearly gift, never visited.
    const yearly = pick(r, [100, 150, 250, 500, 750, 1000, 1500, 2500]);
    persona.givingHistory = `Gives $${yearly.toLocaleString("en-US")} a year and has for ${3 + Math.floor(r() * 15)} years`;
    persona.largestGift = yearly * 2;
    persona.interactions = "Never visited by anyone from the development office";
  }
  let helper: CallSetup["helper"];
  if (answerer === "spouse") {
    const g = persona.gender === "man" ? "woman" : "man";
    helper = { name: `${pick(r, HELPERS[g])} ${persona.name.split(" ").slice(-1)[0]}`, gender: g, role: "spouse" };
  } else if (answerer === "assistant") {
    const g = r() < 0.6 ? "woman" : "man";
    helper = { name: `${pick(r, HELPERS[g])} ${pick(r, ["Reyes", "Nguyen", "Brooks", "Patel", "Cole", "Ward"])}`, gender: g, role: "assistant" };
  }
  return { persona, call: { answerer, situation, mood, difficulty, helper, school } };
}

/** Who's on the line, for the screen and the debrief. */
export function whoAnswers(p: Persona, c: CallSetup): string {
  if (c.answerer === "voicemail") return `${p.name}'s voicemail`;
  if (c.helper) return `${c.helper.name}, ${c.helper.role === "spouse" ? `${p.name.split(" ")[0]}'s ${c.helper.gender === "woman" ? "wife" : "husband"}` : `${p.name.split(" ")[0]}'s assistant`}`;
  return p.name;
}

/** How the phone is answered: the first thing the caller hears. */
export function pickUpLine(p: Persona, c: CallSetup, r: () => number = Math.random): string {
  const first = p.name.split(" ")[0];
  if (c.answerer === "voicemail") return `Hi, you've reached ${first}. I can't take your call right now. Leave your name and number and I'll call you back.`;
  if (c.answerer === "spouse") return pick(r, ["Hello?", `Hello, ${p.name.split(" ").slice(-1)[0]} residence.`, "Hi, who's calling?"]);
  if (c.answerer === "assistant") return pick(r, [`${first}'s office, this is ${c.helper!.name.split(" ")[0]}.`, `Good morning, ${p.name}'s office.`]);
  return c.mood === "busy" ? pick(r, ["Yeah, hello?", `This is ${first}.`]) : pick(r, ["Hello?", `Hello, this is ${first}.`, "Hi, who's this?"]);
}

const PHONE = `You are on a real phone call, voice only. Talk like a person on the phone:
- Short turns, one or two sentences. Answer what was asked, then stop and let them talk.
- Use small natural words ("oh", "hm", "well", "sure") now and then, never in every turn.
- Never read lists, never summarize, never sound like customer service, never mention being an AI or a practice exercise.
- If you didn't catch something, say so ("Sorry, you broke up there").
- The call lasts at most ${CALL_MINUTES} minutes. If the caller rambles past a minute without saying why they're calling, get impatient.`;

const RULES = `How it ends:
- If you agree to meet (or to a call back at a set time), confirm it back in your own words with the day and time, like "Okay, Tuesday at ten works."
- If you won't meet, say so plainly, like "I'm not interested, thanks" or "Please just mail me something."
- Never invent a meeting the caller didn't propose. If they never ask for a meeting, don't offer one.
- When the call is over for you (agreed, declined, or you're hanging up), end your last sentence with the word "Goodbye."`;

/** When the person who answers hangs up on the caller, by difficulty. */
const HANG_UP: Record<Persona["difficulty"], string> = {
  easy: "You're patient. Only hang up if the caller is rude, asks you for money on this first call, or still hasn't said who they are and why after a full minute.",
  realistic: "Hang up politely (\"I'm going to let you go. Goodbye.\") if the caller hasn't said who they are and why they're calling within about 30 seconds; rambles for more than 40 seconds without asking you anything; stumbles, restarts or contradicts themselves again and again so you can't follow; gets your name wrong twice; asks you for money on this first call; or argues with you after you've said no.",
  tough: "You have little patience. Hang up (\"I've got to go. Goodbye.\") the moment the caller sounds scripted or unsure, stumbles over their words, doesn't say who they are and why in the first 20 seconds, talks for 30 seconds without asking you anything, asks for money, or pushes after your first brush-off without acknowledging it.",
};

/** The AI's instructions for this call (whoever picks up). */
export function callPrompt(p: Persona, c: CallSetup): string {
  const first = p.name.split(" ")[0];
  const caller = `Someone from ${c.school}'s development office is calling. You don't know why yet.`;
  const hard = c.difficulty === "easy" ? "Be fairly open: one mild brush-off, then agree if they ask clearly." : c.difficulty === "tough" ? "Be hard to book: raise two or three brush-offs (\"I'm busy\", \"just send me something\", \"how did you get this number?\", \"I already give\") and only agree if they acknowledge your concern, give a specific personal reason and propose a specific time." : "Raise one or two realistic brush-offs, and agree if they handle them well and propose a clear time.";
  if (c.answerer === "voicemail") {
    return `You are ${first}'s voicemail. You have already played the greeting. From now on say nothing at all, ever, whatever you hear. Stay completely silent.`;
  }
  if (c.answerer === "spouse" && c.helper) {
    return `You are ${c.helper.name}, ${p.name}'s ${c.helper.gender === "woman" ? "wife" : "husband"}, answering the home phone. ${first} is out (at a meeting, back this evening). ${caller}
What you know about ${first}: ${p.occupation}; ${p.connection}; giving: ${p.givingHistory}; cares about ${p.interests}. Family: ${p.family}.
How you behave: protective of ${first}'s time and wary of fundraising calls. You can take a message, or say when ${first} is usually free, or set a call-back time, if the caller is courteous, explains who they are and why, and asks rather than pushes. ${c.mood === "skeptical" ? "You suspect this is a sales call." : c.mood === "busy" ? "You're in the middle of something." : "You're friendly."} ${hard}
${RULES}\n${HANG_UP[c.difficulty]}\n\n${PHONE}`;
  }
  if (c.answerer === "assistant" && c.helper) {
    return `You are ${c.helper.name}, executive assistant to ${p.name} (${p.occupation}), answering the office line. ${caller}
${first}'s calendar is full and you screen calls. You put calls through, or book a short meeting, only when the caller is clear about who they are, why it matters to ${first}, and respects your role. You can offer a 15-minute slot or a call back time if they earn it. ${c.mood === "skeptical" ? "You're suspicious of cold calls." : c.mood === "busy" ? "Phones are ringing; you're brisk." : "You're polite and helpful."} ${hard}
${RULES}\n${HANG_UP[c.difficulty]}\n\n${PHONE}`;
  }
  const why = c.situation === "reengage" ? `You gave ${p.givingHistory}. You stopped because: ${p.interactions}.` : c.situation === "upgrade" ? `You give ${p.givingHistory}. Nobody from the school has ever visited you.` : c.situation === "discovery" ? `${p.givingHistory}. You don't know anyone in the development office. ${p.interactions}.` : `${p.givingHistory}. You met someone from the school briefly at a recent event.`;
  return `You are ${p.name}, ${p.age ?? 55}, ${p.occupation}, in ${p.location}. ${p.connection}. ${why} You care about ${p.interests}. Family: ${p.family}. Concerns: ${p.objections}.
${caller} The phone just rang and you answered. ${c.mood === "busy" ? "You're busy and want this short." : c.mood === "skeptical" ? "You're wary of fundraising calls." : "You're friendly but have no idea why they're calling."} ${hard}
${RULES}\n${HANG_UP[c.difficulty]}\n\n${PHONE}`;
}

/** "Switch seats" on the phone: the AI officer calls and the person plays whoever answers. */
export function officerCallPrompt(p: Persona, c: CallSetup, officer: string, knowledge: string): string {
  const target = c.answerer === "spouse" ? `${p.name}'s spouse answers the home phone` : c.answerer === "assistant" ? `${p.name}'s assistant answers the office line` : `${p.name} answers`;
  return `You are ${officer}, a skilled development officer at ${c.school}, making a short phone call to book a visit with ${p.name} (${p.occupation}; ${p.connection}; giving: ${p.givingHistory}; cares about ${p.interests}). ${target}; the person you're talking to is played by a colleague who is learning from you.
Show a model cold call: in the first 20 seconds give your name, ${c.school}, and a short personal reason for calling (thank them for something specific, or name what they care about), and ask if it's a good time. Ask one or two questions and listen. Acknowledge any brush-off warmly, answer it in one sentence, and come back to the visit. Ask for a 20-minute visit with two specific options (a day and time, a place). Confirm the time back, say you'll send a calendar note, and thank them. Never ask for money on this call. If they say no, thank them and offer to send a short update instead.
What you know about ${c.school}: ${knowledge.slice(0, 2500)}
${PHONE}`;
}

// ---------- Scoring ----------

/** A spoken turn, with when it started on the call (seconds from pick-up) when the browser knows. */
export type Said = { role: "you" | "donor"; text: string; t?: number };

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const QUESTION = /\?|^(what|how|why|when|where|who|would|could|can|do|does|did|are|is|have|has|may)\b/i;
const REASON = /(reason (i'?m|i am) calling|i'?m calling (to|because|about|since)|calling to|calling because|i wanted to|the reason|wanted to (thank|reach|connect|ask)|reaching out (to|because))/i;
const PERMISSION = /(good time|bad time|a (quick )?(minute|moment|second)|few minutes|is now ok|catch you at|do you have time|got a (minute|second))/i;
const INTRO = /(this is|my name is|it'?s \w+ (from|with)|i'?m \w+ (from|with))/i;
const THANKS = /(thank|grateful|appreciate)/i;
const PURPOSE = /(hear (your|about)|your (perspective|thoughts|advice|story)|update you|share (an update|what|how)|show you|learn (about|more|what)|get your|introduce myself)/i;
const GENERIC = /(get to know you|touch base|just checking in)/i;
const REFLECT = /(it sounds like|you mentioned|you said|i hear you|so you|that makes sense|i understand)/i;
const ACK = /(understand|of course|totally|absolutely|fair|i hear you|makes sense|no problem|completely|i get (it|that)|that'?s (ok|okay|fine)|i respect)/i;
const ARGUE = /(but you (should|need|have to)|you'?re wrong|that'?s not true|you have to)/i;
const BRUSH = /(busy|not a good time|bad time|send me (something|an email|it)|mail me|email me|not (really |that |too )?interested|how did you get (my|this)|already give|already gave|call (me )?back|talk to my (wife|husband|spouse)|take a message|don'?t (really )?have time|what'?s this about|is this a sales|on the do not call|why are you calling|in a meeting|isn'?t (available|here|in))/i;
const MEET = /(meet|get together|coffee|lunch|breakfast|visit|stop by|come by|drop by|sit down|swing by|\b\d+\s*minutes\b|zoom|call (you )?back|set up a (time|call)|on your calendar|calendar)/i;
const ASKING = /(would you|could we|can (we|i)|are you (open|free|available)|is there a (time|day)|what (day|time)|how about|does .* work|would .* work|let'?s)/i;
const WHEN = /(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|this week|morning|afternoon|evening|\b\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.|o'?clock)\b|\b(at|around) (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|\d{1,2})\b|\bnoon\b)/i;
const YES = /(that works|works for me|sounds (good|great|fine)|sure|okay|ok\b|yes|yeah|let'?s do|see you|i can do|i'?ll be there|put me down|that'?s fine|perfect)/i;
const NO = /(not interested|no thank|no,? thanks|please (just )?(mail|send|email)|take me off|don'?t call|i'?ll pass|not going to happen|i'?m going to (hang up|go)|goodbye\.?$)/i;
const NEXT = /(send (you )?(a |an )?(calendar|invite|invitation|confirmation|email|note|text)|look forward|see you (then|on)|i'?ll (follow up|call|send|email|text|reach out)|talk (to you )?soon)/i;
const FILLER = /\b(um+|uh+|erm|you know|i mean|kind of|sort of|basically|literally)\b/gi;
/** Stumbles: a word said twice in a row ("I I", "the the") or a restart ("sorry, let me", "what I meant"). */
const STUMBLE = /\b(\w+)[\s,.-]+\1\b|\b(sorry,? let me|let me start (over|again)|what i meant|i mean to say|scratch that)\b/gi;

export type Outcome = "booked" | "maybe" | "declined" | "hungup";
export const OUTCOME_LABEL: Record<Outcome, string> = { booked: "Meeting booked", maybe: "Maybe or call back", declined: "Declined", hungup: "They hung up" };

export type CallMetrics = {
  outcome: Outcome;
  reasonAt: number | null;
  talkShare: number;
  questions: number;
  fillersPerMin: number;
  stumbles: number;
  hungUp: boolean;
  asks: number;
  askAt: number | null;
  seconds: number;
  wpm: number | null;
  brushoffs: { said: string; handled: boolean }[];
};

export type CallFeedback = {
  kind: "call";
  score: number;
  summary: string;
  categories: { name: string; score: number; max: number; note: string }[];
  metrics: CallMetrics;
  strengths: string[];
  improve: string[];
  betterLine: string;
  comfort?: number;
};

export type VoicemailFeedback = {
  kind: "voicemail";
  score: number;
  summary: string;
  categories: { name: string; score: number; max: number; note: string }[];
  seconds: number;
  strengths: string[];
  improve: string[];
  betterLine: string;
  comfort?: number;
};

/** Fills in missing start times from a speaking pace of 150 words a minute (plus a pause between turns). */
export function withTimes(lines: Said[]): Said[] {
  if (lines.length && lines.every((l) => typeof l.t === "number")) return lines;
  let t = 0;
  return lines.map((l) => {
    const at = t;
    t += (words(l.text) / 150) * 60 + 1;
    return { ...l, t: at };
  });
}

const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** What the call achieved. */
export function outcomeOf(lines: Said[]): Outcome {
  // The other side agreed after the caller proposed a time, or confirmed one back.
  let proposed = false;
  let maybe = false;
  for (const l of lines) {
    if (l.role === "you") {
      if (MEET.test(l.text) && (ASKING.test(l.text) || WHEN.test(l.text))) proposed = true;
      continue;
    }
    if (NO.test(l.text) && !YES.test(l.text.replace(NO, ""))) return "declined";
    if (proposed && YES.test(l.text) && (WHEN.test(l.text) || /works|see you|i'?ll be there|put me down/i.test(l.text))) return "booked";
    if (/(call (back|again)|try (again|later)|let me (check|think|look)|i'?ll (let|tell|have) (him|her|them)|take a message|maybe)/i.test(l.text)) maybe = true;
  }
  return maybe || proposed ? "maybe" : "declined";
}

/** Scores a cold call out of 100, with the hard numbers. */
export function scoreCall(raw: Said[], p: Persona, c: CallSetup, seconds?: number, hungUp = false): CallFeedback {
  const lines = withTimes(raw.filter((l) => l.text.trim()));
  const me = lines.filter((l) => l.role === "you");
  const them = lines.filter((l) => l.role === "donor");
  const myWords = me.reduce((n, l) => n + words(l.text), 0);
  const theirWords = them.reduce((n, l) => n + words(l.text), 0);
  const last = lines.at(-1);
  const total = Math.max(1, Math.round(seconds ?? (last ? (last.t ?? 0) + (words(last.text) / 150) * 60 : 0)));
  const mine = me.map((l) => l.text).join(" ");
  const opening = me.filter((l) => (l.t ?? 0) <= 25).map((l) => l.text).join(" ") || (me[0]?.text ?? "");

  // Opening (15)
  let open = 0;
  const openNotes: string[] = [];
  if (INTRO.test(opening)) open += 4; else openNotes.push("say your name up front");
  const schoolWord = c.school.split(/\s+/).find((w) => w.length > 3) ?? "university";
  if (new RegExp(`(${schoolWord}|university|college|foundation|school)`, "i").test(opening)) open += 4; else openNotes.push(`say you're with ${c.school}`);
  const reasonLine = me.find((l) => REASON.test(l.text) || PURPOSE.test(l.text) || THANKS.test(l.text));
  const reasonAt = reasonLine ? Math.round(reasonLine.t ?? 0) : null;
  if (reasonAt !== null && reasonAt <= 20) open += 4; else if (reasonAt !== null && reasonAt <= 40) { open += 2; openNotes.push(`get to why you're calling sooner (it took ${reasonAt} seconds)`); } else openNotes.push("give the reason for your call in the first 20 seconds");
  if (PERMISSION.test(opening) || PERMISSION.test(me.slice(0, 2).map((l) => l.text).join(" "))) open += 3; else openNotes.push("ask if it's a good time");

  // Reason to meet (15)
  const personal = [p.interests, p.connection, p.givingHistory, p.occupation].join(" ").toLowerCase().match(/[a-z]{5,}/g) ?? [];
  const STOP = new Set(["years", "about", "their", "there", "which", "since", "would", "class", "first", "after", "before", "every", "students"]);
  const hooks = [...new Set(personal.filter((w) => !STOP.has(w) && mine.toLowerCase().includes(w)))];
  let reason = 0;
  if (THANKS.test(mine)) reason += 5;
  reason += hooks.length >= 2 ? 6 : hooks.length === 1 ? 4 : 0;
  if (PURPOSE.test(mine)) reason += 4;
  if (GENERIC.test(mine) && hooks.length === 0) reason = Math.max(0, reason - 3);
  reason = Math.min(15, reason);

  // Listening (15)
  const questions = me.reduce((n, l) => n + l.text.split(/(?<=[?.!])\s+/).filter((s) => QUESTION.test(s.trim()) && s.trim().split(/\s+/).length > 2).length, 0);
  const talkShare = myWords + theirWords ? Math.round((myWords / (myWords + theirWords)) * 100) : 0;
  let listen = questions >= 2 ? 6 : questions === 1 ? 3 : 0;
  listen += talkShare <= 60 ? 5 : talkShare <= 70 ? 2 : 0;
  if (REFLECT.test(mine)) listen += 4;

  // Brush-offs (20)
  const brushoffs: CallMetrics["brushoffs"] = [];
  lines.forEach((l, i) => {
    if (l.role !== "donor" || !BRUSH.test(l.text)) return;
    const reply = lines.slice(i + 1).find((x) => x.role === "you");
    const handled = Boolean(reply && ACK.test(reply.text) && !ARGUE.test(reply.text) && words(reply.text) <= 70 && (MEET.test(reply.text) || NEXT.test(reply.text) || QUESTION.test(reply.text)));
    brushoffs.push({ said: l.text.match(BRUSH)?.[0] ?? l.text.slice(0, 40), handled });
  });
  let brush: number;
  let brushNote: string;
  if (!brushoffs.length) { brush = 15; brushNote = "No brush-off came up on this call."; }
  else {
    const ok = brushoffs.filter((b) => b.handled).length;
    brush = Math.round((ok / brushoffs.length) * 20);
    brushNote = ok === brushoffs.length ? `Handled ${ok === 1 ? "the brush-off" : `all ${ok} brush-offs`}: acknowledged, answered briefly, came back to the visit.` : `Handled ${ok} of ${brushoffs.length} brush-offs. Acknowledge first ("That's fair"), answer in a sentence, then come back to the visit.`;
  }

  // Asking for the meeting (20)
  const askLines = me.filter((l) => MEET.test(l.text) && ASKING.test(l.text));
  const asks = askLines.length;
  const askAt = askLines[0] ? Math.round(askLines[0].t ?? 0) : null;
  let ask = 0;
  if (asks) ask += 8;
  if (askLines.some((l) => WHEN.test(l.text))) ask += 8;
  if (asks >= 1 && asks <= 2) ask += 4;
  const askNote = !asks ? "You never asked for a meeting. Ask clearly: \"Could I come by for 20 minutes next Tuesday or Thursday?\"" : asks > 2 ? `You asked ${asks} times, which can feel pushy. Ask clearly, handle the concern, ask once more at most.` : askLines.some((l) => WHEN.test(l.text)) ? "A clear ask with specific options." : "Offer two specific options (a day and a time) instead of an open-ended ask.";

  // Close (10)
  const said = outcomeOf(lines);
  const outcome: Outcome = hungUp && said !== "booked" ? "hungup" : said;
  let close = 0;
  const after = askAt === null ? [] : me.filter((l) => (l.t ?? 0) >= askAt);
  if (outcome === "booked") {
    if (after.some((l) => WHEN.test(l.text))) close += 5;
    if (NEXT.test(after.map((l) => l.text).join(" ")) || NEXT.test(me.at(-1)?.text ?? "")) close += 5;
  } else {
    if (THANKS.test(me.at(-1)?.text ?? "")) close += 3;
    if (NEXT.test(mine)) close += 3;
  }

  // Delivery (5)
  const minutes = Math.max(0.25, total / 60);
  const stumbles = (mine.match(STUMBLE) ?? []).length;
  const fillers = (mine.match(FILLER) ?? []).length + stumbles;
  const fillersPerMin = Math.round((fillers / minutes) * 10) / 10;
  const myMinutes = raw.every((l) => typeof l.t === "number") && me.length ? me.reduce((n, l, i) => {
    const next = lines[lines.indexOf(l) + 1];
    return n + Math.max(0.05, ((next?.t ?? total) - (l.t ?? 0)) / 60);
  }, 0) : null;
  const wpm = myMinutes ? Math.round(myWords / myMinutes) : null;
  let delivery = fillersPerMin <= 3 ? 3 : fillersPerMin <= 6 ? 1 : 0;
  delivery += wpm === null ? 1 : wpm >= 130 && wpm <= 180 ? 2 : 1;

  const categories = [
    { name: "Opening", score: open, max: 15, note: openNotes.length ? `Next time: ${openNotes.join("; ")}.` : "Name, school, reason and permission, all up front." },
    { name: "Reason to meet", score: reason, max: 15, note: hooks.length ? `Personal: you mentioned ${hooks.slice(0, 3).join(", ")}.` : "Make it personal: thank them for something specific or name what they care about." },
    { name: "Listening", score: listen, max: 15, note: `${questions} question${questions === 1 ? "" : "s"}; you talked ${talkShare}% of the time${talkShare > 60 ? " (aim for 60% or less)" : ""}.` },
    { name: "Handling brush-offs", score: brush, max: 20, note: brushNote },
    { name: "Asking for the meeting", score: ask, max: 20, note: askNote },
    { name: "Close", score: close, max: 10, note: outcome === "booked" ? (close >= 10 ? "Confirmed the time and the next step." : "Confirm the day and time back, and say you'll send a calendar note.") : "Even without a meeting, thank them and say what happens next." },
    { name: "Delivery", score: delivery, max: 5, note: `${fillersPerMin} filler words and stumbles a minute${stumbles ? ` (${stumbles} stumble${stumbles === 1 ? "" : "s"} or restart${stumbles === 1 ? "" : "s"})` : ""}${wpm ? `, about ${wpm} words a minute` : ""}.` },
  ];
  let score = categories.reduce((n, x) => n + x.score, 0);
  if (!me.length) score = 0;
  if (outcome === "booked") score = Math.max(score, 60);
  // Being hung up on caps the call: something lost them.
  if (outcome === "hungup") score = Math.min(score, 45);
  const metrics: CallMetrics = { outcome, reasonAt, talkShare, questions, fillersPerMin, stumbles, hungUp: outcome === "hungup", asks, askAt, seconds: total, wpm, brushoffs };
  const ranked = [...categories].sort((a, b) => a.score / a.max - b.score / b.max);
  const strengths = [...categories].sort((a, b) => b.score / b.max - a.score / a.max).filter((x) => x.score / x.max >= 0.7).slice(0, 3).map((x) => `${x.name}: ${x.note}`);
  const improve = ranked.filter((x) => x.score / x.max < 0.7).slice(0, 3).map((x) => `${x.name}: ${x.note}`);
  const first = p.name.split(" ")[0];
  const betterLine = !asks || !askLines.some((l) => WHEN.test(l.text))
    ? `"I'd love 20 minutes to hear what you think about ${p.interests.split(/[,;]/)[0]}. Would Tuesday at ten or Thursday afternoon work better?"`
    : reasonAt === null || reasonAt > 20
    ? `"Hi ${first}, this is [your name] from ${c.school}. I'm calling to thank you for ${p.givingHistory.toLowerCase().startsWith("no gift") ? "your interest" : "your support"}. Do you have two minutes?"`
    : `"That's completely fair. That's why I'd rather hear it from you in person. Could I buy you a coffee next week?"`;
  const summary = me.length
    ? `${OUTCOME_LABEL[outcome]} in ${fmtSec(total)}. ${outcome === "booked" ? "You got the visit." : outcome === "maybe" ? "You left the door open; follow up when you said you would." : outcome === "hungup" ? `${whoAnswers(p, c).split(",")[0]} hung up. ${reasonAt === null || reasonAt > 30 ? "They never heard why you were calling in time." : stumbles >= 3 ? "The stumbles made it hard to follow." : !questions ? "Nothing drew them in: ask them something about themselves early." : "Something lost them; read the notes below."}` : "No visit this time."}`
    : "Nothing you said was heard, so the call couldn't be scored. Check that your microphone is allowed and unmuted.";
  return { kind: "call", score: Math.max(0, Math.min(100, score)), summary, categories, metrics, strengths, improve, betterLine };
}

/** Scores a voicemail out of 100: short, name, number twice, one reason, when you'll call back. */
export function scoreVoicemail(raw: Said[], p: Persona, c: CallSetup, seconds?: number): VoicemailFeedback {
  const text = raw.filter((l) => l.role === "you").map((l) => l.text).join(" ").trim();
  const w = words(text);
  const secs = Math.round(seconds ?? (w / 150) * 60);
  const digitGroups = (text.match(/\d[\d\s().-]{5,}\d/g) ?? []).length + (text.match(/\b(eight|five|zero|oh)\b.{0,40}\b(one|four|seven)\b/gi) ?? []).length;
  const cats = [
    { name: "Under 30 seconds", score: secs <= VOICEMAIL_SECONDS ? 25 : secs <= 40 ? 12 : 0, max: 25, note: `About ${secs} seconds.` },
    { name: "Your name and school", score: (INTRO.test(text) ? 8 : 0) + (/(university|college|school|foundation)/i.test(text) || text.toLowerCase().includes((c.school.split(/\s+/)[0] ?? "").toLowerCase()) ? 7 : 0), max: 15, note: "Say who you are and where you're from first." },
    { name: "Number said twice", score: digitGroups >= 2 ? 25 : digitGroups === 1 ? 10 : 0, max: 25, note: digitGroups >= 2 ? "Number given twice, so they can write it down." : `Say ${CALLBACK_NUMBER} slowly, twice: once early, once at the end.` },
    { name: "One clear reason", score: REASON.test(text) || THANKS.test(text) || PURPOSE.test(text) ? 20 : 0, max: 20, note: "One sentence on why you're calling (a thank-you or a short visit)." },
    { name: "When you'll call back", score: /(i'?ll (try|call|reach|follow)|call you (again|back)|try you (again|back))/i.test(text) ? 15 : 0, max: 15, note: "Say when you'll try again, so it isn't on them." },
  ];
  const score = text ? cats.reduce((n, x) => n + x.score, 0) : 0;
  const first = p.name.split(" ")[0];
  return {
    kind: "voicemail",
    score,
    seconds: secs,
    summary: text ? `Voicemail of about ${secs} seconds.` : "Nothing you said was heard, so the message couldn't be scored.",
    categories: cats,
    strengths: cats.filter((x) => x.score === x.max).map((x) => x.name),
    improve: cats.filter((x) => x.score < x.max).map((x) => `${x.name}: ${x.note}`),
    betterLine: `"Hi ${first}, this is [your name] from ${c.school}, ${CALLBACK_NUMBER}. I'm calling to thank you for your support and to ask for 20 minutes of your time. I'll try you again Thursday morning. Again, ${CALLBACK_NUMBER}."`,
  };
}

// ---------- Monthly allowance ----------

/** Practice calls per person per month, by plan; pooled across the organization. */
// Price list v3 (December 2026): smaller allowances, lower prices; extra calls come in packs.
export const CALLS_PER_PERSON = { essentials: 5, professional: 12, enterprise: 18 } as const;
export type CallPlan = keyof typeof CALLS_PER_PERSON;
/** Every organization's pool is at least this many calls, so a small team can still practise. */
export const MIN_POOL = 20;

/** Essentials orgs are on Essentials; the donor package stands in for Enterprise; everything else is Professional. */
export function callPlan(features: readonly string[]): CallPlan {
  if (features.includes("ESSENTIALS")) return "essentials";
  if (features.includes("PIPELINE")) return "enterprise";
  return "professional";
}

/** Campus askers, boards and volunteers practise less: each adds this many calls a month. */
export const LIGHT_CALLS = 2;

export function callPool(features: readonly string[], people: number, light = 0): number {
  return Math.max(MIN_POOL, CALLS_PER_PERSON[callPlan(features)] * Math.max(light ? 0 : 1, people) + LIGHT_CALLS * light);
}

/** "warn" from 80% used, "out" at 100%. */
export function poolState(used: number, pool: number): "ok" | "warn" | "out" {
  return used >= pool ? "out" : used >= pool * 0.8 ? "warn" : "ok";
}

