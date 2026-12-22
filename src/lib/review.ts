import type { SessionInfo } from "./auth";
import { canManageTeam } from "./permissions";

/** Who may score a colleague's shared practice meeting: managers, directors and executives here, and CC staff. */
/** Expert checks (people scoring shared practice meetings) are shelved for now: no tab, no panel, no sharing. Set true to bring them back; data is kept. */
export const EXPERT_CHECKS_ON = false;

export const canReviewSims = (s: Pick<SessionInfo, "user" | "role" | "level">) =>
  EXPERT_CHECKS_ON && (s.user.superAdmin || canManageTeam(s.role) || s.level === "EXECUTIVE" || s.level === "DIRECTOR");

/** How closely the AI coach agrees with people: average gap in points, and the share within 10 points. */
export function agreement(rows: { ai: number | null; human: number }[]) {
  const r = rows.filter((x): x is { ai: number; human: number } => x.ai !== null);
  if (!r.length) return null;
  const gaps = r.map((x) => Math.abs(x.ai - x.human));
  const bias = r.reduce((n, x) => n + (x.ai - x.human), 0) / r.length;
  return { n: r.length, gap: Math.round(gaps.reduce((a, b) => a + b, 0) / r.length), within10: Math.round((gaps.filter((g) => g <= 10).length / r.length) * 100), bias: Math.round(bias) };
}
