// The 10-minute practice meeting: when each part should happen, what to say, and the
// signal that it's time to move on. The scorer, the AI coach's rubric and the debrief
// all read from here, so the grading and the advice always match.

import type { Persona } from "./simulator";

export const MEETING_MINUTES = 10;

/** Where each stage belongs in a 10-minute meeting (minutes from the start). */
export const PLAN = [
  { stage: "Opening and rapport", from: 0, to: 1, done: "one thank-you, one warm question, then the purpose in one sentence",
    typical: "First 5–10 minutes. Thank them, find a personal connection, confirm how much time they have, and state the purpose and a simple agenda." },
  { stage: "Discovery and listening", from: 1, to: 5, done: "three open questions and one summary they confirm",
    typical: "15–25 minutes. 5–8 open questions; you talk about 30% of the time or less; 2–3 summaries they confirm." },
  { stage: "Connecting to impact", from: 5, to: 7, done: "one story or fact tied to what they told you",
    typical: "5–10 minutes. 1–2 stories or results tied to what they said; share the proposal or case if it fits." },
  { stage: "The ask", from: 5, to: 8, done: "one sentence with an amount and a purpose, then silence",
    typical: "About two-thirds to three-quarters of the way through (minute 30–45). Amount, purpose and timeframe in one sentence, then silence." },
  { stage: "Their response", from: 8, to: 9, done: "acknowledge, answer once, check it helped",
    typical: "5–10 minutes. Acknowledge, ask what's behind any concern, answer it, and let them take it home if they need to." },
  { stage: "Next step", from: 9, to: 10, done: "one date and one action, said back to them",
    typical: "Last 5 minutes. A specific date, action and who does it; a thank-you within 24–48 hours and a contact report." },
] as const;

/** The real-meeting length the "typical" column describes. */
export const TYPICAL_MINUTES = "45–60";

/** Questions a 10-minute meeting needs before an ask. */
export const DISCOVERY_TARGET = 3;
/** The ask belongs between these minutes; earlier is rushed, later leaves no time for the answer. */
export const ASK_WINDOW = { from: 5, to: 8.5 } as const;

/** The rubric as the AI coach reads it, so AI and built-in scoring grade the same way. */
export const PLAN_RUBRIC = `This is a 10-minute practice meeting, so judge pacing against a 10-minute plan: opening and rapport in the first minute (thank them, state the purpose in one sentence); discovery from minute 1 to 5, where ${DISCOVERY_TARGET} good open questions and one confirmed summary are enough (do not expect five or more); connect to impact around minutes 5 to 7; in an ask meeting, make the ask between minutes ${ASK_WINDOW.from} and ${ASK_WINDOW.to} with an amount and a purpose, then stop talking; acknowledge and answer a concern once; close with one dated next step. An ask before ${DISCOVERY_TARGET} discovery questions or in the first few minutes is too early; no ask by about minute 8 in an ask meeting is too late. Estimate minutes from how far through the transcript a line is (about 140 spoken words a minute). A long warm-up that leaves no time for the ask is a pacing problem.`;

const first = (p: Persona) => p.name.split(" ")[0];
const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const cause = (p: Persona) => (p.interests || "").split(/,|;| and /)[0]?.trim().toLowerCase() || "what you care about";
const designation = (p: Persona) => (p.designation ? p.designation.charAt(0).toLowerCase() + p.designation.slice(1) : "the priority we talked about");

/** What to say, and when to move on, for one skill, using this donor's own details. */
export function coachTips(skill: string, p: Persona): { say: string[]; move: string } | null {
  const n = first(p);
  switch (skill) {
    case "Rapport and opening":
      return {
        say: [`"${n}, thank you for making the time${p.givingHistory && /\d/.test(p.givingHistory) ? ", and for your years of support" : ""}."`, `"What's kept you connected to us?"`, `"I'd love to hear what matters to you, and share an idea I think you'll care about."`],
        move: "Within the first minute: once they're talking easily, say the purpose in one sentence and start asking questions.",
      };
    case "Discovery questions":
      return {
        say: [`"What did your time here give you that you'd want a student to have today?"`, `"Tell me about a gift you've made that felt really meaningful."`, `"What would you most want to see change in the next ten years?"`],
        move: `After ${DISCOVERY_TARGET} open questions (about minute 5), and once you can say their top interest back to them in one sentence.`,
      };
    case "Listening and reflecting":
      return {
        say: [`"So what I'm hearing is that you care most about ${cause(p)}. Is that right?"`, `"Tell me more about that."`, `"Why does that matter to you?"`],
        move: "When they confirm your summary (\"Yes, exactly\"): that's your bridge to impact.",
      };
    case "Connecting to impact":
      return {
        say: [`"Because you care about ${cause(p)}, I want to show you what a gift does there."`, `"Last year, a student like the one you described…"`],
        move: "When they lean in or ask how it works (around minute 6 or 7): that's your opening to ask.",
      };
    case "Purpose achieved":
      return p.purpose === "ask" || p.purpose === "upgrade"
        ? {
            say: [`"${n}, would you consider a gift of ${money(p.askAmount || 25000)} for ${designation(p)}?"`, "Then stop talking and wait for their answer."],
            move: `Ask between minutes ${ASK_WINDOW.from} and 8, after ${DISCOVERY_TARGET} questions, a confirmed interest and a sign they're leaning in. Don't ask while a concern is still open.`,
          }
        : {
            say: [`"Would you be open to visiting campus and meeting a student this spring?"`, `"Could I come back with an idea that fits what you've told me?"`],
            move: "Use minutes 7 to 10 for the invitation and the next step, not more questions.",
          };
    case "Handling objections":
      return {
        say: [`"That's a fair question."`, `"Help me understand what's behind that."`, `"Many donors feel that way. Here's what we've found…"`],
        move: "When they say it answers their concern, or you've agreed what would. Answer once; don't argue twice.",
      };
    case "Clear next step":
      return {
        say: [`"Could I come back on the 14th with a proposal?"`, `"Would it help to include your family next time?"`, `"I'll send a short summary by Friday."`],
        move: "In the last minute, before they stand up: one date and one action, said back to them.",
      };
    default:
      return null;
  }
}

/** Estimated minute (0–10) at which each line starts, from how far through the conversation it is. */
export function lineMinutes(lines: { text: string }[]): number[] {
  const words = lines.map((l) => l.text.trim().split(/\s+/).filter(Boolean).length);
  const total = Math.max(1, words.reduce((a, b) => a + b, 0));
  let seen = 0;
  return words.map((w) => { const m = (seen / total) * MEETING_MINUTES; seen += w; return Math.round(m * 10) / 10; });
}
