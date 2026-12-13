import "server-only";
import { db } from "./db";
import { todayUTC } from "./dates";
import { appUrl, emailEnabled, layout, sendEmail, type EmailCard } from "./email";
import { todoFor } from "./followup";
import { donorCard, donorEventAfterCard, donorEventSoonCard, liveSessionCard, type DonorEvent, type LiveSession } from "./email-content";

const MAX_PER_RUN = 500;
const DAY = 86_400_000;
/** Donor events get a heads-up this many days ahead, and a "did they come?" the day after. */
const EVENT_LEAD_DAYS = 2;

/**
 * The morning donor email. Sent once a day (guarded by a Setting row), only to
 * people who kept donor reminders on and have something to act on today:
 *  - follow-ups due today, each with the facts needed to act (what, why,
 *    stage, last contact and note, interests, upcoming invitations);
 *  - donor events in two days where they invited someone;
 *  - donor events yesterday with guests still marked "invited".
 * Overdue items are mentioned as a count only, so it never nags daily.
 */
export async function sendFollowUpReminders(now = new Date()): Promise<string> {
  if (!emailEnabled()) return "email off";
  const today = todayUTC(now);
  const key = `followups:${today.toISOString().slice(0, 10)}`;
  try { await db.setting.create({ data: { key, value: "started" } }); } catch { return "already sent"; }
  const base = appUrl();

  // Donor events: soon (in EVENT_LEAD_DAYS) and yesterday, by the person who invited them (or the donor's owner).
  const soonDay = new Date(today.getTime() + EVENT_LEAD_DAYS * DAY);
  const yesterday = new Date(today.getTime() - DAY);
  const invites = await db.invitation.findMany({
    where: { status: "INVITED", opportunity: { date: { in: [soonDay, yesterday] }, kind: { not: "GIFT" } } },
    take: 5000,
    select: { userId: true, prospect: { select: { id: true, name: true, ownerId: true } }, opportunity: { select: { id: true, title: true, date: true, location: true } } },
  });
  const events = new Map<string, { soon: Map<string, DonorEvent>; after: Map<string, DonorEvent> }>();
  for (const i of invites) {
    const to = i.userId ?? i.prospect.ownerId;
    const o = i.opportunity;
    if (!to || !o?.date) continue;
    const mine = events.get(to) ?? { soon: new Map(), after: new Map() };
    events.set(to, mine);
    const bucket = o.date.getTime() === soonDay.getTime() ? mine.soon : mine.after;
    const e: DonorEvent = bucket.get(o.id) ?? { id: o.id, title: o.title, date: o.date, location: o.location, guests: [] };
    if (!e.guests.some((g) => g.id === i.prospect.id)) e.guests.push({ id: i.prospect.id, name: i.prospect.name });
    bucket.set(o.id, e);
  }

  const owners = await db.prospect.groupBy({ by: ["ownerId"], where: { followUpOn: today, ownerId: { not: null } } });
  const ids = [...new Set([...owners.map((o) => o.ownerId!), ...events.keys()])].slice(0, MAX_PER_RUN);
  const users = await db.user.findMany({
    where: { id: { in: ids }, notifyFollowUp: true },
    select: {
      id: true, email: true, name: true,
      prospects: {
        where: { followUpOn: { lte: today } },
        orderBy: { followUpOn: "asc" },
        select: {
          id: true, name: true, stage: true, ask: true, lastContact: true, followUpOn: true, followUpNote: true, interests: true,
          reports: { where: { kind: { not: "NOTE" } }, orderBy: { date: "desc" }, take: 1, select: { date: true, summary: true } },
          invitations: { where: { status: "INVITED" }, take: 3, select: { title: true, opportunity: { select: { date: true } } } },
        },
      },
    },
  });

  let sent = 0;
  for (const u of users) {
    const todos = u.prospects.map((p) => ({ p, t: todoFor({ ...p, ask: Number(p.ask) }, today) }));
    const due = todos.filter((x) => x.t.when === "today");
    const overdue = todos.filter((x) => x.t.when === "overdue").length;
    const ev = events.get(u.id);
    const soon = [...(ev?.soon.values() ?? [])];
    const after = [...(ev?.after.values() ?? [])];
    if (!due.length && !soon.length && !after.length) continue;

    const cards: EmailCard[] = [
      ...due.slice(0, 8).map(({ p, t }) => donorCard(t, { lastReport: p.reports[0], interests: p.interests, upcoming: p.invitations.map((i) => ({ title: i.title, date: i.opportunity?.date ?? null })) }, today, base)),
      ...soon.map((e) => donorEventSoonCard(e, base)),
      ...after.map((e) => donorEventAfterCard(e, base)),
    ];
    const parts = [
      due.length ? (due.length === 1 ? "one follow-up is due today" : `${due.length} follow-ups are due today`) : "",
      soon.length ? (soon.length === 1 ? "a donor event is coming up" : `${soon.length} donor events are coming up`) : "",
      after.length ? "an event needs its attendance logged" : "",
    ].filter(Boolean);
    const intro = `Good morning, ${u.name.split(" ")[0]}. ${parts.join(", ").replace(/, ([^,]*)$/, " and $1").replace(/^./, (c) => c.toUpperCase())}.`;
    const subject = due.length === 1 && !soon.length && !after.length ? `Follow up today: ${due[0].p.name}`
      : due.length ? `${due.length} donor follow-up${due.length === 1 ? "" : "s"} today${soon.length || after.length ? ", plus events" : ""}`
      : soon.length ? `Coming up: ${soon[0].title}` : `Did they come? ${after[0].title}`;
    const ok = await sendEmail(u.email, subject, layout({
      heading: "Today's donor to-dos",
      paragraphs: [intro],
      cards,
      after: [
        ...(due.length > 8 ? [`…and ${due.length - 8} more follow-ups due today.`] : []),
        ...(overdue ? [`You also have ${overdue} overdue ${overdue === 1 ? "follow-up" : "follow-ups"}. Snooze or reschedule any that no longer fit.`] : []),
        "After each one, log what happened and set the next date. That becomes your next reminder.",
      ],
      button: { label: "Open your follow-ups", url: `${base}/pipeline` },
      footer: "You get this because donor reminders are on in your profile. Turn them off any time under Profile › Email.",
    }));
    if (ok) sent++;
  }
  await db.setting.update({ where: { key }, data: { value: `sent ${sent}` } });
  return `sent ${sent}`;
}

const SESSION_SELECT = { id: true, title: true, startsAt: true, durationMinutes: true, presenters: true, format: true, videoUrl: true } as const;

function sessionEmail(e: LiveSession, heading: string, intro: string) {
  const base = appUrl();
  return layout({
    heading,
    paragraphs: [intro],
    cards: [liveSessionCard(e, base)],
    after: ["Bring one question from your own work. The best sessions are the ones where people ask about a real donor or a real problem."],
    button: { label: "Open the session", url: `${base}/live/e/${e.id}` },
    footer: "You get this because you registered and event emails are on in your profile. Turn them off any time under Profile › Email.",
  });
}

/** Right after someone registers for a live session. Never throws. */
export async function sendRegistrationConfirmation(userId: string, eventId: string): Promise<boolean> {
  if (!emailEnabled()) return false;
  try {
    const [u, e] = await Promise.all([
      db.user.findUnique({ where: { id: userId }, select: { email: true, name: true, notifyEvents: true } }),
      db.liveEvent.findUnique({ where: { id: eventId }, select: SESSION_SELECT }),
    ]);
    if (!u?.notifyEvents || !e || e.startsAt < new Date()) return false;
    return await sendEmail(u.email, `You're registered: ${e.title}`, sessionEmail(e, "You're registered", `Thanks, ${u.name.split(" ")[0]}. You have a seat.${etDay(e.startsAt) > etDay(new Date(Date.now() + 86_400_000)) ? " We'll remind you the day before." : " See you there."}`));
  } catch (err) {
    console.error("Registration email failed", err);
    return false;
  }
}

/** The calendar day in Eastern time, e.g. "2026-12-14": sessions are scheduled and shown in ET. */
const etDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/**
 * The day-before reminder for live sessions: every session on tomorrow's
 * Eastern calendar day. The daily job runs once each morning, so each session
 * gets exactly one reminder.
 */
export async function sendLiveEventReminders(now = new Date()): Promise<string> {
  if (!emailEnabled()) return "email off";
  const key = `eventreminders:${todayUTC(now).toISOString().slice(0, 10)}`;
  try { await db.setting.create({ data: { key, value: "started" } }); } catch { return "already sent"; }
  const events = await db.liveEvent.findMany({
    where: { status: "SCHEDULED", startsAt: { gte: now, lt: new Date(now.getTime() + 60 * 3_600_000) } },
    select: { ...SESSION_SELECT, registrations: { take: MAX_PER_RUN, where: { user: { notifyEvents: true } }, select: { user: { select: { email: true, name: true } } } } },
  });
  const tomorrow = etDay(new Date(now.getTime() + 86_400_000));
  let sent = 0;
  for (const e of events.filter((x) => etDay(x.startsAt) === tomorrow)) {
    for (const r of e.registrations) {
      if (await sendEmail(r.user.email, `Tomorrow: ${e.title}`, sessionEmail(e, "See you tomorrow", `Hi ${r.user.name.split(" ")[0]}, a reminder that you're registered for this live session.`))) sent++;
    }
  }
  await db.setting.update({ where: { key }, data: { value: `sent ${sent}` } });
  return `sent ${sent}`;
}
