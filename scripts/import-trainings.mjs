// Loads the hand-checked list in prisma/trainings-curated.json into the free-trainings
// review queue on every deploy. New entries arrive as PENDING for the CC super admin;
// anything already in the queue (approved, rejected or pending) is left exactly as it is.
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

function zonedToUtc(date, time, zone) {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, d, h, mi));
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess);
  const g = (t) => Number(parts.find((p) => p.type === t)?.value);
  const seen = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"));
  return new Date(guess.getTime() + (guess.getTime() - seen));
}

const list = JSON.parse(readFileSync(new URL("../prisma/trainings-curated.json", import.meta.url), "utf8"));
const db = new PrismaClient();
let added = 0;
for (const t of list) {
  const startsAt = zonedToUtc(t.date, t.time, t.tz || "America/New_York");
  if (startsAt.getTime() < Date.now()) continue;
  const exists = await db.externalTraining.findUnique({ where: { url_startsAt: { url: t.url, startsAt } }, select: { id: true } });
  if (exists) continue;
  await db.externalTraining.create({
    data: {
      title: t.title, host: t.host, url: t.url, startsAt, durationMinutes: t.minutes ?? null,
      description: t.description ?? "", free: true, area: t.area ?? "", status: "PENDING",
    },
  });
  added++;
}
await db.$disconnect();
console.log(`Free trainings: ${added} new from the curated list added to the review queue.`);
