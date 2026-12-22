import "server-only";
import { db } from "./db";
import { ACADEMY_SORT, ensureAcademy } from "./academy";
import { readiness } from "./readiness";
import { todayUTC } from "./dates";
import { moduleOn } from "./content-server";
import { isLight, trackFor } from "./content";

/** Everyone's readiness in an organization, from lessons, knowledge checks, practice and assignments. */
export async function teamReadiness(orgId: string, content?: readonly string[]) {
  const academyOrg = await ensureAcademy();
  const today = todayUTC();
  const [members, modules, assignments] = await Promise.all([
    db.membership.findMany({ where: { orgId }, include: { user: { select: { id: true, name: true, lastSeenAt: true } } }, orderBy: { createdAt: "asc" } }),
    academyOrg
      ? db.course.findMany({ where: { orgId: academyOrg, sort: { gte: ACADEMY_SORT } }, orderBy: { sort: "asc" }, select: { id: true, title: true, sort: true, lessons: { select: { id: true } } } })
          .then((ms) => (content ? ms.filter((m) => moduleOn(content, m.sort - ACADEMY_SORT)) : ms))
      : Promise.resolve([]),
    db.assignment.findMany({ where: { orgId }, orderBy: { dueDate: "asc" }, include: { course: { select: { title: true, lessons: { select: { id: true } } } }, user: { select: { name: true } } } }),
  ]);
  const ids = members.map((m) => m.userId);
  const academyLessons = new Set(modules.flatMap((m) => m.lessons.map((l) => l.id)));
  // Campus askers and boards are measured against their own track when the organization has it.
  const trackLessons = (audience: string) => {
    const n = trackFor(audience)?.module;
    const mod = n ? modules.find((m) => m.sort - ACADEMY_SORT === n) : undefined;
    return mod ? new Set(mod.lessons.map((l) => l.id)) : academyLessons;
  };
  const [completions, sims] = await Promise.all([
    db.lessonCompletion.findMany({ where: { userId: { in: ids } }, select: { userId: true, lessonId: true, score: true, total: true } }),
    db.simSession.findMany({ where: { orgId, userId: { in: ids }, score: { not: null } }, orderBy: { createdAt: "asc" }, select: { userId: true, score: true, createdAt: true } }),
  ]);
  const doneBy = new Map<string, Set<string>>();
  const quiz = new Map<string, { right: number; asked: number }>();
  for (const c of completions) {
    if (!doneBy.has(c.userId)) doneBy.set(c.userId, new Set());
    doneBy.get(c.userId)!.add(c.lessonId);
    if (academyLessons.has(c.lessonId) && c.total) {
      const q = quiz.get(c.userId) ?? { right: 0, asked: 0 };
      quiz.set(c.userId, { right: q.right + (c.score ?? 0), asked: q.asked + c.total });
    }
  }
  const simBy = new Map<string, number[]>();
  for (const x of sims) simBy.set(x.userId, [...(simBy.get(x.userId) ?? []), x.score!]);
  const progressOf = (userId: string, lessonIds: string[]) => lessonIds.filter((l) => doneBy.get(userId)?.has(l)).length;

  const rows = members.map((m) => {
    const mine = assignments.filter((a) => !a.userId || a.userId === m.userId);
    let assignedDone = 0, assignedTotal = 0, overdue = 0;
    for (const a of mine) {
      const ls = a.course.lessons.map((l) => l.id);
      const d = progressOf(m.userId, ls);
      assignedDone += d;
      assignedTotal += ls.length;
      if (d < ls.length && a.dueDate < today) overdue++;
    }
    const done = doneBy.get(m.userId) ?? new Set();
    const target = isLight(m.audience) ? trackLessons(m.audience) : academyLessons;
    const lessonsDone = [...done].filter((l) => target.has(l)).length;
    const q = quiz.get(m.userId) ?? { right: 0, asked: 0 };
    const act = { lessonsDone, lessonsTotal: target.size, right: q.right, asked: q.asked, simScores: simBy.get(m.userId) ?? [], assignedDone, assignedTotal, overdue };
    const r = readiness(act);
    return { m, r, act, lessonsDone, assignedDone, assignedTotal, overdue, sessions: (simBy.get(m.userId) ?? []).length };
  });
  rows.sort((a, b) => b.r.score - a.r.score);
  return { today, members, modules, assignments, sims, rows, progressOf };
}
