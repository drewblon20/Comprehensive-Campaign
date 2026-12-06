import "server-only";
import { db } from "./db";
import { todayUTC } from "./dates";
import { nextMove } from "./moves";
import { appUrl, emailEnabled, layout, sendEmail } from "./email";

const MAX_PER_RUN = 300;

/**
 * Monday's "Your week" email: urgent donor moves, assigned learning and the
 * week's live sessions. Sent once per week (guarded by a Setting row), only to
 * people who opted in and were active in the last 60 days, and only when there
 * is something worth their time.
 */
export async function sendWeeklyDigests(now = new Date()): Promise<string> {
  if (!emailEnabled()) return "email off";
  if (now.getUTCDay() !== 1) return "not Monday";
  const today = todayUTC();
  const key = `digest:${today.toISOString().slice(0, 10)}`;
  try { await db.setting.create({ data: { key, value: "started" } }); } catch { return "already sent"; }

  const week = new Date(today.getTime() + 7 * 86_400_000);
  const events = await db.liveEvent.findMany({ where: { startsAt: { gte: now, lt: week }, status: "SCHEDULED", access: "PUBLIC" }, orderBy: { startsAt: "asc" }, take: 2, select: { id: true, title: true, startsAt: true } });
  const users = await db.user.findMany({
    where: { emailDigest: true, lastSeenAt: { gte: new Date(now.getTime() - 60 * 86_400_000) } },
    take: MAX_PER_RUN,
    select: { id: true, email: true, name: true, memberships: { orderBy: { createdAt: "asc" }, take: 1, select: { orgId: true } }, prospects: { where: { stage: { not: "CLOSED" } }, select: { name: true, stage: true, ask: true, lastContact: true } } },
  });
  let sent = 0;
  for (const u of users) {
    const orgId = u.memberships[0]?.orgId;
    if (!orgId) continue;
    const donors = u.prospects
      .map((p) => ({ p, m: nextMove({ stage: p.stage, ask: Number(p.ask), lastContact: p.lastContact }, today) }))
      .filter((x) => x.m.urgent)
      .slice(0, 3)
      .map((x) => `${x.p.name}: ${x.m.text}`);
    const assigned = await db.assignment.findMany({
      where: { orgId, OR: [{ userId: null }, { userId: u.id }], course: { lessons: { some: { completions: { none: { userId: u.id } } } } } },
      orderBy: { dueDate: "asc" }, take: 2, include: { course: { select: { title: true } } },
    });
    const learning = assigned.map((a) => `${a.course.title}, due ${a.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`);
    const live = events.map((e) => `${e.title}, ${e.startsAt.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET`);
    if (!donors.length && !learning.length && !live.length) continue;
    const paras = [
      `Good morning, ${u.name.split(" ")[0]}. Here's what's most worth your time this week.`,
      ...(donors.length ? [`Donors: ${donors.join("; ")}.`] : []),
      ...(learning.length ? [`Assigned learning: ${learning.join("; ")}.`] : []),
      ...(live.length ? [`Live this week: ${live.join("; ")}.`] : []),
    ];
    const ok = await sendEmail(u.email, "Your week on The Comprehensive Campaign", layout({
      heading: "Your week",
      paragraphs: paras,
      button: { label: "Open Your week", url: `${appUrl()}/dashboard` },
      footer: "You get this because the weekly email is on in your profile. Turn it off any time under Profile › Email.",
    }));
    if (ok) sent++;
  }
  await db.setting.update({ where: { key }, data: { value: `sent ${sent}` } });
  return `sent ${sent}`;
}
