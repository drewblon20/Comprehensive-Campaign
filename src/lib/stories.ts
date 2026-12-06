/** Impact stories on the public page: short, human, with an optional photo. */
export type Story = { title: string; body: string; name: string; role: string; photo: string };
export const MAX_STORIES = 3;

export function parseStories(v: unknown): Story[] {
  if (!Array.isArray(v)) return [];
  const str = (x: unknown, n: number) => (typeof x === "string" ? x.trim().slice(0, n) : "");
  return v
    .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    .map((x) => ({ title: str(x.title, 120), body: str(x.body, 700), name: str(x.name, 80), role: str(x.role, 120), photo: str(x.photo, 500) }))
    .filter((x) => x.title || x.body)
    .slice(0, MAX_STORIES);
}

/** Reads story fields story_0_title, story_0_body … from a form. */
export function storiesFromForm(fd: FormData): Story[] {
  const out: unknown[] = [];
  for (let i = 0; i < MAX_STORIES; i++) {
    const g = (k: string) => String(fd.get(`story_${i}_${k}`) ?? "");
    out.push({ title: g("title"), body: g("body"), name: g("name"), role: g("role"), photo: g("photo") });
  }
  return parseStories(out);
}
