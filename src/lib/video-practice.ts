// After each academy video: a short knowledge check, a practice round for the skill it teaches,
// and one thing to do with a real donor this week. Content lives in src/data/video-practice.json.
import data from "@/data/video-practice.json";
import type { Stage } from "@prisma/client";

export type VideoQuestion = { q: string; choices: string[]; answer: number; why: string };
export type VideoPractice = { questions: VideoQuestion[]; skill: string | null; purpose: string | null; action: string };

/** The simulator's rubric areas, in the order the coach scores them. */
export const SKILLS = ["Rapport and opening", "Discovery questions", "Listening and reflecting", "Connecting to impact", "Purpose achieved", "Handling objections", "Clear next step"];

const ALL = data as Record<string, VideoPractice>;

export function videoPractice(no: number | null | undefined): VideoPractice | null {
  if (!no) return null;
  const v = ALL[String(no)];
  return v && Array.isArray(v.questions) && v.questions.length ? v : null;
}

/** Videos that teach a skill, by academy number. */
export function videosForSkill(skill: string): number[] {
  return Object.entries(ALL).filter(([, v]) => v.skill === skill).map(([n]) => Number(n)).sort((a, b) => a - b);
}

/** The pipeline stages where a kind of meeting usually happens, so "do it this week" can name a real donor. */
export const PURPOSE_STAGES: Record<string, Stage[]> = {
  discovery: ["IDENTIFIED"],
  cultivation: ["CULTIVATING", "IDENTIFIED"],
  ask: ["ASK_READY", "CULTIVATING"],
  proposal: ["ASK_READY", "CULTIVATING"],
  upgrade: ["CLOSED", "CULTIVATING"],
  stewardship: ["CLOSED"],
  planned: ["CULTIVATING", "ASK_READY"],
  reengage: ["IDENTIFIED", "CULTIVATING"],
};

/** The question without its answer, for the page. */
export const publicQuestions = (v: VideoPractice) => v.questions.map(({ q, choices }) => ({ q, choices }));

/** For lessons: the practice meeting and skill each Academy module builds (modules not about a donor conversation are left out). */
export const MODULE_PRACTICE: Record<number, { purpose: string; skill: string }> = {
  3: { purpose: "discovery", skill: "Discovery questions" },
  4: { purpose: "discovery", skill: "Discovery questions" },
  5: { purpose: "ask", skill: "Purpose achieved" },
  6: { purpose: "ask", skill: "Handling objections" },
  7: { purpose: "stewardship", skill: "Connecting to impact" },
  8: { purpose: "planned", skill: "Discovery questions" },
  11: { purpose: "planned", skill: "Connecting to impact" },
  12: { purpose: "planned", skill: "Connecting to impact" },
  13: { purpose: "ask", skill: "Clear next step" },
  14: { purpose: "ask", skill: "Connecting to impact" },
  15: { purpose: "cultivation", skill: "Connecting to impact" },
  17: { purpose: "proposal", skill: "Discovery questions" },
  18: { purpose: "upgrade", skill: "Clear next step" },
  19: { purpose: "stewardship", skill: "Connecting to impact" },
  21: { purpose: "reengage", skill: "Handling objections" },
  26: { purpose: "cultivation", skill: "Listening and reflecting" },
  27: { purpose: "stewardship", skill: "Connecting to impact" },
  29: { purpose: "planned", skill: "Discovery questions" },
  32: { purpose: "cultivation", skill: "Connecting to impact" },
  33: { purpose: "ask", skill: "Handling objections" },
  34: { purpose: "ask", skill: "Handling objections" },
};
