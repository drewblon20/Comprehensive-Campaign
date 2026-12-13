import "server-only";
import { db } from "./db";
import { todayUTC } from "./dates";
import { appUrl, emailEnabled, layout, sendEmail, type EmailCard } from "./email";
import { todoFor } from "./followup";
import { donorCard, donorEventAfterCard, donorEventSoonCard, liveSessionCard, type DonorEvent, type LiveSession } from "./email-content";

const MAX_PER_RUN = 500;
const DAY = 86_400_000;
/**
 * The Monday donor email: the week ahead in one place. Sent once a week
 * (guarded by a Setting row), only to people who kept donor reminders on and
 * have something to act on:
 *  - overdue follow-ups and those due this week, each with the facts needed to
 *    act (what, why, stage, last contact and note, interests, invitations);
 *  - donor events this week where they invited someone;
 *  - last week's donor events with guests still marked "invited".
 */
export async function sendFollowUpReminders(now = new Date()): Promise<string> {
  if (!emailEnabled()) return "email off";
  if (now.getUTCDay() !== 1) return "not Monday";
  const today = todayUTC(now);
  const key = `followups:${today.toISOString().slice(0, 10)}`;
  try { await db.setting.create({ data: { key, value: "started" } }); } catch { return "already sent"; }
  const base = appUrl();
  const weekEnd = new Date(today.getTime() + 6 * DAY);
  const lastWeek = new Date(today.getTime() - 7 * DAY);

  // Donor events this week and last week, for the person who invited the guest (or the donor's owner).
  const invites = await db.invitation.findMany({
    where: { status: "INVITED", opportunity: { date: { gte: lastWeek, lte: weekEnd }, kind: { not: "GIFT" } } },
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
    const bucket = o.date >= today ? mine.soon : mine.after;
    const e: DonorEvent = bucket.get(o.id) ?? { id: o.id, title: o.title, date: o.date, location: o.location, guests: [] };
    if (!e.guests.some((g) => g.id === i.prospect.id)) e.guests.push({ id: i.prospect.id, name: i.prospect.name });
    bucket.set(o.id, e);
  }

  const owners = await db.prospect.groupBy({ by: ["ownerId"], where: { followUpOn: { lte: weekEnd }, ownerId: { not: null }, stage: { not: "CLOSED" } } });
  const ids = [...new Set([...owners.map((o) => o.ownerId!), ...events.keys()])].slice(0, MAX_PER_RUN);
  const users = await db.user.findMany({
    where: { id: { in: ids }, notifyFollowUp: true },
    select: {
      id: true, email: true, name: true,
      prospects: {
        where: { followUpOn: { lte: weekEnd } },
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
    const overdue = todos.filter((x) => x.t.when === "overdue");
    const week = todos.filter((x) => x.t.when === "today" || x.t.when === "week");
    const ev = events.get(u.id);
    const soon = [...(ev?.soon.values() ?? [])].sort((a, b) => a.date.getTime() - b.date.getTime());
    const after = [...(ev?.after.values() ?? [])];
    if (!overdue.length && !week.length && !soon.length && !after.length) continue;

    const card = ({ p, t }: (typeof todos)[number]) => donorCard(t, { lastReport: p.reports[0], interests: p.interests, upcoming: p.invitations.map((i) => ({ title: i.title, date: i.opportunity?.date ?? null })) }, today, base);
    const cards: EmailCard[] = [
      ...overdue.slice(0, 4).map(card),
      ...week.slice(0, 8).map(card),
      ...soon.map((e) => donorEventSoonCard(e, base)),
      ...after.map((e) => donorEventAfterCard(e, base)),
    ];
    const n = (k: number, one: string, many: string) => (k === 1 ? one : `${k} ${many}`);
    const parts = [
      week.length ? `${n(week.length, "one follow-up is", "follow-ups are")} due this week` : "",
      overdue.length ? `${n(overdue.length, "one is", "are")} overdue` : "",
      soon.length ? `${n(soon.length, "a donor event is", "donor events are")} coming up` : "",
      after.length ? `last week's ${after.length === 1 ? "event needs" : "events need"} attendance logged` : "",
    ].filter(Boolean);
    const intro = `Good morning, ${u.name.split(" ")[0]}. Here's your donor week: ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}.`;
    const total = week.length + overdue.length;
    const subject = total ? `Your donor week: ${total} follow-up${total === 1 ? "" : "s"}${soon.length ? ` and ${n(soon.length, "an event", "events")}` : ""}`
      : soon.length ? `This week: ${soon[0].title}` : `Did they come? ${after[0].title}`;
    const ok = await sendEmail(u.email, subject, layout({
      heading: "Your donor week",
      paragraphs: [intro],
      cards,
      after: [
        ...(overdue.length > 4 ? [`…and ${overdue.length - 4} more overdue. Snooze or reschedule any that no longer fit.`] : []),
        ...(week.length > 8 ? [`…and ${week.length - 8} more due this week.`] : []),
        "After each one, log what happened and set the next date. That becomes next week's list.",
      ],
      button: { label: "Open your follow-ups", url: `${base}/pipeline` },
      footer: "You get this on Mondays because donor reminders are on in your profile. Turn them off any time under Profile › Email.",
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
