// Sample readiness activity for the demo organization and the sample schools:
// Academy lessons with knowledge-check results, scored practice meetings over the
// last two months, and two assignments. Only adds to organizations that have no
// scored practice meetings yet, so it is safe to run more than once.
import { Prisma, PrismaClient } from "@prisma/client";
import { ensureAcademy, ACADEMY_SORT } from "../src/lib/academy";
import { refreshMentions } from "../src/lib/reports";
import { seedTraining, TRAINING_SLUG } from "./seed-training";

const SAMPLE = ["riverside-demo", "lakeshore-state", "hollins-ridge", "mesa-verde-ccf", TRAINING_SLUG];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const PERSONA = { name: "Practice donor", age: 64, location: "Sample", history: "Loyal annual donor for 12 years", purpose: "Discovery visit", sample: true };

export async function seedReadiness(db: PrismaClient) {
  const academy = await ensureAcademy();
  if (!academy) return;
  await seedTraining(db);
  const modules = await db.course.findMany({ where: { orgId: academy, sort: { gte: ACADEMY_SORT } }, orderBy: { sort: "asc" }, include: { lessons: { orderBy: { sort: "asc" }, select: { id: true } } } });
  const lessons = modules.flatMap((m) => m.lessons.map((l) => l.id));
  for (const [n, slug] of SAMPLE.entries()) {
    const org = await db.organization.findUnique({ where: { slug }, include: { memberships: { where: { role: { in: ["OWNER", "ADMIN", "STAFF"] } }, orderBy: { createdAt: "asc" } } } });
    if (!org) continue;
    const training = slug === TRAINING_SLUG;
    // A case for support and a Give button on the public page, if the organization has none.
    if (!training && !org.caseStatement) {
      await db.organization.update({
        where: { id: org.id },
        data: {
          giveUrl: org.giveUrl || `https://example.org/give/${slug}`,
          caseStatement: `${org.name} has always opened doors for people who were told the door was closed. Today more students and families depend on us than at any time in our history, and the spaces and support they need have not kept pace.\n\nThis campaign changes that. It builds the places where people learn and heal, funds the scholarships that make the difference between enrolling and walking away, and gives our best people the means to stay.\n\nWe are asking now because the need is here now. Every gift, at every level, moves the campaign and the people it serves forward.`,
        },
      });
    }
    if (!training) await seedPublicPage(db, org.id, slug, org.heroPhoto);
    await seedProfiles(db, org.memberships.map((m) => m.userId), n);
    if (slug === "riverside-demo") await seedReports(db, org.id, org.memberships[0]?.userId ?? null);
    if (!training) await seedHistory(db, org.id, n);
    await seedCompetency(db, org.id, n);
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

const SKILLS = ["Rapport and opening", "Discovery questions", "Listening and reflecting", "Connecting to impact", "Purpose achieved", "Handling objections", "Clear next step"];
// A typical team: strong at relationships, weaker at discovery and the ask. Each person varies.
const TEAM_BIAS = [1.4, -1.1, -0.7, -0.2, -0.9, -0.4, 1.0];
const STAGES = ["discovery", "cultivation", "ask", "stewardship", "upgrade", "planned", "reengage"];

/** Gives sample practice meetings (and only those) a meeting type and a skill breakdown, so the competency dashboard has something to show. Safe to re-run. */
async function seedCompetency(db: PrismaClient, orgId: string, n: number) {
  const sims = await db.simSession.findMany({ where: { orgId, score: { not: null }, feedback: { equals: Prisma.DbNull } }, select: { id: true, userId: true, score: true, persona: true } });
  const sample = sims.filter((x) => (x.persona as { sample?: boolean } | null)?.sample);
  if (!sample.length) return;
  const r = rng(n * 104729 + 11);
  const bias = new Map<string, number[]>();
  for (const x of sample) {
    if (!bias.has(x.userId)) bias.set(x.userId, TEAM_BIAS.map((b) => b + (r() - 0.5) * 3));
    const b = bias.get(x.userId)!;
    const purpose = STAGES[Math.floor(r() * STAGES.length)];
    const categories = SKILLS.map((name, i) => ({ name, score: Math.max(0, Math.min(10, Math.round(x.score! / 10 + b[i] + (r() - 0.5) * 2))), note: "Sample practice meeting." }));
    await db.simSession.update({
      where: { id: x.id },
      data: {
        persona: { ...(x.persona as object), purpose },
        feedback: { score: x.score, summary: "Sample practice meeting.", categories, strengths: [], improve: [], betterLine: "" },
      },
    });
  }
  console.log(`Competency sample data added to ${sample.length} practice meetings`);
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

const HERO: Record<string, string> = { "lakeshore-state": "graduation", "hollins-ridge": "reading", "mesa-verde-ccf": "food-bank", "riverside-demo": "food-bank" };

/** A photo, sample impact stories (all fictional) and two ways to engage, if the organization has none. */
async function seedPublicPage(db: PrismaClient, orgId: string, slug: string, hero: string) {
  if (!hero) {
    const school = slug === "lakeshore-state" || slug === "hollins-ridge";
    await db.organization.update({
      where: { id: orgId },
      data: {
        heroPhoto: HERO[slug] ?? "graduation",
        impactStories: school
          ? [
              { title: "First in her family to graduate", body: "I almost didn't enroll. The scholarship meant I could stop working nights and actually study. Now I'm starting nursing school in the fall.", name: "Maria T.", role: "Scholarship recipient (sample story)", photo: "graduation" },
              { title: "A reading room that stays open late", body: "The new learning center keeps its doors open until midnight during exams. For students who commute or work, that changes everything.", name: "Dr. Alan Brooks", role: "Learning center director (sample story)", photo: "reading" },
            ]
          : [
              { title: "No family turned away this winter", body: "When the plant closed, 400 more families came to the pantry each week. Donors kept the shelves full for every one of them.", name: "Denise R.", role: "Pantry volunteer (sample story)", photo: "food-bank" },
              { title: "After-school help that works", body: "My son's reading went up two grade levels in a year. The tutors know him by name.", name: "James W.", role: "Parent (sample story)", photo: "reading" },
            ],
      },
    });
  }
  await seedInterests(db, orgId, slug);
  if (await db.opportunity.count({ where: { orgId } })) return;
  const soon = (d: number) => new Date(Date.now() + d * 86_400_000);
  const school = slug === "lakeshore-state" || slug === "hollins-ridge";
  await db.opportunity.createMany({
    data: school
      ? [
          { orgId, title: "Business students' trip to San Francisco", kind: "TRIP", date: soon(40), location: "San Francisco, CA", tags: "business, entrepreneurship, technology, startups, mentoring, alumni", description: "Twelve business students visit startups and investors. Alumni can host a company visit, speak on a panel or join the dinner.", contact: "Career services" },
          { orgId, title: "Scholarship dinner", kind: "EVENT", date: soon(75), location: "On campus", tags: "scholarships, first-generation, education", description: "Donors meet the students their gifts support.", contact: "Donor relations" },
        ]
      : [
          { orgId, title: "Job-training center tour", kind: "TOUR", date: soon(21), location: "Riverside, CA", tags: "jobs, workforce, logistics, business, mentoring", description: "See the warehouse-skills class in action and meet graduates who now work in local logistics.", contact: "Program director" },
          { orgId, title: "Saturday pantry volunteer morning", kind: "VOLUNTEER", date: soon(12), location: "Riverside, CA", tags: "food, hunger, families, volunteer", description: "Sort and pack food boxes with staff and other donors. Families welcome.", contact: "Volunteer coordinator" },
          { orgId, title: "Reading buddies at the after-school program", kind: "VOLUNTEER", date: soon(30), location: "Riverside, CA", tags: "literacy, reading, children, education", description: "Read with second and third graders one afternoon a month.", contact: "Youth programs" },
        ],
  });
}

const INTERESTS: Record<string, string> = {
  "Beatrice Lowell": "scholarships, education, library, students",
  "Ramirez Family Fund": "literacy, reading, children, education",
  "Thomas Achebe": "health, clinic, community",
  "Owen Fairchild": "logistics, business, jobs, mentoring",
  "Marcus and Joy Bell": "food, hunger, families, volunteer",
  "Greenleaf Partners": "volunteer, employees, environment",
  "Helen Ostrowski": "library, reading, education",
  "Sato Family": "health, volunteer, families",
  "Carlos Takahashi": "business, technology, startups, entrepreneurship",
  "June Gupta": "technology, mentoring, women in business",
  "Grace Sorensen": "scholarships, first-generation, nursing",
  "Malik Vasquez": "business, finance, alumni mentoring",
  "Irene Mbeki": "scholarships, education, global health",
};

/** Interests for named sample prospects, so "Ways to engage" has something to match. */
async function seedInterests(db: PrismaClient, orgId: string, slug: string) {
  const campaign = await db.campaign.findUnique({ where: { orgId }, select: { id: true } });
  if (!campaign) return;
  for (const [name, interests] of Object.entries(INTERESTS)) {
    await db.prospect.updateMany({ where: { campaignId: campaign.id, name, interests: "" }, data: { interests, ...(slug === "lakeshore-state" && /business|technology/.test(interests) ? { location: "San Francisco, CA" } : {}) } });
  }
}

const SPECIALTIES = ["Major gifts, discovery visits", "Planned giving, blended gifts", "Corporate and foundation relations", "Annual giving, leadership annual fund", "Prospect research, wealth screening"];
const PLACES = ["Chicago, IL", "Denver, CO", "Austin, TX", "Phoenix, AZ", "Columbus, OH"];

/** Richer profiles for the sample staff, where they have none yet. */
async function seedProfiles(db: PrismaClient, userIds: string[], n: number) {
  for (const [i, id] of userIds.entries()) {
    const u = await db.user.findUnique({ where: { id }, select: { location: true } });
    if (!u || u.location) continue;
    await db.user.update({
      where: { id },
      data: {
        location: PLACES[(i + n) % PLACES.length],
        specialties: SPECIALTIES[(i + n) % SPECIALTIES.length],
        languages: i % 3 === 1 ? "English, Spanish" : "English",
        mentorAvailable: i % 2 === 0,
        highlights: i % 2 === 0 ? "Closed the largest gift in the last campaign.\nBuilt a discovery program that qualified 140 new prospects in a year." : "",
      },
    });
  }
}

// Sample contact reports for the demo pipeline. Names in one report connect to the person they mention.
const REPORTS: [string, number, string, string, string][] = [
  ["Beatrice Lowell", 62, "VISIT", "Coffee at her home. Beatrice wants the scholarship to carry her late husband's name. She mentioned that Helen Ostrowski chaired the library board with her and 'would want in' on anything for students.", "Send the naming options for the Lowell Scholarship"],
  ["Beatrice Lowell", 21, "CALL", "Follow-up call. She liked the naming options and asked whether a gift could be split between now and her estate.", "Bring the planned-giving officer to the next visit"],
  ["Ramirez Family Fund", 45, "VISIT", "Met Luis and Ana Ramirez at the fund office. They fund early-literacy programs and asked about the after-school reading pilot. Ana sits on the Westbrook Credit Union community board.", "Share the reading pilot's first-year results"],
  ["Ramirez Family Fund", 9, "EMAIL", "Ana confirmed the fund's board meets next month and will consider a two-year grant.", "Draft the two-year grant request"],
  ["Thomas Achebe", 30, "VISIT", "Asked Thomas for $100,000 for the community health clinic. He wants to talk with the Sato family first, since they co-founded the clinic's volunteer program together.", "Call in two weeks for his answer"],
  ["Owen Fairchild", 14, "EVENT", "Owen came to the donor reception and spent most of the evening with Priya Raman talking about the job-training program. He works in logistics and offered to host a site visit.", "Invite Owen to tour the job-training center"],
  ["Greenleaf Partners", 38, "CALL", "Spoke with the Greenleaf community-giving lead. They match employee gifts 1:1 and want a volunteer day for their staff.", "Propose a spring volunteer day"],
  ["Marcus and Joy Bell", 18, "VISIT", "Lunch with Marcus and Joy Bell. Joy volunteers at the food pantry every Saturday; they are ready to talk about a leadership gift to the pantry expansion.", "Prepare a $50,000 proposal for the pantry"],
];

async function seedReports(db: PrismaClient, orgId: string, authorId: string | null) {
  const campaign = await db.campaign.findUnique({ where: { orgId }, select: { id: true } });
  if (!campaign || (await db.contactReport.count({ where: { prospect: { campaignId: campaign.id } } }))) return;
  const people = await db.prospect.findMany({ where: { campaignId: campaign.id }, select: { id: true, name: true } });
  const ids: string[] = [];
  for (const [i, [name, ago, kind, summary, nextStep]] of REPORTS.entries()) {
    const p = people.find((x) => x.name === name);
    if (!p) continue;
    const r = await db.contactReport.create({ data: { prospectId: p.id, authorId, date: new Date(Date.now() - ago * 86_400_000), kind, summary, nextStep, externalId: `sample-${i + 1}` }, select: { id: true } });
    ids.push(r.id);
  }
  if (ids.length) console.log(`Sample contact reports: ${ids.length}, connections: ${await refreshMentions(campaign.id, ids)}`);
}
