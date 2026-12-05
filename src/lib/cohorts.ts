import "server-only";
import { db } from "./db";
import type { SessionInfo } from "./auth";

/** Groups (cohorts) the signed-in organization belongs to. */
export async function myCohortIds(s: SessionInfo): Promise<string[]> {
  return (await db.cohortOrg.findMany({ where: { orgId: s.org.id }, select: { cohortId: true } })).map((c) => c.cohortId);
}

/** Thread filter: public groups plus the private groups this organization is in (CC admins see all). */
export async function visibleThreads(s: SessionInfo) {
  if (s.user.superAdmin) return {};
  return { OR: [{ cohortId: null }, { cohortId: { in: await myCohortIds(s) } }] };
}

export async function canSeeCohort(s: SessionInfo, cohortId: string | null) {
  if (!cohortId || s.user.superAdmin) return true;
  return !!(await db.cohortOrg.findUnique({ where: { cohortId_orgId: { cohortId, orgId: s.org.id } } }));
}
