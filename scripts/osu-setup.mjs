// One-time setup for Andrew Blon's Ohio State, Fisher College of Business organization:
// the same menu as the Texas Tech demo, plus the donor pipeline and CRM import, and his
// title and team on the org chart. Does nothing once the pipeline is on, so later
// changes made in the app are left alone.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const org = await db.organization.findFirst({ where: { name: "Ohio State University, Fisher College of Business" }, select: { id: true, features: true } });
if (org && !org.features.includes("PIPELINE")) {
  const ttu = await db.organization.findFirst({ where: { name: "Texas Tech University (demo)" }, select: { features: true } });
  const features = [...new Set([...(ttu?.features ?? org.features), "PIPELINE", "STRATEGIST"])];
  await db.organization.update({ where: { id: org.id }, data: { features: { set: features } } });
  await db.membership.updateMany({ where: { orgId: org.id, role: "OWNER" }, data: { title: "Director of Development", team: "Fisher College of Business" } });
  console.log("osu-setup: features", features.join(", "));
}
await db.$disconnect();
