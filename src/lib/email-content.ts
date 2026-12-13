// What goes inside the reminder emails: one card per donor follow-up, donor
// event, or live session. Pure functions so they can be tested; the senders
// live in reminders.ts.
import type { EventFormat } from "@prisma/client";
import type { EmailCard } from "./email";
import { dueLabel, type FollowUpLike, type Todo } from "./followup";
import { STAGE_LABEL, moneyFull } from "./format";
import { FORMAT_LABEL } from "./events";

const DAY = 86_400_000;

const shortDate = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dayName = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });

/** "Thu, Dec 17, 2:00 PM ET" */
export const whenET = (d: Date) =>
  d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
};

export type DonorFacts = {
  lastReport?: { date: Date; summary: string } | null;
  interests?: string;
  upcoming?: { title: string; date: Date | null }[];
};

/**
 * Everything needed to act on one follow-up without opening the app: what to
 * do, why now, where they stand, when you last spoke and what was said.
 */
export function donorCard(t: Todo<FollowUpLike>, f: DonorFacts, today: Date, base: string): EmailCard {
  const p = t.p;
  const rows: [string, string][] = [
    ["What to do", t.what],
    ["Why now", t.why],
    ["Where they stand", `${STAGE_LABEL[p.stage]}${p.ask ? `, ${moneyFull(p.ask)} ask` : ""}`],
  ];
  if (p.lastContact) {
    const days = Math.max(0, Math.round((today.getTime() - p.lastContact.getTime()) / DAY));
    rows.push(["Last contact", `${shortDate(p.lastContact)} (${days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`})`]);
  } else rows.push(["Last contact", "None logged yet"]);
  if (f.lastReport?.summary.trim()) rows.push([`Last note (${shortDate(f.lastReport.date)})`, clip(f.lastReport.summary, 240)]);
  if (f.interests?.trim()) rows.push(["Cares about", clip(f.interests, 120)]);
  const soon = (f.upcoming ?? []).filter((u) => !u.date || u.date >= today).slice(0, 2);
  if (soon.length) rows.push(["Invited to", soon.map((u) => (u.date ? `${u.title} (${shortDate(u.date)})` : u.title)).join("; ")]);
  return {
    title: `${p.name} · ${dueLabel(t, p.followUpOn)}`,
    rows,
    link: { label: "Prepare and log it", url: `${base}/pipeline/${p.id}` },
  };
}

export type DonorEvent = { id: string; title: string; date: Date; location: string; guests: { id: string; name: string }[] };

/** Before a donor event: who you invited, and how to make the most of it. */
export function donorEventSoonCard(e: DonorEvent, base: string): EmailCard {
  const names = e.guests.map((g) => g.name);
  return {
    title: `${e.title} · ${dayName(e.date)}`,
    rows: [
      ...(e.location ? [["Where", e.location] as [string, string]] : []),
      [names.length === 1 ? "Your invited donor" : "Your invited donors", names.join(", ")],
      ["Before it", "Confirm who is coming, plan one question to ask each of them, and think about who they should meet there."],
    ],
    link: { label: names.length === 1 ? "Open their record" : "Open your donors", url: names.length === 1 ? `${base}/pipeline/${e.guests[0].id}` : `${base}/pipeline` },
  };
}

/** The day after: did they come? Logging it keeps the record and the next step honest. */
export function donorEventAfterCard(e: DonorEvent, base: string): EmailCard {
  return {
    title: `${e.title} was ${dayName(e.date)}`,
    rows: [
      ["Still marked invited", e.guests.map((g) => g.name).join(", ")],
      ["Next", "Mark who came, then send a short personal thank-you within two days. Mention one thing from the event."],
    ],
    link: { label: e.guests.length === 1 ? "Mark it" : "Open your donors", url: e.guests.length === 1 ? `${base}/pipeline/${e.guests[0].id}` : `${base}/pipeline` },
  };
}

export type LiveSession = { id: string; title: string; startsAt: Date; durationMinutes: number; presenters: string; format: EventFormat; videoUrl: string };

/** One live session: when, how long, who is presenting. */
export function liveSessionCard(e: LiveSession, base: string): EmailCard {
  const who = e.presenters.split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    title: e.title,
    rows: [
      ["When", whenET(e.startsAt)],
      ["Length", `${e.durationMinutes} minutes · ${FORMAT_LABEL[e.format]}`],
      ...(who.length ? [[who.length === 1 ? "Presenter" : "Presenters", who.join("; ")] as [string, string]] : []),
    ],
    link: { label: "Add to my calendar", url: `${base}/api/event-ics/${e.id}` },
  };
}
