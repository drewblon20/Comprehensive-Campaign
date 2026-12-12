// Follow-up reminders: what each officer should do next with each donor, when,
// and why it matters. Pure functions, shared by the Donors page, the prospect
// page, "Your week" and the reminder email.
import type { Stage } from "@prisma/client";
import { nextMove } from "./moves";

const DAY = 86_400_000;
const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

export type FollowUpLike = {
  id: string;
  name: string;
  stage: Stage;
  ask: number;
  lastContact: Date | null;
  followUpOn: Date | null;
  followUpNote: string;
};

/** A sensible default gap before the next touch at each stage, in days. */
export const FOLLOW_UP_DAYS: Record<Stage, number> = {
  IDENTIFIED: 14,
  CULTIVATING: 30,
  ASK_READY: 7,
  ASKED: 14,
  CLOSED: 90,
};

export function suggestFollowUp(stage: Stage, from: Date): Date {
  return new Date(from.getTime() + FOLLOW_UP_DAYS[stage] * DAY);
}

/** Plain-language meaning of each stage, shown under the stage counts. */
export const STAGE_MEANING: Record<Stage, string> = {
  IDENTIFIED: "Could give, but you haven't met yet",
  CULTIVATING: "Getting to know them and what they care about",
  ASK_READY: "Ready to be asked: you know the project and amount",
  ASKED: "Asked and deciding",
  CLOSED: "Gave: thank them and show the impact",
};

/** Why the next step matters, in one or two sentences an officer can act on. */
export function whyNow(p: Pick<FollowUpLike, "stage" | "lastContact">, today: Date): string {
  const d = p.lastContact ? Math.floor((today.getTime() - p.lastContact.getTime()) / DAY) : null;
  if (p.stage !== "CLOSED" && p.stage !== "ASK_READY" && (d === null ? p.stage !== "IDENTIFIED" : d > 60))
    return "Relationships cool after about two months of silence. A short personal touch keeps you in their mind before another cause asks.";
  switch (p.stage) {
    case "IDENTIFIED":
      return d === null
        ? "You haven't met yet. A discovery visit tells you what they care about and whether a major gift is realistic, so you don't spend months on the wrong people."
        : "You've made contact. Now learn their interests and rough capacity so you know whether to keep cultivating.";
    case "CULTIVATING":
      return "Each touch should teach you something new about what they want their giving to do. That is what makes the eventual ask feel natural, not sudden.";
    case "ASK_READY":
      return "You've done the groundwork. Momentum fades if you wait, so rehearse the ask and get the meeting on the calendar.";
    case "ASKED":
      return d !== null && d > 21
        ? "Most decisions stall without a follow-up. Checking in shows you take their gift seriously and lets you answer what's holding them back."
        : "They're deciding. Stay close and answer questions without pushing for an answer yet.";
    case "CLOSED":
      return "Thanking them well and showing what the gift did is what leads to the next, larger gift.";
  }
}

export type When = "overdue" | "today" | "week" | "later" | "none";

export type Todo<T extends FollowUpLike = FollowUpLike> = {
  p: T;
  when: When;
  /** Days until due; negative when overdue. Null when no follow-up is set. */
  days: number | null;
  what: string;
  why: string;
  urgent: boolean;
  /** A meeting-type step, where rehearsing first helps. */
  meeting: boolean;
};

const MEETING = /\b(visit|meet|meeting|lunch|coffee|dinner|tour|ask|proposal|present|call)\b/i;

export function todoFor<T extends FollowUpLike>(p: T, today: Date): Todo<T> {
  const move = nextMove(p, today);
  const days = p.followUpOn ? Math.round((p.followUpOn.getTime() - today.getTime()) / DAY) : null;
  const when: When = days === null ? "none" : days < 0 ? "overdue" : days === 0 ? "today" : days <= 7 ? "week" : "later";
  const what = p.followUpNote.trim() || move.text;
  return {
    p,
    when,
    days,
    what,
    why: whyNow(p, today),
    urgent: when === "overdue" || when === "today" || (when === "none" && move.urgent),
    meeting: p.stage === "ASK_READY" || p.stage === "IDENTIFIED" || MEETING.test(what),
  };
}

export function dueLabel(t: Pick<Todo, "when" | "days">, on: Date | null): string {
  if (t.days === null) return "No follow-up date";
  if (t.when === "overdue") return `${-t.days} ${t.days === -1 ? "day" : "days"} overdue`;
  if (t.when === "today") return "Due today";
  if (t.days === 1) return "Due tomorrow";
  const soon = t.days !== null && t.days <= 6;
  const date = on ? on.toLocaleDateString("en-US", soon ? { weekday: "long", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" }) : "";
  return `Due ${date}`;
}

export type Plan<T extends FollowUpLike = FollowUpLike> = {
  overdue: Todo<T>[];
  today: Todo<T>[];
  week: Todo<T>[];
  /** Open donors with no follow-up date whose next move is urgent. */
  attention: Todo<T>[];
  /** Open donors with no follow-up date at all. */
  unplanned: number;
  later: number;
};

/** Sorts a portfolio into what to do now, this week, and what needs a plan. */
export function planFollowUps<T extends FollowUpLike>(ps: T[], today: Date): Plan<T> {
  const open = ps.filter((p) => p.stage !== "CLOSED" || p.followUpOn);
  const todos = open.map((p) => todoFor(p, today));
  const byDue = (a: Todo<T>, b: Todo<T>) => (a.days ?? 0) - (b.days ?? 0) || b.p.ask - a.p.ask;
  return {
    overdue: todos.filter((t) => t.when === "overdue").sort(byDue),
    today: todos.filter((t) => t.when === "today").sort(byDue),
    week: todos.filter((t) => t.when === "week").sort(byDue),
    attention: todos.filter((t) => t.when === "none" && t.urgent).sort((a, b) => b.p.ask - a.p.ask),
    unplanned: todos.filter((t) => t.when === "none" && t.p.stage !== "CLOSED").length,
    later: todos.filter((t) => t.when === "later").length,
  };
}

/** One line for an email or a list: "Jane Doe: Send the proposal (2 days overdue, $50,000 ask)". */
export function todoLine(t: Todo): string {
  return `${t.p.name}: ${t.what} (${dueLabel(t, t.p.followUpOn).replace(/^Due /, "due ").toLowerCase()}${t.p.ask ? `, ${usd(t.p.ask)} ask` : ""})`;
}

/** A calendar file (.ics) for one follow-up, so it lands in Outlook or Google Calendar. */
export function followUpIcs(p: Pick<FollowUpLike, "id" | "name" | "followUpOn" | "followUpNote">, url: string, now = new Date()): string {
  if (!p.followUpOn) return "";
  const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const next = new Date(p.followUpOn.getTime() + DAY);
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//The Comprehensive Campaign//Follow-ups//EN",
    "BEGIN:VEVENT",
    `UID:followup-${p.id}-${ymd(p.followUpOn)}@comprehensive-campaign`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(p.followUpOn)}`,
    `DTEND;VALUE=DATE:${ymd(next)}`,
    `SUMMARY:${esc(`Follow up: ${p.name}`)}`,
    `DESCRIPTION:${esc(`${p.followUpNote || "Follow up"}\n\nOpen in The Comprehensive Campaign: ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:PT9H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(`Follow up with ${p.name}`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
