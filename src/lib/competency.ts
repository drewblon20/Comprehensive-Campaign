// Fundraising competency for leadership: turns scored practice meetings into
// four competencies on a 1–5 scale, per officer and for the team, with an
// insight that says whether a gap is team-wide (train everyone) or individual (coach one to one).

export type CompSim = { userId: string; score: number | null; feedback: unknown; purpose: string; createdAt: Date };

export const COMPETENCIES = [
  { key: "discovery", label: "Discovery", plain: "understanding donor motivations", module: 4, from: "Discovery questions and Listening and reflecting, in every meeting" },
  { key: "asking", label: "Solicitation", plain: "making confident, specific asks", module: 5, from: "Purpose achieved in ask, upgrade and planned gift meetings, with Connecting to impact" },
  { key: "objections", label: "Objection handling", plain: "navigating difficult conversations", module: 6, from: "Handling objections, in every meeting" },
  { key: "stewardship", label: "Stewardship", plain: "keeping and growing relationships", module: 7, from: "Rapport and opening and Clear next step, with the overall score of stewardship, cultivation and re-engagement meetings" },
] as const;
export type CompKey = (typeof COMPETENCIES)[number]["key"];

const ASK = new Set(["ask", "upgrade", "planned"]);
const KEEP = new Set(["stewardship", "cultivation", "reengage"]);
/** Meetings an officer needs before a competency is shown for them. */
export const MIN_MEETINGS = 2;

const catsOf = (fb: unknown): Map<string, number> => {
  const c = (fb as { categories?: unknown } | null)?.categories;
  const m = new Map<string, number>();
  if (Array.isArray(c)) for (const x of c) if (typeof x?.name === "string" && typeof x?.score === "number") m.set(x.name, x.score);
  return m;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
/** 0–10 rubric score to the 1–5 scale. */
const to5 = (x: number) => 1 + (Math.max(0, Math.min(10, x)) / 10) * 4;
const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);

export type Profile = Record<CompKey, number | null> & { meetings: number; avg: number | null; improvement: number | null };

/** One officer's (or the whole team's) competency profile from their scored meetings. */
export function profile(sims: CompSim[]): Profile {
  const rated = sims.filter((s) => s.score !== null && catsOf(s.feedback).size);
  const pick = (names: string[], filter: (s: CompSim) => boolean = () => true) =>
    rated.filter(filter).flatMap((s) => { const c = catsOf(s.feedback); return names.filter((n) => c.has(n)).map((n) => c.get(n)!); });
  const enough = rated.length >= MIN_MEETINGS;
  const disc = mean(pick(["Discovery questions", "Listening and reflecting"]));
  const askP = mean(pick(["Purpose achieved"], (s) => ASK.has(s.purpose)));
  const impact = mean(pick(["Connecting to impact"]));
  const obj = mean(pick(["Handling objections"]));
  const keepParts = mean(pick(["Rapport and opening", "Clear next step"]));
  const keepScores = rated.filter((s) => KEEP.has(s.purpose)).map((s) => s.score! / 10);
  const keepMeet = mean(keepScores);
  const scored = [...sims].filter((s) => s.score !== null).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  // Improvement: their earliest meetings against their latest (up to three each, never overlapping).
  const half = Math.min(3, Math.floor(scored.length / 2));
  const first = half ? mean(scored.slice(0, half).map((s) => s.score!)) : null;
  const last = half ? mean(scored.slice(-half).map((s) => s.score!)) : null;
  return {
    discovery: enough && disc !== null ? r1(to5(disc)) : null,
    asking: enough && askP !== null ? r1(to5(impact === null ? askP : askP * 0.7 + impact * 0.3)) : null,
    objections: enough && obj !== null ? r1(to5(obj)) : null,
    stewardship: enough && keepParts !== null ? r1(to5(keepMeet === null ? keepParts : (keepParts + keepMeet) / 2)) : null,
    meetings: scored.length,
    avg: scored.length ? Math.round(mean(scored.map((s) => s.score!))!) : null,
    improvement: scored.length >= 4 && first !== null && last !== null ? Math.round(last - first) : null,
  };
}

export type Officer = { userId: string; name: string; p: Profile };

export type Insight = { strongest: CompKey | null; weakest: CompKey | null; lines: string[]; coach: { userId: string; name: string; key: CompKey; gap: number }[]; teamWide: CompKey[] };

/** Plain-language read of the team: strengths, team-wide gaps and who needs one-to-one coaching. */
export function insight(team: Profile, officers: Officer[]): Insight {
  const keys = COMPETENCIES.map((c) => c.key).filter((k) => team[k] !== null);
  const lines: string[] = [];
  const coach: Insight["coach"] = [];
  const teamWide: CompKey[] = [];
  if (!keys.length) return { strongest: null, weakest: null, lines: ["Not enough scored practice meetings yet. Once officers have two or more each, their competencies appear here."], coach, teamWide };
  const sorted = [...keys].sort((a, b) => team[b]! - team[a]!);
  const strongest = sorted[0];
  const weakest = sorted[sorted.length - 1];
  const label = (k: CompKey) => COMPETENCIES.find((c) => c.key === k)!;
  for (const k of keys) {
    const rated = officers.filter((o) => o.p[k] !== null);
    if (!rated.length) continue;
    const below = rated.filter((o) => o.p[k]! < 3.5);
    if (below.length / rated.length >= 0.5 && team[k]! < 3.6) teamWide.push(k);
    else for (const o of rated) if (team[k]! - o.p[k]! >= 0.8) coach.push({ userId: o.userId, name: o.name, key: k, gap: r1(team[k]! - o.p[k]!)! });
  }
  if (sorted.length > 1) lines.push(`Your team is strongest at ${label(strongest).label.toLowerCase()} (${team[strongest]!.toFixed(1)} of 5) and has the most room to grow in ${label(weakest).label.toLowerCase()} (${team[weakest]!.toFixed(1)}).`);
  // Lead with the two widest gaps; name the rest in one line so the insight stays short.
  teamWide.sort((a, b) => team[a]! - team[b]!);
  for (const k of teamWide.slice(0, 2)) {
    const rated = officers.filter((o) => o.p[k] !== null);
    const n = rated.filter((o) => o.p[k]! < 3.5).length;
    const who = n === rated.length ? (n === 2 ? "both officers score" : `all ${n} officers score`) : `${n} of ${rated.length} officers score`;
    lines.push(`${label(k).label} is a team-wide gap: ${who} below 3.5. Train everyone, starting with Academy module ${label(k).module}.`);
  }
  if (teamWide.length > 2) lines.push(`Also below 3.5 across the team: ${teamWide.slice(2).map((k) => label(k).label.toLowerCase()).join(" and ")}. Take these after the first two.`);
  const indiv = [...new Set(coach.map((c) => c.key))];
  for (const k of indiv) {
    const who = coach.filter((c) => c.key === k).map((c) => c.name);
    lines.push(`${label(k).label} is an individual gap, not a team one: coach ${who.length === 1 ? who[0] : `${who.slice(0, -1).join(", ")} and ${who[who.length - 1]}`} one to one.`);
  }
  if (!teamWide.length && !coach.length) lines.push("No competency stands out as a gap. Raise the bar with tougher donors and more ask meetings.");
  return { strongest, weakest, lines, coach, teamWide };
}

/** Meeting types (gift stages) practised across the team, most practised first. */
export function coverage(sims: CompSim[], stages: readonly (readonly [string, string])[]): { key: string; label: string; n: number }[] {
  return stages.map(([key, label]) => ({ key, label, n: sims.filter((s) => s.purpose === key).length })).sort((a, b) => b.n - a.n);
}
