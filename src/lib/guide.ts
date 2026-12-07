import guide from "./guide.json";
import timing from "./guide-timing.json";
import type { GuideChapter } from "@/components/GuidePlayer";

type Raw = { id: string; title: string; shots: { say: string[] }[] };
const starts = new Map((timing as { chapters: { id: string; start: number }[] }).chapters.map((c) => [c.id, c.start]));

export const GUIDE_TOTAL = (timing as { total: number }).total;
export const GUIDE_CHAPTERS: GuideChapter[] = (guide.chapters as Raw[]).map((c) => ({ id: c.id, title: c.title, start: starts.get(c.id) ?? 0, text: c.shots.flatMap((s) => s.say) }));
