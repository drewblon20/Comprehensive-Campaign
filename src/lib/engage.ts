// Matches donors to things going on at the organization (events, trips, class
// visits, volunteer roles, boards) from what we know about each: interests,
// location, alumni status, career and history. Explainable on purpose.

export type Opp = { id: string; title: string; kind: string; date: Date | null; location: string; tags: string; description: string };
export type Person = { id: string; name: string; location: string; interests: string; notes: string; alumni: boolean; volunteer: boolean; boardOrCommittee: boolean; career?: string; employer?: string };
export type Match = { oppId: string; personId: string; score: number; why: string[] };

const STOP = new Set("the a an and or of for to in on at with by from our your their is are be this that who what how about into over more new class year group event program students student".split(" "));
export const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s,]/g, " ").split(/[\s,]+/).filter((w) => w.length > 2 && !STOP.has(w));
const stem = (w: string) => w.replace(/(ing|ers|er|es|s)$/, "");
const city = (loc: string) => loc.split(",")[0].trim().toLowerCase();

/** How well one person fits one opportunity, with the reasons. 0 means no fit. */
export function fit(o: Opp, p: Person): Match {
  const why: string[] = [];
  let score = 0;
  const oppWords = new Set([...words(o.tags), ...words(o.title), ...words(o.description)].map(stem));
  const theirs = [...new Set([...words(p.interests), ...words(p.career ?? ""), ...words(p.employer ?? "")])];
  const shared = theirs.filter((w) => oppWords.has(stem(w)));
  if (shared.length) { score += Math.min(3, shared.length) * 25; why.push(`Interested in ${shared.slice(0, 3).join(", ")}`); }
  const noteHits = [...new Set(words(p.notes))].filter((w) => w.length > 4 && oppWords.has(stem(w))).slice(0, 2);
  if (noteHits.length && !shared.length) { score += 15; why.push(`Notes mention ${noteHits.join(", ")}`); }
  const oc = city(o.location);
  if (oc && p.location && city(p.location) === oc) { score += 30; why.push(`Lives in ${p.location.split(",")[0]}`); }
  else if (oc && p.location && p.location.toLowerCase().split(",").pop()!.trim() === o.location.toLowerCase().split(",").pop()!.trim()) { score += 10; why.push("Lives in the same state"); }
  if (/alum/.test(o.tags.toLowerCase()) && p.alumni) { score += 15; why.push("Alum"); }
  if (o.kind === "VOLUNTEER" && p.volunteer) { score += 15; why.push("Already volunteers"); }
  if (o.kind === "BOARD" && p.boardOrCommittee) { score += 10; why.push("Serves on a board or committee"); }
  return { oppId: o.id, personId: p.id, score: Math.min(100, score), why };
}

/** The best people for an opportunity (or the best opportunities for a person), strongest first. */
export function bestFits(opps: Opp[], people: Person[], min = 25, limit = 8): Match[] {
  const all: Match[] = [];
  for (const o of opps) for (const p of people) { const m = fit(o, p); if (m.score >= min) all.push(m); }
  return all.sort((a, b) => b.score - a.score).slice(0, limit);
}

export const KINDS: [string, string][] = [["EVENT", "Event"], ["TRIP", "Trip or travel"], ["CLASS", "Class visit or lecture"], ["TOUR", "Tour"], ["VOLUNTEER", "Volunteer role"], ["BOARD", "Board or committee"], ["OTHER", "Other"]];
