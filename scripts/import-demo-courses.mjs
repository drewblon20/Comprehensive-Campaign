// Adds the sample team courses for the Texas Tech demo organization on each deploy.
// A course is only created if the organization has none with that title, so edits
// made in the app are never overwritten and nothing is duplicated.
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const ORG = "Texas Tech University (demo)";
const { courses } = JSON.parse(readFileSync(new URL("../src/data/demo/ttu-courses.json", import.meta.url), "utf8"));
const db = new PrismaClient();
const org = await db.organization.findFirst({ where: { name: ORG }, select: { id: true } });
let added = 0;
if (org) {
  for (const [i, c] of courses.entries()) {
    if (await db.course.findFirst({ where: { orgId: org.id, title: c.title }, select: { id: true } })) continue;
    const course = await db.course.create({ data: { orgId: org.id, title: c.title, description: c.description, sort: i } });
    for (const [j, l] of c.lessons.entries()) {
      await db.lesson.create({ data: { courseId: course.id, title: l.title, body: l.body, minutes: l.minutes ?? 0, takeaways: l.takeaways ?? [], questions: l.questions ?? undefined, sort: j } });
    }
    added++;
  }
}
await db.$disconnect();
console.log(org ? `Demo courses: ${added} added.` : "Demo courses: no demo organization yet.");
