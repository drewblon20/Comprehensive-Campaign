// Sample readiness activity for the demo organization and the sample schools:
// Academy lessons with knowledge-check results, scored practice meetings over the
// last two months, and two assignments. Only adds to organizations that have no
// scored practice meetings yet, so it is safe to run more than once.
import { PrismaClient } from "@prisma/client";
import { ensureAcademy, ACADEMY_SORT } from "../src/lib/academy";

const SAMPLE = ["riverside-demo", "lakeshore-state", "hollins-ridge", "mesa-verde-ccf"];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const PERSONA = { name: "Practice donor", age: 64, location: "Sample", history: "Loyal annual donor for 12 years", purpose: "Discovery visit", sample: true };

export async function seedReadiness(db: PrismaClient) {
  const academy = await ensureAcademy();
  if (!academy) return;
  const modules = await db.course.findMany({ where: { orgId: academy, sort: { gte: ACADEMY_SORT } }, orderBy: { sort: "asc" }, include: { lessons: { orderBy: { sort: "asc" }, select: { id: true } } } });
  const lessons = modules.flatMap((m) => m.lessons.map((l) => l.id));
  for (const [n, slug] of SAMPLE.entries()) {
    const org = await db.organization.findUnique({ where: { slug }, include: { memberships: { where: { role: { in: ["OWNER", "ADMIN", "STAFF"] } }, orderBy: { createdAt: "asc" } } } });
    if (!org) continue;
    // A case for support and a Give button on the public page, if the organization has none.
    if (!org.caseStatement) {
      await db.organization.update({
        where: { id: org.id },
        data: {
          giveUrl: org.giveUrl || `https://example.org/give/${slug}`,
          caseStatement: `${org.name} has always opened doors for people who were told the door was closed. Today more students and families depend on us than at any time in our history, and the spaces and support they need have not kept pace.\n\nThis campaign changes that. It builds the places where people learn and heal, funds the scholarships that make the difference between enrolling and walking away, and gives our best people the means to stay.\n\nWe are asking now because the need is here now. Every gift, at every level, moves the campaign and the people it serves forward.`,
        },
      });
    }
    await seedHistory(db, org.id, n);
    if (await db.simSession.count({ where: { orgId: org.id, score: { not: null } } })) continue;
    const r = rng(n * 7919 + 3);
    const now = Date.now();
    for (const [i, m] of org.memberships.entries()) {
      // Some people are well along, some just starting.
      const keen = r();
      const count = Math.floor(keen * keen * 60) + (i % 3 === 0 ? 4 : 0);
      await db.lessonCompletion.createMany({
        skipDuplicates: true,
        data: lessons.slice(0, count).map((lessonId, k) => ({ userId: m.userId, lessonId, score: ((x) => (x < 0.35 + keen * 0.35 ? 3 : x < 0.85 ? 2 : 1))(r()), total: 3, createdAt: new Date(now - (60 - Math.floor((k / Math.max(count, 1)) * 58)) * 86_400_000) })),
      });
      // Recent visits for most people, so "active" counts look like a real team.
      if (keen > 0.2) await db.user.update({ where: { id: m.userId }, data: { lastSeenAt: new Date(now - Math.floor(r() * 12) * 86_400_000) } });
      const meetings = Math.floor(keen * 8);
      let score = 35 + Math.floor(r() * 20);
      for (let k = 0; k < meetings; k++) {
        const at = new Date(now - (58 - Math.floor((k / Math.max(meetings, 1)) * 56)) * 86_400_000);
        score = Math.min(95, score + Math.floor(r() * 12) - 2);
        await db.simSession.create({ data: { orgId: org.id, userId: m.userId, persona: PERSONA, transcript: [], engine: "practice", score, createdAt: at, endedAt: at } });
      }
    }
    const owner = org.memberships[0];
    if (owner && modules[2]) {
      await db.assignment.create({ data: { orgId: org.id, courseId: modules[2].id, dueDate: new Date(now + 10 * 86_400_000), assignedById: owner.userId, note: "Everyone, before the spring discovery push." } });
    }
    const someone = org.memberships[org.memberships.length - 1];
    const gp = modules.find((m) => /planned|gift planning/i.test(m.title)) ?? modules[5];
    if (owner && someone && gp && someone.userId !== owner.userId) {
      await db.assignment.create({ data: { orgId: org.id, courseId: gp.id, userId: someone.userId, dueDate: new Date(now - 4 * 86_400_000), assignedById: owner.userId } });
    }
    console.log(`Readiness sample data added for ${org.name}`);
  }
}

if (process.argv[1]?.endsWith("seed-readiness.ts")) {
  const db = new PrismaClient();
  seedReadiness(db).then(() => db.$disconnect()).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
}

const PREV: Record<string, "IDENTIFIED" | "CULTIVATING" | "ASK_READY" | "ASKED"> = { CULTIVATING: "IDENTIFIED", ASK_READY: "CULTIVATING", ASKED: "ASK_READY", CLOSED: "ASKED" };

/**
 * Stage history for the sample pipeline (each prospect's last move, by its
 * owner, at a random date in the last six months) and one researched prospect.
 * Only runs when the organization has no stage history yet.
 */
async function seedHistory(db: PrismaClient, orgId: string, n: number) {
  if (await db.stageEvent.count({ where: { prospect: { campaign: { orgId } } } })) return;
  const r = rng(n * 104729 + 11);
  const now = Date.now();
  const ps = await db.prospect.findMany({ where: { campaign: { orgId }, stage: { not: "IDENTIFIED" }, ownerId: { not: null } }, select: { id: true, stage: true, ownerId: true } });
  await db.stageEvent.createMany({
    data: ps.map((p) => ({ prospectId: p.id, from: PREV[p.stage], to: p.stage, userId: p.ownerId, at: new Date(now - Math.floor(r() * 180) * 86_400_000) })),
  });
  const top = await db.prospect.findFirst({ where: { campaign: { orgId }, research: null }, orderBy: { ask: "desc" }, select: { id: true, name: true } });
  if (!top) return;
  await db.prospectResearch.create({
    data: {
      prospectId: top.id,
      title: "Founder and former chief executive",
      employer: "Harbor Logistics (sold 2025)",
      career: "private_owner",
      realEstate: 3_400_000,
      properties: 2,
      business: 28_000_000,
      publicGifts: [{ org: "City Art Museum", amount: 100_000, year: 2025 }, { org: "Regional Food Bank", amount: 25_000, year: 2024 }],
      affiliations: "Trustee, City Art Museum. Advisory board, regional chamber of commerce.",
      sources: [
        { label: "Sample: county property record", url: "https://example.org/sample/property" },
        { label: "Sample: business journal on the 2025 sale", url: "https://example.org/sample/sale" },
        { label: "Sample: museum annual report, $100,000+ donors", url: "https://example.org/sample/honor-roll" },
      ],
      summary: `Sample research for a fictional prospect. ${top.name} founded a regional logistics company and sold it in 2025, a liquidity event that often opens a window for a major gift. Two properties and a six-figure gift to the art museum confirm capacity; the next step is a qualification visit to learn whether this campaign is among their priorities.`,
    },
  });
}
