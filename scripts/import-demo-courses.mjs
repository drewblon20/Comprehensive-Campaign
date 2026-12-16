// Adds the sample team courses for the Texas Tech demo organization on each deploy.
// A course is only created if the organization has none with that title, so edits
// made in the app are never overwritten and nothing is duplicated.
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const ORG = "Texas Tech University (demo)";
const { courses } = JSON.parse(readFileSync(new URL("../src/data/demo/ttu-courses.json", import.meta.url), "utf8"));
const CASE = `Texas Tech was built by West Texas: the region asked for its own university, and it opened in Lubbock in 1925. A century later it is a major research university, and ON&ON is the campaign to carry that work forward through August 2028. ON&ON has four priorities. Transform Lives: scholarships and support so talented students from Texas and beyond can attend and finish. Fuel Academic Excellence: endowed chairs, professorships and research that recruit and keep great faculty. Elevate Campus & Community: the places and programs that make Texas Tech a destination and serve West Texas. Build Champions: Red Raider athletics, through the Red Raider Club. Donors who give to ON&ON are continuing what the region started: making sure students who could change West Texas and the world get the chance to.`;
const POINTS = `- Ask which of the four ON&ON priorities matters most to the donor; don't recite all four.
- Don't quote the campaign total or any naming price; offer to send current figures and follow up.
- Ways to give: a one-time or pledged gift over several years, an endowed fund (invested so support lasts), appreciated stock, an employer match, or a gift through a will or estate plan.
- The Matador Society recognizes donors who have documented a planned gift; specialists on the gift planning team handle the details.
- Most athletics giving goes through the Red Raider Club. The Matador Club (the NIL collective) is separate; refer NIL questions to staff.
- The Health Sciences Center (TTUHSC) is a separate university with its own advancement team; health-related gifts go there.
- Never give tax advice, promise naming or recognition, or design gift terms; staff settle those under policy.
- Day of Giving is an easy first step for first-time donors, parents and young alumni.`;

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
// What the demo's AI development officer knows about Texas Tech, filled in only while still blank
// so anything typed in Settings is never overwritten. Drawn from the courses above.
if (org) {
  const o = await db.organization.findUnique({ where: { id: org.id }, select: { caseStatement: true, talkingPoints: true } });
  const data = {};
  if (!o.caseStatement.trim()) data.caseStatement = CASE;
  if (!o.talkingPoints.trim()) data.talkingPoints = POINTS;
  if (Object.keys(data).length) { await db.organization.update({ where: { id: org.id }, data }); console.log("Demo courses: officer knowledge filled in."); }
}
await db.$disconnect();
console.log(org ? `Demo courses: ${added} added.` : "Demo courses: no demo organization yet.");
