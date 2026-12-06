// Finds other prospects named in a contact report, so people connect even when
// nobody linked them by hand: "the Chens said Margaret Hale got them into
// scholarship giving" links the Chen family's record to Margaret Hale's.

export type Named = { id: string; name: string };
export type Found = { targetId: string; snippet: string };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SUFFIX = /\s+(jr\.?|sr\.?|ii|iii|iv|md|phd|esq\.?)$/i;
const HONOR = /^(dr\.?|mr\.?|mrs\.?|ms\.?|prof\.?)\s+/i;

/** "Dr. Margaret A. Hale Jr." -> { first: "Margaret", last: "Hale", full: "Margaret A. Hale" }. Families: "The Chen Family" -> last "Chen". */
export function nameParts(name: string) {
  const clean = name.replace(HONOR, "").replace(SUFFIX, "").replace(/\s+/g, " ").trim();
  const fam = /^(the\s+)?([A-Z][\w'’-]+)\s+family$/i.exec(clean);
  if (fam) return { first: "", last: fam[2], full: clean, family: true };
  const and = clean.split(/\s+(?:and|&)\s+/i);
  const words = and[and.length - 1].split(" ");
  return { first: and[0].split(" ")[0], last: words[words.length - 1], full: clean, family: false };
}

/** The sentence around a match, trimmed for display. */
function sentenceAround(text: string, at: number, len: number) {
  const start = Math.max(text.lastIndexOf(".", at) + 1, text.lastIndexOf("\n", at) + 1, 0);
  let end = text.slice(at + len).search(/[.!?\n]/);
  end = end < 0 ? text.length : at + len + end + 1;
  const s = text.slice(start, end).trim();
  return s.length > 220 ? s.slice(0, 217) + "…" : s;
}

/**
 * Prospects (other than the report's own) named in the text. A full first-and-last
 * name always counts; "the Hale family", "the Hales" or "Mrs. Hale" count when only
 * one prospect has that last name, so a common surname never links the wrong person.
 */
export function findMentions(text: string, sourceId: string, people: Named[]): Found[] {
  if (!text.trim()) return [];
  const others = people.filter((p) => p.id !== sourceId && p.name.trim().length > 2);
  const byLast = new Map<string, Named[]>();
  for (const p of people) {
    const l = nameParts(p.name).last.toLowerCase();
    if (l.length > 2) byLast.set(l, [...(byLast.get(l) ?? []), p]);
  }
  const found = new Map<string, Found>();
  for (const p of others) {
    const { first, last, full, family } = nameParts(p.name);
    const pats: RegExp[] = [];
    if (!family && first && last && first !== last) pats.push(new RegExp(`\\b${esc(first)}\\s+(?:[A-Z]\\.?\\s+)?${esc(last)}\\b`, "i"));
    if (full.split(" ").length > 1) pats.push(new RegExp(`\\b${esc(full)}\\b`, "i"));
    const unique = (byLast.get(last.toLowerCase()) ?? []).length === 1;
    if (unique && last.length > 2) {
      pats.push(new RegExp(`\\bthe\\s+${esc(last)}(?:s|es)?(?:\\s+family)?\\b`, "i"));
      pats.push(new RegExp(`\\b(?:mr|mrs|ms|dr)\\.?\\s+${esc(last)}\\b`, "i"));
    }
    for (const re of pats) {
      const m = re.exec(text);
      if (m) { found.set(p.id, { targetId: p.id, snippet: sentenceAround(text, m.index, m[0].length) }); break; }
    }
  }
  return [...found.values()];
}
