// "Using materials": scored only when the professional shared their screen in a video meeting
// (a rendering, a pledge form, a proposal or a gift chart). Did they introduce it, show it at the
// right time, ask what the donor thought, and tie it to what the donor cares about?
import type { Line } from "./simulator";

export const MATERIALS = "Using materials";

/** What the app recorded about screen sharing in one meeting: how often, and the minute of the first share. */
export type ScreenShare = { count: number; firstMin: number };

export const toShare = (v: unknown): ScreenShare | null => {
  const s = v as Partial<ScreenShare> | null;
  return s && typeof s.count === "number" && s.count > 0 ? { count: s.count, firstMin: typeof s.firstMin === "number" ? s.firstMin : 0 } : null;
};

const INTRO = /(let me (show|share|pull up)|i('ll| will) (share|show|pull up)|(share|sharing) (my|the) screen|on (the|my|your) screen|take a look|you can see|as you can see|here(’|')?s (the|a|what)|this (is|shows) (the|a|our)|rendering|drawing|floor plan|site plan|pledge (form|card)|gift agreement|proposal|gift chart|naming (opportunit|level)|brochure|one-pager|slide)/i;
const REACTION = /(what do you think|how does (that|this) (look|sound|feel)|what (questions|stands out|catches your eye|jumps out)|any questions|does (this|that) (make sense|fit|look)|how do you feel|what('s| is) your (reaction|first impression)|does anything)/i;
const TIE = /(you mentioned|you said|it sounds like|you care about|knowing how much you|because you|for someone like you|your (husband|wife|family|father|mother|interest|passion)|in (his|her|their) (name|honor|memory))/i;
const OPEN_Q = /^(what|how|why|tell me|describe|walk me|share|when you|who|in what way|could you tell)/i;

/** The "Using materials" category, or null when nothing was shared. */
export function materialsCategory(lines: Line[], share: ScreenShare | null): { name: string; score: number; note: string } | null {
  if (!share) return null;
  const you = lines.filter((l) => l.role === "you" && l.text.trim());
  const introIdx = you.findIndex((l) => INTRO.test(l.text));
  const intro = introIdx >= 0;
  const before = (introIdx >= 0 ? you.slice(0, introIdx) : you).filter((l) => l.text.split(/(?<=[?.!])\s+/).some((s) => OPEN_Q.test(s.trim()) && /\?/.test(s))).length;
  const after = introIdx >= 0 ? you.slice(introIdx, introIdx + 4) : [];
  const asked = after.some((l) => REACTION.test(l.text));
  const tied = after.some((l) => TIE.test(l.text));
  const timely = share.firstMin >= 3 || before >= 2;
  const score = Math.max(0, Math.min(10, (intro ? 3 : 1) + (timely ? 2 : 0) + (asked ? 3 : 0) + (tied ? 2 : 0)));
  const when = `You shared your screen ${share.count === 1 ? "once" : `${share.count} times`}, first at about minute ${Math.max(1, Math.round(share.firstMin))}.`;
  const notes = [
    intro ? "You told them what they were looking at." : "Say what you're showing before you show it: \"Let me share the rendering of the new wing.\"",
    timely ? "" : "It came early: learn what they care about first, then show what fits.",
    asked ? "You asked for their reaction." : "After showing it, stop and ask: \"What stands out to you?\"",
    tied ? "You tied it to what they told you." : "Connect it to them: \"You mentioned your father's lab; this is where students would work.\"",
  ].filter(Boolean);
  return { name: MATERIALS, score, note: `${when} ${notes.join(" ")}` };
}

/** Extra guidance for the AI coach when something was shared. */
export const materialsRubric = (share: ScreenShare) =>
  ` The professional shared their screen ${share.count === 1 ? "once" : `${share.count} times`} (for example a rendering, a pledge form or a proposal), first at about minute ${Math.max(1, Math.round(share.firstMin))}. Add a category named "${MATERIALS}": did they say what they were showing, show it after learning what the donor cares about, ask for the donor's reaction, tie it to the donor's interests, and keep talking with the donor rather than reading the screen?`;
