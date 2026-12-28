// Clears the test practice sessions from the Texas Tech demo before it is presented: every donor
// meeting, call and strategist session started before the cutoff. Sessions after the cutoff
// (rehearsals and the demo itself) are never touched, so this is safe to run on every deploy.
import { PrismaClient } from "@prisma/client";

const ORG = process.env.TTU_DEMO_ORG || "Texas Tech University (demo)";
const CUTOFF = new Date("2026-12-28T00:00:00Z");
const db = new PrismaClient();
const org = await db.organization.findFirst({ where: { name: ORG }, select: { id: true } });
if (!org) console.log("Demo reset: no demo organization; nothing changed.");
else {
  const where = { orgId: org.id, createdAt: { lt: CUTOFF } };
  const n = process.env.DRY ? await db.simSession.count({ where }) : (await db.simSession.deleteMany({ where })).count;
  console.log(`Demo reset: ${n} test practice session${n === 1 ? "" : "s"} ${process.env.DRY ? "would be " : ""}removed from ${ORG}.`);
}
await db.$disconnect();
