import "server-only";
import { db } from "./db";
import type { SessionInfo } from "./auth";
import { canSeeLeadership } from "./permissions";

/** Events this person may see: their organization's, plus CC's open events (leadership briefings for executives only). */
export function visibleEvents(s: SessionInfo) {
  if (s.user.superAdmin) return {};
  return {
    OR: [
      { orgId: s.org.id },
      { org: { isPlatform: true }, access: "PUBLIC" as const, ...(canSeeLeadership(s) ? {} : { forLeadership: false }) },
    ],
  };
}

export async function findVisibleEvent(s: SessionInfo, id: string) {
  return db.liveEvent.findFirst({ where: { id, ...visibleEvents(s) }, include: { org: { select: { name: true, isPlatform: true } } } });
}
