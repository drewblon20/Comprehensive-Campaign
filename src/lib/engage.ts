// Matches donors to things going on at the organization (events, trips, class
// visits, volunteer roles, boards, and giving opportunities) from what we know
// about each: interests, location, alumni status, career, history, stage and
// capacity. Explainable on purpose.
import type { Stage } from "@prisma/client";

export type Opp = { id: string; title: string; kind: string; date: Date | null; location: string; tags: string; description: string; amount?: number | null; priorityId?: string | null };
export type Person = {
  id: string; name: string; location: string; interests: string; notes: string; alumni: boolean; volunteer: boolean; boardOrCommittee: boolean; career?: string; employer?: string;
  /** Optional, for stage-aware and gift-size-aware suggestions on a donor's page. */
  stage?: Stage; priorityId?: string | null; priorityName?: string | null; capacity?: number | null; largestGift?: number; ask?: number;
};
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
  if (o.kind === "GIFT") {
    // A giving opportunity has to suit their stage and their means, or it isn't a fit at all.
    if (p.stage === "IDENTIFIED") return { oppId: o.id, personId: p.id, score: 0, why: [] };
    if (o.priorityId && p.priorityId === o.priorityId) { score += 40; why.unshift(`Supports ${p.priorityName ?? "the priority they care about"}`); }
    const amt = o.amount ?? 0;
    const reach = p.capacity ?? Math.max((p.largestGift ?? 0) * 3, (p.ask ?? 0) * 1.2);
    if (amt && reach) {
      if (amt > reach * 1.5) return { oppId: o.id, personId: p.id, score: 0, why: [] };
      if (amt >= reach * 0.1) { score += 30; why.push(p.capacity ? "Fits their estimated capacity" : "A sensible step up from past giving"); }
      else score -= 10;
    }
  } else if (p.stage && STAGE_KINDS[p.stage].includes(o.kind)) {
    score += 20;
    why.push(`Right for where they are (${STAGE_WORD[p.stage]})`);
  }
  if (p.stage === "CLOSED" && /steward|donor|recogni|impact|thank/.test(`${o.tags} ${o.title}`.toLowerCase())) { score += 20; why.push("Stewardship for a recent donor"); }
  return { oppId: o.id, personId: p.id, score: Math.max(0, Math.min(100, score)), why };
}

/** What kind of involvement suits each stage of the relationship. */
export const STAGE_KINDS: Record<Stage, string[]> = {
  IDENTIFIED: ["TOUR", "EVENT"],
  CULTIVATING: ["CLASS", "VOLUNTEER", "TRIP", "EVENT"],
  ASK_READY: ["TOUR", "CLASS"],
  ASKED: ["TOUR", "EVENT"],
  CLOSED: ["EVENT", "BOARD", "VOLUNTEER"],
};
const STAGE_WORD: Record<Stage, string> = { IDENTIFIED: "first contact", CULTIVATING: "getting to know them", ASK_READY: "ready to be asked", ASKED: "deciding", CLOSED: "recent donor" };

/** Why this stage calls for these kinds of involvement, shown as a hint. */
export const STAGE_INVOLVEMENT: Record<Stage, string> = {
  IDENTIFIED: "Early on, low-pressure ways to see the place work best: a tour or an event.",
  CULTIVATING: "Now deepen the connection: meet students and faculty, volunteer, travel with you.",
  ASK_READY: "Before the ask, let them see the exact project their gift would fund.",
  ASKED: "While they decide, keep them close to the project without pressure.",
  CLOSED: "After a gift, show the impact, thank them in public if they like it, and invite leadership roles.",
};

/** The best people for an opportunity (or the best opportunities for a person), strongest first. */
export function bestFits(opps: Opp[], people: Person[], min = 25, limit = 8): Match[] {
  const all: Match[] = [];
  for (const o of opps) for (const p of people) { const m = fit(o, p); if (m.score >= min) all.push(m); }
  return all.sort((a, b) => b.score - a.score).slice(0, limit);
}

export const KINDS: [string, string][] = [["EVENT", "Event"], ["TRIP", "Trip or travel"], ["CLASS", "Class visit or lecture"], ["TOUR", "Tour"], ["VOLUNTEER", "Volunteer role"], ["BOARD", "Board or committee"], ["GIFT", "Giving opportunity (naming, fund, scholarship)"], ["OTHER", "Other"]];
export const KIND_CODES = KINDS.map(([k]) => k) as [string, ...string[]];

type Starter = { title: string; kind: string; tags: string; description: string; amount?: number; priority?: "annual" | "capital" | "endow" };

/** A ready-made list so suggestions work on day one. Every school edits or removes these. */
export const STARTER_OPPORTUNITIES: Starter[] = [
  { title: "Campus tour with a student guide", kind: "TOUR", tags: "campus, students, families, alumni", description: "A personal tour led by a current student, ending with coffee with you." },
  { title: "Behind-the-scenes lab or facility tour", kind: "TOUR", tags: "research, science, engineering, health, medicine, technology", description: "See research or a new facility up close with the faculty who use it." },
  { title: "Scholarship luncheon: meet the students you support", kind: "EVENT", tags: "scholarships, students, education, first-generation, donors, stewardship", description: "Donors sit with student recipients and hear their stories." },
  { title: "Homecoming and reunion reception", kind: "EVENT", tags: "alumni, reunion, athletics, community", description: "A hosted reception for alumni and friends during homecoming weekend." },
  { title: "Regional alumni and friends gathering", kind: "EVENT", tags: "alumni, networking, business, community", description: "An evening with the president or a dean in a city where donors live." },
  { title: "Donor recognition celebration", kind: "EVENT", tags: "donors, recognition, stewardship, impact, thank", description: "An annual thank-you event for donors and their families." },
  { title: "Sit in on a class or a dean's lecture", kind: "CLASS", tags: "faculty, lifelong learning, research, teaching, history, arts", description: "Join a class session or public lecture, then meet the professor." },
  { title: "Mentor a student", kind: "VOLUNTEER", tags: "mentoring, careers, business, students, first-generation", description: "Meet a student a few times a semester to share career advice." },
  { title: "Speak on a career panel", kind: "VOLUNTEER", tags: "careers, business, entrepreneurs, law, medicine, technology", description: "Share your path with students exploring careers in your field." },
  { title: "Campaign volunteer committee", kind: "BOARD", tags: "leadership, volunteering, campaign, philanthropy", description: "Help open doors and thank donors as part of the campaign team." },
  { title: "Advisory board or council seat", kind: "BOARD", tags: "leadership, business, strategy, governance", description: "Advise a school or program a few times a year." },
  { title: "Educational trip with faculty", kind: "TRIP", tags: "travel, history, arts, culture, alumni", description: "Travel with a faculty expert and a small group of alumni and friends." },
  { title: "Personal impact report visit", kind: "OTHER", tags: "stewardship, impact, donors, thank", description: "Share in person what their last gift made possible." },
  { title: "Leadership giving society", kind: "GIFT", tags: "annual fund, loyalty, leadership", description: "Join the leadership circle with an annual gift.", amount: 1000, priority: "annual" },
  { title: "Fund a current-use scholarship", kind: "GIFT", tags: "scholarships, students, first-generation, education", description: "Cover a student's scholarship this year.", amount: 5000, priority: "annual" },
  { title: "Name a study room or lab", kind: "GIFT", tags: "capital, building, students, campus, naming", description: "Put a family name on a space students use every day.", amount: 50000, priority: "capital" },
  { title: "Create an endowed scholarship", kind: "GIFT", tags: "endowment, scholarships, legacy, students, family", description: "A permanent scholarship in their name or a loved one's.", amount: 100000, priority: "endow" },
];

/** Matches a starter's priority to one of the campaign's own priorities by name. */
export function starterPriority(kind: Starter["priority"], priorities: { id: string; name: string }[]): string | null {
  if (!kind) return null;
  const re = { annual: /annual|fund for|unrestricted/i, capital: /capital|build|facilit|center|hall|project/i, endow: /endow|scholar|legacy/i }[kind];
  return priorities.find((p) => re.test(p.name))?.id ?? null;
}
