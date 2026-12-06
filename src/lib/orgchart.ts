// Builds the team's reporting tree. People without a manager on file are placed
// under the most senior person on their team (or the top of the organization),
// so the chart always connects everyone; those lines are marked as inferred.

export type ChartPerson = {
  id: string; // membership id
  userId: string;
  name: string;
  title: string;
  team: string;
  tier: number;
  staff: boolean;
  reportsToId: string | null;
};

export type ChartNode<P extends ChartPerson = ChartPerson> = { p: P; inferred: boolean; children: ChartNode<P>[] };

const rank = (a: ChartPerson, b: ChartPerson) => b.tier - a.tier || a.name.localeCompare(b.name);

/** Would making `managerId` the manager of `id` create a loop? */
export function makesCycle(people: Pick<ChartPerson, "id" | "reportsToId">[], id: string, managerId: string): boolean {
  const by = new Map(people.map((p) => [p.id, p.reportsToId]));
  let cur: string | null | undefined = managerId;
  for (let i = 0; cur && i <= people.length; i++) {
    if (cur === id) return true;
    cur = by.get(cur);
  }
  return false;
}

export function buildChart<P extends ChartPerson>(all: P[]): { roots: ChartNode<P>[]; others: P[] } {
  const staff = all.filter((p) => p.staff).sort(rank);
  const others = all.filter((p) => !p.staff).sort(rank);
  if (!staff.length) return { roots: [], others };
  const ids = new Set(staff.map((p) => p.id));
  const top = staff[0];
  const parent = new Map<string, { id: string | null; inferred: boolean }>();
  for (const p of staff) {
    if (p.reportsToId && ids.has(p.reportsToId) && p.reportsToId !== p.id && !makesCycle(staff, p.id, p.reportsToId)) {
      parent.set(p.id, { id: p.reportsToId, inferred: false });
    }
  }
  for (const p of staff) {
    if (parent.has(p.id) || p.id === top.id) continue;
    // Most senior person on the same team above them, else the top of the organization.
    const lead = staff.find((q) => q.id !== p.id && q.team && q.team === p.team && q.tier > p.tier);
    const pick = lead && !makesCycle([...staff.map((x) => ({ id: x.id, reportsToId: parent.get(x.id)?.id ?? null }))], p.id, lead.id) ? lead : top;
    parent.set(p.id, { id: pick.id === p.id ? null : pick.id, inferred: true });
  }
  const nodes = new Map(staff.map((p) => [p.id, { p, inferred: parent.get(p.id)?.inferred ?? false, children: [] } as ChartNode<P>]));
  const roots: ChartNode<P>[] = [];
  for (const p of staff) {
    const par = parent.get(p.id)?.id;
    const n = nodes.get(p.id)!;
    if (par && nodes.has(par)) nodes.get(par)!.children.push(n);
    else roots.push(n);
  }
  const sort = (n: ChartNode<P>) => { n.children.sort((a, b) => rank(a.p, b.p)); n.children.forEach(sort); };
  roots.forEach(sort);
  return { roots, others };
}
