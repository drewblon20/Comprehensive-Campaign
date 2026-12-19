import "server-only";
import { MODULES } from "./academy";
import { SCENARIO_CATEGORIES } from "./guides";
import { contentCatalog, enabledContent, moduleKey, scenarioKey, trackFor } from "./content";

export const CATALOG = contentCatalog(MODULES, SCENARIO_CATEGORIES);
export const orgContent = (org: { isPlatform: boolean; contentOn: string[]; contentOff: string[] }) => enabledContent(org, CATALOG);
export const moduleOn = (content: readonly string[], n: number) => content.includes(moduleKey(n));
export const scenariosOn = (content: readonly string[], category: string) => content.includes(scenarioKey(category));

/**
 * Academy modules this person should see, in the order they should take them:
 * their own audience track first (when the organization has it), then the rest.
 */
export function visibleModules<T extends { sort: number }>(list: T[], s: { org: { content: string[] }; audience: string }, academySort: number): T[] {
  const own = trackFor(s.audience)?.module;
  return list
    .filter((m) => moduleOn(s.org.content, m.sort - academySort))
    .sort((a, b) => Number(b.sort - academySort === own) - Number(a.sort - academySort === own) || a.sort - b.sort);
}
