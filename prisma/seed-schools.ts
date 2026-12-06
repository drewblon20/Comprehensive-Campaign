// Three fictional schools for the CC super admin to supervise: different plans,
// different features turned on, full advancement teams across the eight tiers,
// CRM-style prospect data for the AI strategist, usage, conversations and jobs.
// Running it again replaces these schools; nothing else is touched.
import type { PrismaClient, Plan, Role, Stage } from "@prisma/client";
import { buildChart } from "../src/lib/orgchart";

const ALL = ["PIPELINE", "GIFTS", "LIVE", "ACADEMY", "TRAINING", "NEWS", "COMMUNITY", "LEADERSHIP", "JOBS"];

type Person = [name: string, emailUser: string, title: string, team: string, tier: number, role: Role, years: number, talk?: string];

type School = {
  slug: string;
  name: string;
  domain: string;
  plan: Plan;
  features: string[];
  tagline: string;
  goal: number;
  raisedShare: number;
  big12: boolean;
  people: Person[];
  priorities: [string, number][];
  prospects: number;
  scale: number;
};

export const SCHOOLS: School[] = [
  {
    slug: "lakeshore-state",
    name: "Lakeshore State University",
    domain: "lakeshore.example.edu",
    plan: "CAMPAIGN",
    features: [...ALL, "STRATEGIST", "SIMULATOR", "PODCAST"],
    tagline: "Bold Futures: the campaign for Lakeshore State.",
    goal: 250_000_000,
    raisedShare: 0.58,
    big12: true,
    priorities: [["Student scholarships", 90_000_000], ["Faculty chairs", 60_000_000], ["Health sciences building", 70_000_000], ["Annual fund", 30_000_000]],
    prospects: 48,
    scale: 10,
    people: [
      ["Dr. Celeste Moreno", "cmoreno", "Vice President for Advancement", "Leadership", 8, "OWNER", 24, "Campaign planning, leading a large shop, working with presidents"],
      ["Grant Whitley", "gwhitley", "Associate Vice President, Development", "Leadership", 7, "ADMIN", 19, "Building a major gifts program, principal gifts"],
      ["Naomi Fitch", "nfitch", "Executive Director of Principal Gifts", "Principal Gifts", 6, "STAFF", 16, "Eight-figure gifts, working with trustees"],
      ["Hector Alvarez", "halvarez", "Senior Director of Development, Health Sciences", "Major Gifts", 5, "STAFF", 12],
      ["Priya Desai", "pdesai", "Director of Gift Planning", "Gift Planning", 5, "STAFF", 14, "Bequests, charitable gift annuities, estate conversations"],
      ["Tom Reilly", "treilly", "Director of Corporate and Foundation Relations", "Corporate and Foundation Relations", 5, "STAFF", 11, "Foundation proposals, corporate partnerships"],
      ["Aisha Grant", "agrant", "Senior Major Gifts Officer", "Major Gifts", 4, "STAFF", 9],
      ["Ben Oduya", "boduya", "Major Gifts Officer", "Major Gifts", 3, "STAFF", 5, "Getting first visits, discovery calls"],
      ["Lucy Tran", "ltran", "Associate Director, Annual Giving", "Annual Giving", 3, "STAFF", 4, "Giving days, leadership annual giving"],
      ["Marcus Bell", "mbell", "Director of Alumni Relations", "Alumni Relations", 5, "STAFF", 10],
      ["Erin Shaw", "eshaw", "Director of Prospect Research", "Advancement Services", 4, "STAFF", 8, "Wealth screening, prospect research"],
      ["Jamie Cole", "jcole", "Development Associate", "Major Gifts", 2, "STAFF", 1],
      ["Rosa Kim", "rkim", "Gift Processing Specialist", "Advancement Services", 1, "STAFF", 3],
    ],
  },
  {
    slug: "hollins-ridge",
    name: "Hollins Ridge College",
    domain: "hollinsridge.example.edu",
    plan: "PRO",
    features: [...ALL, "SIMULATOR"],
    tagline: "Ridge Forward: $40 million for students and teaching.",
    goal: 40_000_000,
    raisedShare: 0.34,
    big12: false,
    priorities: [["Endowed scholarships", 18_000_000], ["Library renovation", 12_000_000], ["Annual fund", 10_000_000]],
    prospects: 24,
    scale: 2,
    people: [
      ["Margaret Lyle", "mlyle", "Vice President for Institutional Advancement", "Leadership", 7, "OWNER", 20, "Small-shop campaigns, managing up to the president"],
      ["David Park", "dpark", "Director of Major Gifts", "Major Gifts", 5, "ADMIN", 11],
      ["Sofia Ruiz", "sruiz", "Major Gifts Officer", "Major Gifts", 3, "STAFF", 4],
      ["Kendall Price", "kprice", "Annual Giving Manager", "Annual Giving", 3, "STAFF", 6],
      ["Owen Marsh", "omarsh", "Advancement Coordinator", "Advancement Services", 1, "STAFF", 2],
    ],
  },
  {
    slug: "mesa-verde-ccf",
    name: "Mesa Verde Community College Foundation",
    domain: "mesaverde.example.edu",
    plan: "STARTER",
    features: ["PIPELINE", "GIFTS", "LIVE", "ACADEMY", "COMMUNITY", "NEWS", "JOBS"],
    tagline: "Opening doors: $6 million for student success.",
    goal: 6_000_000,
    raisedShare: 0.71,
    big12: false,
    priorities: [["Emergency grants and scholarships", 3_500_000], ["Workforce training center", 2_500_000]],
    prospects: 14,
    scale: 0.4,
    people: [
      ["Luis Ortega", "lortega", "Executive Director, Foundation", "Leadership", 6, "OWNER", 13, "Community college fundraising, starting a campaign from scratch"],
      ["Hannah Webb", "hwebb", "Development Officer", "Major Gifts", 3, "STAFF", 3],
      ["Carla Diaz", "cdiaz", "Foundation Coordinator", "Advancement Services", 1, "STAFF", 1],
    ],
  },
];

const FIRST = ["Elaine", "Robert", "Kavita", "James", "Monica", "Frank", "Grace", "Samuel", "Yvonne", "Arthur", "Denise", "Victor", "Irene", "Paul", "Lorraine", "Malik", "Beth", "Carlos", "June", "Henry", "Wendy", "Isaac", "Theresa", "George"];
const LAST = ["Abbott", "Barrett", "Castillo", "Donovan", "Ellsworth", "Farrow", "Gupta", "Hayes", "Ingram", "Jensen", "Kowalski", "Lindgren", "Mbeki", "Navarro", "O'Neill", "Pruitt", "Quinlan", "Rasmussen", "Sorensen", "Takahashi", "Underwood", "Vasquez", "Whitcomb", "Yates"];
const CITIES = ["Chicago, IL", "Milwaukee, WI", "Minneapolis, MN", "Denver, CO", "Austin, TX", "Kansas City, MO", "Omaha, NE", "Phoenix, AZ", "Columbus, OH", "Naples, FL"];
const STAGES: Stage[] = ["IDENTIFIED", "CULTIVATING", "CULTIVATING", "ASK_READY", "ASKED", "IDENTIFIED"];

/** Small deterministic random numbers so every seed produces the same data. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

export async function seedSchools(db: PrismaClient, passwordHash: string, link: { demoOrgId: string; demoOwnerId: string; demoOfficerId: string }) {
  for (const sc of SCHOOLS) {
    const old = await db.organization.findUnique({ where: { slug: sc.slug } });
    if (old) await db.organization.delete({ where: { id: old.id } });
    await db.user.deleteMany({ where: { email: { endsWith: "@" + sc.domain } } });
  }
  const big12 = await db.cohort.findUnique({ where: { slug: "big-12-advancement" } });
  const today = new Date();
  const ids: Record<string, Record<string, string>> = {};

  for (const [n, sc] of SCHOOLS.entries()) {
    const r = rng(n * 977 + 13);
    const org = await db.organization.create({
      data: { name: sc.name, slug: sc.slug, plan: sc.plan, features: sc.features, tagline: sc.tagline, emailDomain: sc.domain, rosterPublic: n !== 2, createdAt: new Date(Date.now() - (200 - n * 60) * 86_400_000) },
    });
    if (sc.big12 && big12) await db.cohortOrg.create({ data: { cohortId: big12.id, orgId: org.id } });
    ids[sc.slug] = {};
    for (const [name, user, title, team, tier, role, years, talk] of sc.people) {
      const u = await db.user.create({ data: { email: `${user}@${sc.domain}`, name, passwordHash, yearsExperience: years, bio: `${title} at ${sc.name}.`, openToTalk: !!talk, talkTopics: talk ?? "" } });
      ids[sc.slug][user] = u.id;
      const level = tier >= 7 ? "EXECUTIVE" : tier >= 5 ? "DIRECTOR" : tier === 2 ? "ASSOCIATE" : "OFFICER";
      await db.membership.create({ data: { userId: u.id, orgId: org.id, role, title, team, tier, seniorityTier: tier, level, profileDoneAt: today } });
    }
    await seedReportingLines(db, org.id);
    // A pending invite, so the admin page shows one.
    await db.invite.create({ data: { orgId: org.id, email: `newhire@${sc.domain}`, role: "STAFF", tier: 3, level: "OFFICER", tokenHash: `seed-${sc.slug}-${Date.now()}`, expiresAt: new Date(Date.now() + 14 * 86_400_000) } });

    // Usage over the last 30 weekdays, heavier at bigger shops.
    const usage: { userId: string; orgId: string; day: Date; section: string; seconds: number }[] = [];
    const sections = ["dashboard", "pipeline", "feed", "community", "learn", "live", "strategy"];
    for (let i = 0; i < 30; i++) {
      const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
      if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
      for (const uid of Object.values(ids[sc.slug])) {
        if (r() < 0.25) continue;
        for (const section of sections) if (r() < 0.4) usage.push({ userId: uid, orgId: org.id, day, section, seconds: Math.round(120 + r() * 1500) });
      }
    }
    await db.usage.createMany({ data: usage });

    const c = await db.campaign.create({ data: { orgId: org.id, name: sc.tagline.split(":")[0], goal: sc.goal, startDate: new Date("2024-07-01T00:00:00Z"), endDate: new Date("2029-06-30T00:00:00Z") } });
    const pri = [];
    for (const [i, [name, goal]] of sc.priorities.entries()) pri.push(await db.priority.create({ data: { campaignId: c.id, name, goal, sort: i } }));
    // Gifts that add up to about the raised share, largest first.
    const target = sc.goal * sc.raisedShare;
    const gifts = [];
    let left = target;
    for (let i = 0; left > sc.goal * 0.002 && i < 30; i++) {
      const amt = Math.round(Math.min(left, target * (0.18 / (i + 1))) / 1000) * 1000;
      if (amt <= 0) break;
      left -= amt;
      gifts.push({ campaignId: c.id, donorName: `${FIRST[(i * 7) % FIRST.length]} and ${FIRST[(i * 11 + 3) % FIRST.length]} ${LAST[(i * 5 + n) % LAST.length]}`, amount: amt, kind: i % 3 === 0 ? ("PLEDGE" as const) : ("CASH" as const), source: ["Direct ask", "Event", "Podcast", "Direct ask"][i % 4], date: new Date(Date.now() - (20 + i * 23) * 86_400_000), priorityId: pri[i % pri.length].id });
    }
    gifts.push({ campaignId: c.id, donorName: "Annual giving, campaign to date", amount: Math.max(0, Math.round(left)), kind: "CASH" as const, source: "Online", date: new Date(), priorityId: pri[pri.length - 1].id, giftCount: Math.round(sc.scale * 900) });
    await db.gift.createMany({ data: gifts });

    // CRM-style prospects so the AI strategist has real-looking data.
    const owners = Object.entries(ids[sc.slug]).filter(([u]) => sc.people.find((p) => p[1] === u)![4] >= 3).map(([, id]) => id);
    const crm = ["Raiser's Edge NXT", "Salesforce NPSP", "Bloomerang"][n];
    const prospects = [];
    for (let i = 0; i < sc.prospects; i++) {
      const lifetime = Math.round((r() ** 2.2) * 400_000 * sc.scale / 100) * 100;
      const largest = Math.round(lifetime * (0.2 + r() * 0.5) / 100) * 100;
      const years = Math.round(r() * 22);
      const screened = r() < 0.7;
      const capacity = screened ? Math.round((largest * (5 + r() * 40) + 25_000 * sc.scale) / 5000) * 5000 : null;
      const lastGiftDays = r() < 0.15 ? 900 + r() * 1200 : r() * 600;
      const stage = STAGES[Math.floor(r() * STAGES.length)];
      prospects.push({
        campaignId: c.id,
        name: `${FIRST[(i * 5 + n * 3) % FIRST.length]} ${LAST[(i * 7 + n) % LAST.length]}`,
        stage,
        ask: Math.max(5_000, Math.round(((capacity ?? largest * 10) * 0.5) / 5000) * 5000),
        lastContact: r() < 0.8 ? new Date(Date.now() - Math.round(r() * 200) * 86_400_000) : null,
        notes: "",
        priorityId: pri[i % pri.length].id,
        ownerId: r() < 0.75 ? owners[i % owners.length] : null,
        externalId: `${sc.slug.slice(0, 3).toUpperCase()}-${10_000 + i}`,
        crm,
        location: CITIES[Math.floor(r() * CITIES.length)],
        age: 35 + Math.round(r() * 50),
        capacity,
        lifetimeGiving: lifetime,
        largestGift: largest,
        lastGiftDate: lifetime ? new Date(Date.now() - lastGiftDays * 86_400_000) : null,
        firstGiftYear: years ? today.getUTCFullYear() - years - Math.round(r() * 4) : null,
        giftYears: years,
        eventsAttended: Math.round(r() * 8),
        alumni: r() < 0.6,
        volunteer: r() < 0.25,
        boardOrCommittee: r() < 0.12,
      });
    }
    await db.prospect.createMany({ data: prospects });
  }

  // Conversations across schools and with the demo organization.
  const L = ids["lakeshore-state"];
  const H = ids["hollins-ridge"];
  const M = ids["mesa-verde-ccf"];
  const at = (days: number, hour = 16) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days, hour));
  await db.meeting.createMany({
    data: [
      { requesterId: M.lortega, hostId: L.cmoreno, topic: "Planning a first campaign at a community college", message: "We're about to start our first campaign. I'd love 30 minutes on how you sized the goal and built the cabinet.", proposed: "Any weekday afternoon next week", minutes: 30, status: "ACCEPTED", scheduledAt: at(4), roomUrl: "https://meet.jit.si/TheComprehensiveCampaign-sample-planning", openToAll: true, reply: "Happy to. Bring your gift table draft." },
      { requesterId: H.sruiz, hostId: L.boduya, topic: "Getting first visits with alumni who never respond", message: "I'm three years in and my first-visit rate is low. How do you get the meeting?", proposed: "Tuesday or Thursday mornings", minutes: 30, status: "ACCEPTED", scheduledAt: at(8, 15), roomUrl: "https://meet.jit.si/TheComprehensiveCampaign-sample-firstvisits", openToAll: false },
      { requesterId: L.jcole, hostId: L.pdesai, topic: "Learning about gift planning as a career", message: "I'm new to advancement and curious about gift planning. Could we talk about how you got started?", proposed: "Whenever works for you", minutes: 15, status: "PENDING" },
      { requesterId: link.demoOfficerId, hostId: L.nfitch, topic: "Moving from major to principal gifts", message: "What should I be doing now to prepare for principal gifts work?", proposed: "Next Monday or Wednesday", minutes: 45, status: "PENDING" },
    ],
  });
  // Jobs posted by members (the daily feed adds the rest).
  await db.job.deleteMany({ where: { url: { contains: ".example.edu/careers/" } } });
  await db.job.createMany({
    data: [
      { url: "https://lakeshore.example.edu/careers/major-gifts-officer-health", title: "Major Gifts Officer, Health Sciences", employer: "Lakeshore State University", location: "Chicago, IL", area: "major", source: "Posted by a member", summary: "Carry a portfolio of 120 prospects for the new health sciences building. Three or more years of frontline fundraising.", postedById: L.halvarez, postedAt: new Date(Date.now() - 3 * 86_400_000) },
      { url: "https://lakeshore.example.edu/careers/prospect-research-analyst", title: "Prospect Research Analyst", employer: "Lakeshore State University", location: "Remote", area: "services", source: "Posted by a member", summary: "Wealth screening, profiles and pipeline analytics for a $250 million campaign.", postedById: L.eshaw, postedAt: new Date(Date.now() - 6 * 86_400_000) },
      { url: "https://hollinsridge.example.edu/careers/director-annual-giving", title: "Director of Annual Giving", employer: "Hollins Ridge College", location: "Lexington, VA", area: "annual", source: "Posted by a member", summary: "Lead annual giving, the giving day and the young alumni program.", postedById: H.mlyle, postedAt: new Date(Date.now() - 9 * 86_400_000) },
    ],
  });
  console.log(`Sample schools ready: ${SCHOOLS.map((s) => s.name).join(", ")}`);
}

/** Writes the reporting lines the org chart would infer (team lead, else the top), so the demo has them on file. */
export async function seedReportingLines(db: PrismaClient, orgId: string) {
  const ms = await db.membership.findMany({ where: { orgId }, include: { user: { select: { name: true } } } });
  const { roots } = buildChart(ms.map((m) => ({ id: m.id, userId: m.userId, name: m.user.name, title: m.title, team: m.team, tier: m.tier, staff: m.role !== "BOARD" && m.role !== "VOLUNTEER", reportsToId: m.reportsToId })));
  const walk = async (n: (typeof roots)[number]) => {
    for (const c of n.children) {
      await db.membership.update({ where: { id: c.p.id }, data: { reportsToId: n.p.id } });
      await walk(c);
    }
  };
  for (const r of roots) await walk(r);
}
