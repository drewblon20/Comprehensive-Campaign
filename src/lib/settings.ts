import "server-only";
import { cache } from "react";
import { db } from "./db";
import { FEATURE_KEYS, type Feature } from "./features";

/**
 * Features a CC admin has paused for everyone. Their data is kept and nothing
 * is refreshed or pruned while paused, so turning one back on restores it as it was.
 */
export const pausedFeatures = cache(async (): Promise<Feature[]> => {
  const row = await db.setting.findUnique({ where: { key: "paused" } }).catch(() => null);
  return (row?.value ?? "").split(",").filter((f): f is Feature => (FEATURE_KEYS as string[]).includes(f));
});

export async function setPausedFeatures(list: Feature[]) {
  const value = [...new Set(list)].join(",");
  await db.setting.upsert({ where: { key: "paused" }, create: { key: "paused", value }, update: { value } });
}
