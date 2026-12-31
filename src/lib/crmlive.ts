import "server-only";
// One front door to live CRM connections, whichever CRM an account connected.
import { db } from "@/lib/db";
import { constituentLists, crmConfigured, PROVIDER as BLACKBAUD, runSync } from "@/lib/crmsync";
import { SF_PROVIDER, sfConfigured, sfPortfolios, sfRunSync } from "@/lib/sfsync";

export type Portfolio = { id: string; name: string; count: number | null };
export const CRM_NAME: Record<string, string> = { [BLACKBAUD]: "Raiser's Edge NXT", [SF_PROVIDER]: "Salesforce" };
export const liveConfigured = () => ({ blackbaud: crmConfigured(), salesforce: sfConfigured() });

/** The lists or portfolios an account can keep in step. */
export async function portfolios(orgId: string, provider: string): Promise<Portfolio[]> {
  if (provider === SF_PROVIDER) return sfPortfolios(orgId);
  return (await constituentLists(orgId)).map((l) => ({ id: l.id, name: l.name ?? l.id, count: l.record_count ?? null }));
}

/** One step of the account's sync. */
export async function syncStep(orgId: string, provider: string, budgetMs = 40_000, opts: { full?: boolean } = {}) {
  return provider === SF_PROVIDER ? sfRunSync(orgId, budgetMs, opts) : runSync(orgId, budgetMs);
}

/** The daily job: carries on unfinished syncs and starts the day's for every connected account. */
export async function syncAllDue(budgetMs = 45_000) {
  const stop = Date.now() + budgetMs;
  const on = [...(crmConfigured() ? [BLACKBAUD] : []), ...(sfConfigured() ? [SF_PROVIDER] : [])];
  if (!on.length) return "off";
  const due = await db.crmConnection.findMany({
    where: { provider: { in: on }, status: "connected", listId: { not: "" }, OR: [{ syncState: { not: "" } }, { lastSyncAt: null }, { lastSyncAt: { lt: new Date(Date.now() - 20 * 3_600_000) } }] },
    select: { orgId: true, provider: true }, orderBy: { lastSyncAt: { sort: "asc", nulls: "first" } },
  });
  let ran = 0;
  for (const c of due) {
    const left = stop - Date.now();
    if (left < 8_000) break;
    await syncStep(c.orgId, c.provider, Math.min(left - 3_000, 30_000)).catch(() => null);
    ran++;
  }
  return `${ran} of ${due.length}`;
}
