// What a team's practice meetings say about its skills: averages per rubric area,
// each person's weakest area, and the Academy module that teaches it.
// Managers see scores and skill areas only; conversations stay private to the person.

export type SimRow = {
  userId: string;
  score: number | null;
  feedback: unknown;
  createdAt: Date;
  video: boolean;
};

/** The Academy module (by number) that best teaches each rubric area. */
export const SKILL_MODULE: Record<string, number> = {
  "Rapport and opening": 4,
  "Discovery questions": 4,
  "Listening and reflecting": 26,
  "Connecting to impact": 27,
  "Purpose achieved": 5,
  "Handling objections": 6,
  "Clear next step": 6,
};

const cats = (fb: unknown): { name: string; score: number }[] => {
  const c = (fb as { categories?: unknown } | null)?.categories;
  return Array.isArray(c) ? c.filter((x): x is { name: string; score: number } => typeof x?.name === "string" && typeof x?.score === "number") : [];
};

/** Average score (0–10) per rubric area across meetings, weakest first. */
export function skillAverages(sims: SimRow[]): { name: string; avg: number; n: number }[] {
  const sum = new Map<string, { t: number; n: number }>();
  for (const s of sims) for (const c of cats(s.feedback)) {
    const x = sum.get(c.name) ?? { t: 0, n: 0 };
    x.t += c.score; x.n += 1; sum.set(c.name, x);
  }
  return [...sum].map(([name, { t, n }]) => ({ name, avg: Math.round((t / n) * 10) / 10, n })).sort((a, b) => a.avg - b.avg || a.name.localeCompare(b.name));
}

export type PersonPractice = { meetings30: number; video30: number; avg: number | null; weakest: string | null; rated: boolean; last: Date | null };

/** One person's practice over the window given (meetings counted over the last 30 days). */
export function personPractice(sims: SimRow[], now: Date): PersonPractice {
  const d30 = now.getTime() - 30 * 86_400_000;
  const recent = sims.filter((s) => s.createdAt.getTime() >= d30);
  const scored = sims.filter((s) => s.score !== null);
  const skills = skillAverages(sims);
  return {
    meetings30: recent.length,
    video30: recent.filter((s) => s.video).length,
    avg: scored.length ? Math.round(scored.reduce((n, s) => n + s.score!, 0) / scored.length) : null,
    weakest: skills.length && skills[0].avg < 6 ? skills[0].name : null,
    rated: skills.length > 0,
    last: sims.length ? sims.reduce((a, s) => (s.createdAt > a ? s.createdAt : a), sims[0].createdAt) : null,
  };
}
