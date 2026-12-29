// Connects the donor work to learning and practice: for each prospect, the next
// move, the Academy module that prepares for it, and a practice donor built
// from the prospect's own record. Also builds the "Your week" list on Overview.
import type { Stage } from "@prisma/client";
import type { Persona, Purpose } from "./simulator";

/** What the next conversation with a prospect at each stage is for. */
export const STAGE_PURPOSE: Record<Stage, Purpose> = {
  IDENTIFIED: "discovery",
  CULTIVATING: "cultivation",
  ASK_READY: "ask",
  ASKED: "ask",
  CLOSED: "stewardship",
};

/** The Academy module (by number) that prepares you for that conversation. */
export const STAGE_MODULE: Record<Stage, number> = {
  IDENTIFIED: 4, // Discovery and cultivation
  CULTIVATING: 4,
  ASK_READY: 5, // Making the ask
  ASKED: 6, // Objections, negotiation and closing
  CLOSED: 7, // Stewardship and donor relations
};

export type ProspectLike = {
  id: string;
  name: string;
  stage: Stage;
  ask: number;
  lastContact: Date | null;
  notes: string;
  location?: string;
  age?: number | null;
  capacity?: number | null;
  lifetimeGiving?: number;
  largestGift?: number;
  firstGiftYear?: number | null;
  giftYears?: number;
  eventsAttended?: number;
  alumni?: boolean;
  volunteer?: boolean;
  boardOrCommittee?: boolean;
  priority?: string | null;
  followUpOn?: Date | null;
  followUpNote?: string;
};

const DAY = 86_400_000;
const days = (from: Date | null, today: Date) => (from ? Math.floor((today.getTime() - from.getTime()) / DAY) : null);
const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

/** The next step for a prospect, in a few words, and whether it's urgent. */
export function nextMove(p: Pick<ProspectLike, "stage" | "ask" | "lastContact">, today: Date): { text: string; urgent: boolean } {
  const d = days(p.lastContact, today);
  const quiet = d === null || d > 60;
  switch (p.stage) {
    case "IDENTIFIED":
      return { text: d === null ? "Book a discovery visit" : quiet ? `No contact in ${d} days: reach out` : "Qualify: learn their interests and capacity", urgent: quiet };
    case "CULTIVATING":
      return { text: quiet ? `No contact in ${d ?? "–"} days: plan a touchpoint` : "Deepen the relationship; test the ask", urgent: quiet };
    case "ASK_READY":
      return { text: p.ask ? `Make the ${usd(p.ask)} ask` : "Set the ask amount and schedule the ask", urgent: true };
    case "ASKED":
      return { text: d !== null && d > 21 ? `Follow up on the ask (${d} days)` : "Follow up and answer questions", urgent: d !== null && d > 21 };
    case "CLOSED":
      return { text: quiet ? "Thank and report impact" : "Keep stewarding", urgent: false };
  }
}

/** A practice donor built from a real prospect record, for rehearsing the next visit. */
export function personaFromProspect(p: ProspectLike, chosen?: Purpose): Persona & { prospectId: string } {
  const ties = [p.alumni && "alumnus or alumna", p.volunteer && "volunteer", p.boardOrCommittee && "serves on a board or committee", p.eventsAttended ? `attended ${p.eventsAttended} events` : ""].filter(Boolean).join(", ");
  const history = p.lifetimeGiving
    ? `${usd(p.lifetimeGiving)} given in total${p.giftYears ? ` over ${p.giftYears} years` : ""}${p.firstGiftYear ? `, first gift in ${p.firstGiftYear}` : ""}`
    : "No gifts recorded yet";
  const purpose = chosen ?? STAGE_PURPOSE[p.stage];
  return {
    prospectId: p.id,
    name: p.name,
    age: p.age ?? null,
    location: p.location ?? "",
    occupation: "",
    connection: ties || "Connected to the organization",
    givingHistory: history,
    largestGift: p.largestGift ?? 0,
    capacity: p.capacity ? `Estimated capacity around ${usd(p.capacity)}` : "",
    interactions: p.notes.slice(0, 600),
    interests: p.priority ? `Interested in ${p.priority}` : "",
    family: "",
    objections: p.stage === "ASKED" ? "Has been asked and is weighing the gift; may raise timing or amount" : "",
    purpose,
    askAmount: purpose === "ask" || purpose === "upgrade" ? p.ask : 0,
    designation: p.priority ?? "",
    personality: "reserved",
    difficulty: "realistic",
  };
}

export type Move = { key: string; kind: "learn" | "donor" | "practice" | "live" | "community" | "team"; title: string; detail: string; href: string; cta: string; urgent?: boolean; secondary?: { href: string; cta: string } };

/** "Your week": the handful of things most worth doing next, most important first. */
export function weekMoves(x: {
  today: Date;
  overdue: { title: string; href: string }[];
  assigned: { title: string; href: string; due: Date }[];
  nextLesson: { title: string; module: string; href: string } | null;
  prospects: (ProspectLike & { rehearsed?: boolean })[];
  lastPractice: Date | null;
  simulator: boolean;
  nextLive: { title: string; when: string; href: string; registered: boolean } | null;
  question: { title: string; href: string; answers: number } | null;
  teamOverdue?: number;
  /** A new prospect with no capacity research yet (staff only). */
  toResearch?: { id: string; name: string } | null;
}): Move[] {
  const out: Move[] = [];
  for (const o of x.overdue.slice(0, 2)) out.push({ key: "o" + o.href, kind: "learn", title: `Overdue: ${o.title}`, detail: "Assigned by your manager. Finishing it lifts your readiness.", href: o.href, cta: "Continue", urgent: true });
  // Follow-ups that are due or overdue come first, then anything that has gone quiet.
  const ranked = x.prospects
    .filter((p) => p.stage !== "CLOSED" || p.followUpOn)
    .map((p) => {
      const due = p.followUpOn ? Math.round((p.followUpOn.getTime() - x.today.getTime()) / DAY) : null;
      return { p, m: nextMove(p, x.today), due: due !== null && due <= 0 ? due : null };
    })
    .sort((a, b) => Number(b.due !== null) - Number(a.due !== null) || (a.due ?? 0) - (b.due ?? 0) || Number(b.m.urgent) - Number(a.m.urgent) || b.p.ask - a.p.ask);
  for (const { p, m, due } of ranked.slice(0, 2)) {
    const when = due === null ? "" : due === 0 ? "Follow-up due today · " : `Follow-up ${-due} ${due === -1 ? "day" : "days"} overdue · `;
    out.push({
      key: "p" + p.id,
      kind: "donor",
      title: `${p.name}: ${due !== null && p.followUpNote ? p.followUpNote : m.text}`,
      detail: `${when}${p.ask ? usd(p.ask) + " ask · " : ""}${x.simulator ? (p.rehearsed ? "You've rehearsed this visit." : "Rehearse it with a practice donor built from their record first.") : "Prepare with the matching Academy module."}`,
      href: `/pipeline/${p.id}`,
      cta: "Open",
      urgent: m.urgent || due !== null,
      secondary: x.simulator ? { href: `/pipeline/${p.id}/rehearse`, cta: "Rehearse" } : undefined,
    });
  }
  if (x.toResearch) out.push({ key: "r" + x.toResearch.id, kind: "donor", title: `Research ${x.toResearch.name} before a first visit`, detail: "Estimate capacity from public sources and get the right next step.", href: `/pipeline/${x.toResearch.id}/research`, cta: "Research" });
  for (const a of x.assigned.slice(0, 1)) out.push({ key: "a" + a.href, kind: "learn", title: a.title, detail: `Assigned, due ${a.due.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}.`, href: a.href, cta: "Start" });
  if (x.simulator && (!x.lastPractice || x.today.getTime() - x.lastPractice.getTime() > 7 * DAY))
    out.push({ key: "sim", kind: "practice", title: "Run a practice meeting", detail: x.lastPractice ? "It's been more than a week. Ten minutes keeps your asks sharp." : "Meet a realistic donor, make the ask and get a scored debrief.", href: "/simulator", cta: "Practice" });
  if (x.nextLesson && !x.assigned.length && !x.overdue.length) out.push({ key: "l", kind: "learn", title: x.nextLesson.title, detail: `Your next CC Academy lesson · ${x.nextLesson.module}`, href: x.nextLesson.href, cta: "Start" });
  if (x.teamOverdue) out.push({ key: "team", kind: "team", title: `${x.teamOverdue} overdue ${x.teamOverdue === 1 ? "assignment" : "assignments"} on your team`, detail: "See who needs a nudge.", href: "/team/readiness", cta: "Review" });
  if (x.nextLive) out.push({ key: "live", kind: "live", title: x.nextLive.title, detail: `${x.nextLive.when}${x.nextLive.registered ? " · you're registered" : ""}`, href: x.nextLive.href, cta: x.nextLive.registered ? "Details" : "Register" });
  if (x.question) out.push({ key: "q", kind: "community", title: x.question.title, detail: `This week's discussion question · ${x.question.answers ? `${x.question.answers} answers so far` : "be the first to answer"}`, href: x.question.href, cta: "Answer" });
  return out.slice(0, 7);
}
