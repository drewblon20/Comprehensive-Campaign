import "server-only";
import { db } from "./db";
import type { SessionInfo } from "./auth";
import { canSeeLeadership } from "./permissions";

/** Events this person may see: CC's events (leadership briefings for executives only), plus any their own organization hosted earlier. */
export function visibleEvents(s: SessionInfo) {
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
