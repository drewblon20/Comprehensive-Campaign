import Link from "next/link";
import type { Level, Role } from "@prisma/client";
import { initials, ROLE_LABEL } from "@/lib/format";
import { isStaff, LEVEL_LABEL } from "@/lib/permissions";

export type Person = {
  userId: string;
  name: string;
  title: string;
  team: string;
  role: Role;
  seniority: Level | null;
  yearsExperience: number | null;
  credentials: string;
};

/** Seniority shown on profiles: what the person entered, or their role for board and volunteers. */
export const seniorityText = (p: Pick<Person, "role" | "seniority">) => (isStaff(p.role) ? (p.seniority ? LEVEL_LABEL[p.seniority] : "") : ROLE_LABEL[p.role]);

export function PersonCard({ p, href = `/people/${p.userId}` }: { p: Person; href?: string }) {
  return (
    <Link href={href} className="person">
      <span className="avatar ink" aria-hidden="true">{initials(p.name)}</span>
      <span className="pbody">
        <b>{p.name}{p.credentials ? <span className="creds">, {p.credentials}</span> : null}</b>
        <span className="muted small">{p.title || "Profile not finished"}</span>
        <span className="pmeta small">
          {seniorityText(p) && <span className="tag">{seniorityText(p)}</span>}
          {p.yearsExperience !== null && <span className="tag">{p.yearsExperience} {p.yearsExperience === 1 ? "year" : "years"}</span>}
        </span>
      </span>
    </Link>
  );
}

export const personSelect = {
  userId: true, title: true, team: true, role: true, seniority: true,
  user: { select: { name: true, yearsExperience: true, credentials: true } },
} as const;

export function toPerson(m: { userId: string; title: string; team: string; role: Role; seniority: Level | null; user: { name: string; yearsExperience: number | null; credentials: string } }): Person {
  return { userId: m.userId, name: m.user.name, title: m.title, team: m.team, role: m.role, seniority: m.seniority, yearsExperience: m.user.yearsExperience, credentials: m.user.credentials };
}

const TEAM_ORDER = ["Leadership"];
/** Groups people by team, Leadership first, then alphabetically; unassigned last. */
export function byTeam(people: Person[]): [string, Person[]][] {
  const map = new Map<string, Person[]>();
  for (const p of people) {
    const k = p.team || "No team yet";
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  const rank = (t: string) => (TEAM_ORDER.includes(t) ? 0 : t === "No team yet" ? 2 : 1);
  return [...map.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}
