// "What to say differently": turns practice meetings into Keep / Stop / Try cards,
// a one-sentence ask, skill scores across meetings, and a two-minute drill on the
// weakest skill.

export type Fb = { score?: number; categories?: { name: string; score: number; note?: string }[]; strengths?: string[]; improve?: string[]; betterLine?: string };
export type Line = { role: string; text: string };

export const SKILLS = ["Rapport and opening", "Discovery questions", "Listening and reflecting", "Connecting to impact", "Purpose achieved", "Handling objections", "Clear next step"] as const;

const HEDGE = /\b(um+|uh+|maybe|just wondering|any amount|whatever you('re| are) comfortable|if (it'?s|you('re| are)) (not )?(too much|able)|sort of|kind of|i know (this|it'?s) a lot|no pressure|i hate to ask|sorry to ask)\b/i;
const uniq = (xs: string[]) => [...new Map(xs.filter(Boolean).map((x) => [x.toLowerCase().trim(), x.trim()])).values()];
const clip = (t: string, n = 140) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);

/** Keep / Stop / Try from the newest practice meetings (newest first). */
export function coachCards(sessions: { feedback: Fb | null; transcript: Line[] }[]) {
  const fbs = sessions.map((s) => s.feedback).filter((f): f is Fb => !!f);
  const keep = uniq(fbs.flatMap((f) => f.strengths ?? [])).slice(0, 2);
  const hedges = sessions.flatMap((s) => s.transcript.filter((l) => l.role === "you" && HEDGE.test(l.text)).map((l) => `“${clip(l.text)}”`));
  const stop = uniq(hedges).slice(0, 2);
  const tries = uniq([...fbs.map((f) => f.betterLine ?? ""), ...fbs.flatMap((f) => f.improve ?? [])]).slice(0, 2);
  if (stop.length < 2) stop.push(...uniq(fbs.flatMap((f) => f.improve ?? [])).filter((x) => !tries.includes(x)).slice(0, 2 - stop.length));
  return { keep, stop, tries, count: fbs.length };
}

/** The ask in one sentence, ready to say out loud. */
export function oneSentenceAsk(o: { name: string; ask: number; priority?: string | null }) {
  const first = /^the\s/i.test(o.name) ? o.name.replace(/^the\s+/i, "").replace(/\s+family$/i, "") + " family" : o.name.split(" ")[0];
  const amt = o.ask >= 1e6 ? `$${+(o.ask / 1e6).toFixed(2)} million` : `$${Math.round(o.ask).toLocaleString("en-US")}`;
  const over = o.ask >= 100_000 ? " over five years" : "";
  const to = o.priority ? ` to ${o.priority.charAt(0).toLowerCase() + o.priority.slice(1)}` : "";
  return `“${first}, would you consider a gift of ${amt}${over}${to}?” Then stop, and wait for the answer.`;
}

/** Average score per skill (0 to 100) across practice meetings, weakest first. */
export function skillScores(fbs: (Fb | null)[]) {
  const sum = new Map<string, { t: number; n: number }>();
  for (const f of fbs) for (const c of f?.categories ?? []) {
    if (!(SKILLS as readonly string[]).includes(c.name)) continue;
    const x = sum.get(c.name) ?? { t: 0, n: 0 };
    sum.set(c.name, { t: x.t + Math.max(0, Math.min(10, c.score)), n: x.n + 1 });
  }
  return SKILLS.filter((k) => sum.has(k)).map((k) => ({ skill: k, score: Math.round((sum.get(k)!.t / sum.get(k)!.n) * 10), n: sum.get(k)!.n })).sort((a, b) => a.score - b.score);
}

export type Drill = { skill: string; donor: string; task: string; model: string; check: RegExp; lesson: string };
export const DRILLS: Record<string, Drill> = {
  "Rapport and opening": { skill: "Rapport and opening", donor: "Thanks for coming by. I only have about twenty minutes today.", task: "Open the meeting in one or two sentences.", model: "Thank you for making the time, and for twelve years of support. I'd love to hear what's on your mind before I share anything.", check: /(thank|grateful|appreciate)/i, lesson: "first visit" },
  "Discovery questions": { skill: "Discovery questions", donor: "I've given to a lot of places over the years.", task: "Ask one open question that gets them talking about what matters to them.", model: "Of everything you've supported, what has felt most worthwhile to you, and why?", check: /^\s*(what|how|why|tell me|which|when)/i, lesson: "discovery" },
  "Listening and reflecting": { skill: "Listening and reflecting", donor: "When I was a student I almost dropped out. A professor lent me money for rent.", task: "Reflect back what you heard before you say anything else.", model: "So someone stepping in at the right moment changed everything for you. It sounds like you'd want students to have that same moment.", check: /(it sounds like|you mentioned|so you|what i'?m hearing|that must)/i, lesson: "listening" },
  "Connecting to impact": { skill: "Connecting to impact", donor: "What would a gift like that actually do?", task: "Describe the impact in a sentence a donor can picture.", model: "Every year, four students who would otherwise work two jobs could finish their degree on time, and you could meet them each spring.", check: /(student|patient|famil|child|people|every year|could)/i, lesson: "case for support" },
  "Purpose achieved": { skill: "Purpose achieved", donor: "So, what did you want to talk to me about today?", task: "Make the ask in one sentence with a specific amount, then stop.", model: "Would you consider a gift of $250,000 over five years to endow a scholarship in your name?", check: /(would you consider|will you consider|would you be willing)[^.?]*\$?\d/i, lesson: "the ask" },
  "Handling objections": { skill: "Handling objections", donor: "That's more than we planned. We have grandchildren in college.", task: "Respond without dropping the ask.", model: "That makes complete sense. Would spreading it over five years, or making part of it through your estate, feel more comfortable?", check: /(makes sense|understand)[^]*?(would|over|pledge|estate|years)/i, lesson: "objections" },
  "Clear next step": { skill: "Clear next step", donor: "Let me think about it and talk to my husband.", task: "Agree on a specific next step before you leave.", model: "Of course. Could I call you both on Thursday to answer any questions? I'll send a one-page summary tomorrow.", check: /(monday|tuesday|wednesday|thursday|friday|next week|tomorrow|\d)[^]*?|(call|meet|send)[^]*?(monday|tuesday|wednesday|thursday|friday|week|tomorrow|\d)/i, lesson: "next steps" },
};

/** A quick check of a drill answer when no AI is available: did it do the one thing the drill asks? */
export function checkDrill(d: Drill, answer: string) {
  const a = answer.trim();
  const words = a.split(/\s+/).filter(Boolean).length;
  const hit = d.check.test(a);
  const hedged = HEDGE.test(a);
  let score = (hit ? 70 : 35) + (words >= 8 && words <= 45 ? 20 : 0) + (hedged ? -20 : 10);
  score = Math.max(0, Math.min(100, score));
  const notes = [hit ? "You did what the moment needed." : `Not quite yet: ${d.task.toLowerCase()}`, hedged ? "Drop the hedging words (um, maybe, any amount)." : "", words > 45 ? "Shorter is stronger: one or two sentences." : ""].filter(Boolean);
  return { score, notes };
}
