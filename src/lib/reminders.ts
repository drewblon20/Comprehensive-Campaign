import "server-only";
import { db } from "./db";
import { todayUTC } from "./dates";
import { appUrl, emailEnabled, layout, sendEmail } from "./email";
import { todoFor, todoLine } from "./followup";

const MAX_PER_RUN = 500;

/**
 * The morning email for donor follow-ups due today. Sent once a day (guarded by
 * a Setting row), only to people who kept the reminder on and have something
 * due today, so it never nags about the same overdue item every morning.
 */
export async function sendFollowUpReminders(now = new Date()): Promise<string> {
  if (!emailEnabled()) return "email off";
  const today = todayUTC(now);
  const key = `followups:${today.toISOString().slice(0, 10)}`;
  try { await db.setting.create({ data: { key, value: "started" } }); } catch { return "already sent"; }

  const owners = await db.prospect.groupBy({ by: ["ownerId"], where: { followUpOn: today, ownerId: { not: null } } });
  const users = await db.user.findMany({
    where: { id: { in: owners.map((o) => o.ownerId!).slice(0, MAX_PER_RUN) }, notifyFollowUp: true },
    select: {
      id: true, email: true, name: true,
      prospects: { where: { followUpOn: { lte: today } }, orderBy: { followUpOn: "asc" }, select: { id: true, name: true, stage: true, ask: true, lastContact: true, followUpOn: true, followUpNote: true } },
    },
  });
  let sent = 0;
  for (const u of users) {
    const todos = u.prospects.map((p) => todoFor({ ...p, ask: Number(p.ask) }, today));
    const due = todos.filter((t) => t.when === "today");
    if (!due.length) continue;
    const overdue = todos.filter((t) => t.when === "overdue");
    const paras = [
      `Good morning, ${u.name.split(" ")[0]}. ${due.length === 1 ? "One donor follow-up is" : `${due.length} donor follow-ups are`} due today:`,
      ...due.slice(0, 6).map((t) => `• ${todoLine(t)}`),
      ...(due.length > 6 ? [`…and ${due.length - 6} more.`] : []),
      ...(overdue.length ? [`You also have ${overdue.length} overdue ${overdue.length === 1 ? "follow-up" : "follow-ups"}. Snooze or reschedule any that no longer fit.`] : []),
      "After each one, log what happened and set the next date. That becomes your next reminder.",
    ];
    const ok = await sendEmail(u.email, due.length === 1 ? `Follow up today: ${due[0].p.name}` : `${due.length} donor follow-ups due today`, layout({
      heading: "Today's follow-ups",
      paragraphs: paras,
      button: { label: "Open your follow-ups", url: `${appUrl()}/pipeline` },
      footer: "You get this because follow-up reminders are on in your profile. Turn them off any time under Profile › Email.",
    }));
    if (ok) sent++;
  }
  await db.setting.update({ where: { key }, data: { value: `sent ${sent}` } });
  return `sent ${sent}`;
}
