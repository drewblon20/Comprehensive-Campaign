// Demo data: a sample organization with a $5M campaign.
// Log in with demo@example.org and the password printed at the end.
// Running it again replaces the demo organization; nothing else is touched.
import { PrismaClient, type Stage } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedSchools } from "./seed-schools";

const db = new PrismaClient();
const DEMO_EMAIL = "demo@example.org";
const DEMO_PASSWORD = "campaign-demo-2026";
const d = (s: string) => new Date(s + "T00:00:00Z");
const DEMO_STAFF = ["officer@example.org", "associate@example.org"];

async function main() {
  const old = await db.user.findUnique({ where: { email: DEMO_EMAIL }, include: { memberships: true } });
  if (old) {
    for (const m of old.memberships) await db.organization.delete({ where: { id: m.orgId } });
    await db.user.deleteMany({ where: { email: { in: [DEMO_EMAIL, "board@example.org", ...DEMO_STAFF] } } });
  }

  const org = await db.organization.create({
    data: { name: "Riverside Community Foundation", plan: "PRO", slug: "riverside-demo", tagline: "A new learning center and scholarships for the next generation of Riverside students.", emailDomain: "example.org", rosterPublic: true, features: ["PIPELINE", "GIFTS", "LIVE", "ACADEMY", "TRAINING", "NEWS", "COMMUNITY", "LEADERSHIP", "JOBS", "STRATEGIST", "SIMULATOR"] },
  });
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const owner = await db.user.create({ data: { email: DEMO_EMAIL, name: "Demo Director", passwordHash: hash, yearsExperience: 18, credentials: "CFRE, MBA", bio: "Leads Riverside's first comprehensive campaign. Previously led major gifts at a regional university." } });
  const board = await db.user.create({ data: { email: "board@example.org", name: "Demo Board Chair", passwordHash: hash, yearsExperience: 9, bio: "Chairs the campaign cabinet." } });
  const officer = await db.user.create({ data: { email: DEMO_STAFF[0], name: "Jordan Ellis", passwordHash: hash, yearsExperience: 7, credentials: "CFRE", bio: "Carries a portfolio of 80 major-gift prospects." } });
  const associate = await db.user.create({ data: { email: DEMO_STAFF[1], name: "Sam Ortiz", passwordHash: hash, yearsExperience: 2, bio: "Runs giving day and the monthly giving circle." } });
  const done = new Date();
  await db.membership.createMany({
    data: [
      { userId: owner.id, orgId: org.id, role: "OWNER", title: "Vice President for Advancement", team: "Leadership", seniorityTier: 8, tier: 8, level: "EXECUTIVE", profileDoneAt: done },
      { userId: board.id, orgId: org.id, role: "BOARD", title: "Board Chair", team: "Board", level: "OFFICER", profileDoneAt: done },
      { userId: officer.id, orgId: org.id, role: "STAFF", title: "Senior Major Gifts Officer", team: "Major Gifts", seniorityTier: 3, tier: 3, level: "OFFICER", profileDoneAt: done },
      { userId: associate.id, orgId: org.id, role: "STAFF", title: "Annual Giving Coordinator", team: "Annual Giving", seniorityTier: 2, tier: 2, level: "ASSOCIATE", profileDoneAt: done },
    ],
  });
  // Thirty days of sample time so the Leadership and CC admin pages have something to show.
  const usage: { userId: string; orgId: string; day: Date; section: string; seconds: number }[] = [];
  const people: [string, string[], number][] = [[owner.id, ["dashboard", "pipeline", "leadership", "feed"], 1], [officer.id, ["pipeline", "community", "feed", "training"], 1.4], [associate.id, ["gifts", "live", "community", "training"], 0.8], [board.id, ["dashboard", "live"], 0.3]];
  for (let i = 0; i < 30; i++) {
    const day = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - i));
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
    for (const [userId, secs, f] of people)
      secs.forEach((section, k) => usage.push({ userId, orgId: org.id, day, section, seconds: Math.round((((i * 7 + k * 13) % 9) + 3) * 300 * f / (k + 1)) }));
  }
  await db.usage.createMany({ data: usage });

  const c = await db.campaign.create({
    data: { orgId: org.id, name: "The Comprehensive Campaign", goal: 5_000_000, startDate: d("2025-07-01"), endDate: d("2028-06-30") },
  });
  const pr = async (name: string, goal: number, sort: number) => (await db.priority.create({ data: { campaignId: c.id, name, goal, sort } })).id;
  const P = {
    annual: await pr("Annual fund", 750_000, 0),
    capital: await pr("Capital: the Learning Center", 2_250_000, 1),
    endow: await pr("Scholarship endowment", 1_500_000, 2),
    planned: await pr("Planned giving", 500_000, 3),
  };

  type G = [string, number, "CASH" | "PLEDGE", keyof typeof P, string, string, number?];
  const gifts: G[] = [
    ["Margaret and Tom Ellison", 750000, "PLEDGE", "capital", "Direct ask", "2025-09-14"],
    ["Hartwell Family Foundation", 400000, "PLEDGE", "endow", "Direct ask", "2025-11-02"],
    ["Dr. Anita Rao", 250000, "CASH", "endow", "Podcast", "2026-03-10"],
    ["Okafor Family", 225000, "PLEDGE", "capital", "Direct ask", "2026-01-20"],
    ["Lindqvist Trust", 200000, "PLEDGE", "planned", "Direct ask", "2026-02-11"],
    ["James Whitaker", 120000, "CASH", "capital", "Event", "2026-04-18"],
    ["Chen and Park Family", 100000, "PLEDGE", "capital", "Podcast", "2026-05-03"],
    ["Delgado Builders", 100000, "CASH", "capital", "Direct ask", "2026-06-22"],
    ["Ruth Morrison", 60000, "CASH", "endow", "Podcast", "2026-06-02"],
    ["Abernathy Family", 50000, "CASH", "annual", "Event", "2026-04-18"],
    ["Sunil and Meera Patel", 50000, "PLEDGE", "endow", "Direct ask", "2026-07-15"],
    ["Kathleen Sullivan", 30000, "CASH", "annual", "Livestream", "2026-10-21"],
    ["Linh Nguyen", 25000, "CASH", "annual", "Podcast", "2026-05-20"],
    ["Brooks Hardware", 25000, "CASH", "capital", "Event", "2026-04-18"],
    ["Eva Fischer", 25000, "PLEDGE", "planned", "Direct ask", "2026-08-30"],
    ["David Kim", 15000, "CASH", "annual", "Podcast", "2026-09-09"],
    ["Rosa Rivera", 15000, "CASH", "annual", "Livestream", "2026-10-21"],
    ["Walter Hollis", 12500, "CASH", "annual", "Direct ask", "2026-11-12"],
    ["Giving Day 2026", 186000, "CASH", "annual", "Giving day", "2026-10-21", 412],
    ["Monthly giving circle, to date", 49700, "CASH", "annual", "Monthly circle", "2026-12-01", 138],
    ["Online gifts, July 2025 to date", 98000, "CASH", "annual", "Online", "2026-12-01", 1020],
  ];
  await db.gift.createMany({
    data: gifts.map(([donorName, amount, kind, p, source, date, giftCount]) => ({
      campaignId: c.id, donorName, amount, kind, priorityId: P[p], source, date: d(date), giftCount: giftCount ?? 1,
    })),
  });

  type R = [string, Stage, number, keyof typeof P, "owner" | "board" | "officer" | null, string, string];
  const prospects: R[] = [
    ["Beatrice Lowell", "CULTIVATING", 400000, "capital", "owner", "2026-10-28", "Toured the site in October. Interested in naming the reading room."],
    ["Ramirez Family Fund", "ASK_READY", 200000, "endow", "officer", "2026-11-19", "Proposal drafted. Ask meeting to schedule in December."],
    ["Thomas Achebe", "ASKED", 100000, "capital", "owner", "2026-11-30", "Asked on Nov 30. Reviewing with his advisor."],
    ["Greenleaf Partners", "CULTIVATING", 100000, "capital", "officer", "2026-08-02", "Corporate gift. Needs a sponsorship package."],
    ["Helen Ostrowski", "IDENTIFIED", 100000, "planned", null, "2026-06-15", "Annual donor for 22 years. Good bequest prospect."],
    ["Marcus and Joy Bell", "ASK_READY", 50000, "annual", "board", "2026-11-05", "Heard podcast episode 2. Want to fund a scholarship year."],
    ["Sato Family", "CULTIVATING", 50000, "endow", "officer", "2026-05-01", "Went quiet after the spring gala."],
    ["Priya Raman", "ASKED", 25000, "annual", "board", "2026-11-22", "Asked at the giving day reception."],
    ["Westbrook Credit Union", "IDENTIFIED", 25000, "capital", null, "2026-07-30", ""],
    ["Owen Fairchild", "CULTIVATING", 100000, "endow", "board", "2026-10-10", "Scholarship alum. Possible podcast guest."],
  ];
  // Giving summaries as they'd arrive from a CRM export, for the AI strategist.
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  const crm = (externalId: string, location: string, age: number, capacity: number | null, lifetimeGiving: number, largestGift: number, lastGiftDays: number | null, giftYears: number, eventsAttended: number, alumni: boolean, volunteer: boolean, boardOrCommittee: boolean) =>
    ({ externalId, crm: "Bloomerang", location, age, capacity, lifetimeGiving, largestGift, lastGiftDate: lastGiftDays == null ? null : ago(lastGiftDays), firstGiftYear: giftYears ? new Date().getUTCFullYear() - giftYears : null, giftYears, eventsAttended, alumni, volunteer, boardOrCommittee });
  const CRM: Record<string, ReturnType<typeof crm>> = {
    "Beatrice Lowell": crm("RV-1001", "Riverside, CA", 71, 1_500_000, 86_000, 25_000, 40, 16, 6, false, true, false),
    "Ramirez Family Fund": crm("RV-1002", "Riverside, CA", 58, 500_000, 42_000, 15_000, 120, 9, 3, false, false, true),
    "Thomas Achebe": crm("RV-1003", "Corona, CA", 63, 250_000, 18_500, 10_000, 200, 7, 2, true, false, false),
    "Greenleaf Partners": crm("RV-1004", "Ontario, CA", 0, 250_000, 12_000, 5_000, 330, 3, 1, false, false, false),
    "Helen Ostrowski": crm("RV-1005", "Riverside, CA", 79, null, 33_000, 2_500, 25, 22, 4, false, true, false),
    "Marcus and Joy Bell": crm("RV-1006", "Moreno Valley, CA", 46, 100_000, 9_000, 5_000, 60, 5, 5, true, false, false),
    "Sato Family": crm("RV-1007", "Irvine, CA", 52, 400_000, 21_000, 10_000, 610, 4, 1, false, false, false),
    "Priya Raman": crm("RV-1008", "Riverside, CA", 39, 50_000, 6_200, 2_500, 14, 6, 4, true, true, false),
    "Westbrook Credit Union": crm("RV-1009", "Riverside, CA", 0, 75_000, 7_500, 2_500, 400, 3, 2, false, false, false),
    "Owen Fairchild": crm("RV-1010", "Pasadena, CA", 44, 300_000, 4_000, 1_000, 900, 4, 1, true, false, false),
  };
  for (const v of Object.values(CRM)) if (!v.age) (v as { age: number | null }).age = null;
  await db.prospect.createMany({
    data: prospects.map(([name, stage, ask, p, who, last, notes]) => ({
      campaignId: c.id, name, stage, ask, priorityId: P[p], ownerId: who ? { owner: owner.id, board: board.id, officer: officer.id }[who] : null, lastContact: d(last), notes,
      ...CRM[name],
    })),
  });

  const days = (n: number) => new Date(Date.now() - n * 86_400_000);
  await db.post.createMany({
    data: [
      { orgId: org.id, authorId: owner.id, kind: "NEWS", title: "We passed $2.5 million", status: "PUBLISHED", publishedAt: days(21), body: "Thanks to more than 1,500 donors, the Comprehensive Campaign has passed the halfway mark ahead of schedule.\n\nThe Learning Center is now 60% funded, and the scholarship endowment will award its first full scholarships next fall. Every gift, from $10 a month to our lead pledge, got us here.\n\nThe next milestone is $3 million by spring." },
      { orgId: org.id, authorId: owner.id, kind: "STORY", title: "A scholarship that changed one student's path", status: "PUBLISHED", publishedAt: days(40), body: "When Maya enrolled, she was working two jobs and taking one class a term. A scholarship let her study full time.\n\nShe graduates this spring and has already been hired as a lab technician. The scholarship endowment will make stories like hers possible every year, permanently." },
      { orgId: org.id, authorId: owner.id, kind: "PUBLICATION", title: "Case for support: the Comprehensive Campaign", status: "PUBLISHED", publishedAt: days(120), body: "Riverside's waitlist for tutoring has grown to 180 students, and our building dates from 1962.\n\nThe campaign will build a Learning Center that doubles tutoring space, endow scholarships for students who need them most, and strengthen the annual fund that keeps every program running." },
      { orgId: org.id, authorId: owner.id, kind: "INSIGHT", title: "Podcast listeners give more", status: "PUBLISHED", publishedAt: days(12), body: "Donors who heard an episode before their ask gave an average of twice as much as other donors at the same level.\n\nWe will end every episode with one clear ask and send the episode link before major-gift meetings." },
      { orgId: org.id, authorId: owner.id, kind: "STRATEGY", title: "Closing the $100K gap", status: "DRAFT", body: "We still need five gifts of $100,000. Plan: qualify ten more prospects at this level by March, prioritise board introductions, and invite each to the hard-hat tour." },
      { orgId: org.id, authorId: board.id, kind: "UPDATE", status: "PUBLISHED", publishedAt: days(1), body: "Great lunch with the Ramirez family today. They're excited about the scholarship endowment and want to see the proposal next week." },
      { orgId: org.id, authorId: owner.id, kind: "UPDATE", status: "PUBLISHED", publishedAt: days(3), body: "Reminder: hard-hat tour invitations go out Friday. Send me any names you'd like added." },
    ],
  });
  await db.episode.createMany({
    data: [
      { orgId: org.id, number: 1, title: "Why this campaign, why now", guest: "Our executive director", status: "PUBLISHED", releaseDate: d("2026-02-03"), priorityId: P.capital, ask: "Join the founding donors of the Learning Center.", summary: "Why Riverside needs a new Learning Center, and what the campaign will make possible." },
      { orgId: org.id, number: 2, title: "A scholarship that changed my path", guest: "A scholarship alum", status: "PUBLISHED", releaseDate: d("2026-03-03"), priorityId: P.endow, ask: "Fund a student for one year: $5,000.", summary: "A graduate on what a scholarship meant for her family." },
      { orgId: org.id, number: 3, title: "Building the Learning Center", guest: "The project architect", status: "RECORDED", releaseDate: d("2026-12-15"), priorityId: P.capital, ask: "Name a room or a bench." },
      { orgId: org.id, number: 4, title: "Giving that outlives us", guest: "A planned giving advisor", status: "PLANNED", releaseDate: d("2027-01-12"), priorityId: P.planned, ask: "Request our guide to including Riverside in your will." },
    ],
  });
  await db.liveEvent.createMany({
    data: [
      { orgId: org.id, title: "Hard-hat tour of the Learning Center", startsAt: new Date(Date.now() + 18 * 86_400_000), status: "SCHEDULED", access: "PUBLIC", goal: 50000, raised: 12500, description: "Walk the site with the architect and see where your gift goes." },
      { orgId: org.id, title: "Donor briefing: year two results", startsAt: new Date(Date.now() + 45 * 86_400_000), status: "SCHEDULED", access: "TEAM", description: "For the board and campaign cabinet." },
      { orgId: org.id, title: "Giving Day 2026 kickoff", startsAt: d("2026-10-21"), status: "REPLAY", access: "PUBLIC", goal: 150000, raised: 186000 },
    ],
  });
  const course = async (title: string, description: string, lessons: [string, string][], doneCount: number) => {
    const c = await db.course.create({ data: { orgId: org.id, title, description } });
    for (let i = 0; i < lessons.length; i++) {
      const l = await db.lesson.create({ data: { courseId: c.id, title: lessons[i][0], body: lessons[i][1], sort: i } });
      if (i < doneCount) await db.lessonCompletion.create({ data: { userId: owner.id, lessonId: l.id } });
    }
  };
  await course("Making your first ask", "Five short lessons for board members and volunteers.", [
    ["Why people give", "People give to people they trust, for a cause they can picture. Your job is to help them picture it."],
    ["Listening before asking", "Ask about their connection to Riverside before you talk about the campaign."],
    ["Naming a specific amount", "Name a specific amount tied to something real: a scholarship year, a room, a semester of tutoring."],
    ["Handling \"I need to think about it\"", "Thank them, agree on when you'll follow up, and send the case for support that day."],
    ["Following up and saying thank you", "Thank within 48 hours, by phone if you can."],
  ], 3);
  await course("Talking about planned giving", "How to raise bequests and other legacy gifts with confidence.", [
    ["Bequests in plain words", "A bequest is a gift in a will. Anyone can make one, at any amount."],
    ["Starting the conversation", "Ask: have you ever thought about including Riverside in your plans?"],
    ["When to bring in an advisor", "Bring in the planned giving advisor once a donor asks about specifics."],
  ], 1);

  await db.user.update({ where: { id: owner.id }, data: { openToTalk: true, talkTopics: "Running a first comprehensive campaign, community foundations" } });
  await seedPlatform(org.id);
  await seedSchools(db, hash, { demoOrgId: org.id, demoOwnerId: owner.id, demoOfficerId: officer.id });
  console.log(`Demo ready. Log in as ${DEMO_EMAIL} (owner) or board@example.org (board member), password: ${DEMO_PASSWORD}`);
}

/** The Comprehensive Campaign's own organization: the CC podcast, CC live events
 * (one a leadership briefing) and a sample private group. Created once; never replaced. */
async function seedPlatform(demoOrgId: string) {
  let cc = await db.organization.findFirst({ where: { isPlatform: true } });
  if (!cc) {
    cc = await db.organization.create({ data: { name: "The Comprehensive Campaign", slug: "cc", plan: "CAMPAIGN", isPlatform: true, tagline: "Inside the biggest gifts and campaigns." } });
    const soon = (n: number, h = 17) => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + n, h));
    await db.episode.createMany({
      data: [
        { orgId: cc.id, number: 1, title: "Inside a $1 billion campaign", guest: "A university chief advancement officer", status: "PUBLISHED", releaseDate: d("2026-10-06"), summary: "How a public university planned the quiet phase, built its gift table and recruited a campaign cabinet.", ask: "Share one lesson from your own quiet phase in Community." },
        { orgId: cc.id, number: 2, title: "The first $10 million gift", guest: "A principal gifts officer", status: "PUBLISHED", releaseDate: d("2026-11-03"), summary: "Five years of cultivation, three proposals and the conversation that closed the gift.", ask: "Bring one principal-gift prospect to the next live briefing." },
        { orgId: cc.id, number: 3, title: "Planned giving in a campaign", guest: "A planned giving director", status: "PUBLISHED", releaseDate: d("2026-12-01"), summary: "Counting bequests honestly and asking for them early.", ask: "Add a bequest question to your next ten visits." },
      ],
    });
    await db.liveEvent.createMany({
      data: [
        { orgId: cc.id, title: "Leadership briefing: reading your campaign at the halfway mark", startsAt: soon(9), access: "PUBLIC", format: "FIRESIDE", forLeadership: true, durationMinutes: 45, capacity: 150, audience: "Vice presidents, chief development officers and executive directors running a campaign.", presenters: "The Comprehensive Campaign team, hosts\nA retired vice president for advancement, guest", description: "When the campaign is half raised and half the time is gone, which numbers matter? A candid conversation about pace, gift tables and when to adjust the goal. Questions welcome throughout." },
        { orgId: cc.id, title: "Workshop: building a gift table that holds up", startsAt: soon(16), access: "PUBLIC", format: "WORKSHOP", durationMinutes: 75, capacity: 100, audience: "Campaign directors and major gift officers.", presenters: "The Comprehensive Campaign team, hosts", description: "Bring your campaign goal. We'll build a gift table together, test it against your pipeline and leave with the gaps named." },
        { orgId: cc.id, title: "Open discussion: giving day results", startsAt: soon(23), access: "PUBLIC", format: "DISCUSSION", durationMinutes: 60, audience: "Annual giving and digital fundraising staff.", presenters: "The Comprehensive Campaign team, moderator", description: "Share what worked and what didn't on your giving day. Everyone talks; nobody presents slides." },
      ],
    });
  }
  if (!(await db.campaign.findUnique({ where: { orgId: cc.id } })))
    await db.campaign.create({ data: { orgId: cc.id, name: "The Comprehensive Campaign", goal: 0, startDate: d("2026-07-01"), endDate: d("2027-06-30") } });
  const big12 = await db.cohort.upsert({
    where: { slug: "big-12-advancement" },
    create: { name: "Big 12 advancement", slug: "big-12-advancement", description: "A private group for advancement teams at Big 12 universities." },
    update: {},
  });
  await db.cohortOrg.upsert({ where: { cohortId_orgId: { cohortId: big12.id, orgId: demoOrgId } }, create: { cohortId: big12.id, orgId: demoOrgId }, update: {} });

  // A CC super admin, only when SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD are set.
  const email = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPERADMIN_PASSWORD;
  if (email && password && password.length >= 12) {
    const passwordHash = await bcrypt.hash(password, 12);
    const u = await db.user.upsert({ where: { email }, create: { email, name: "CC Admin", passwordHash, isSuperAdmin: true }, update: { passwordHash, isSuperAdmin: true } });
    await db.membership.upsert({
      where: { userId_orgId: { userId: u.id, orgId: cc.id } },
      create: { userId: u.id, orgId: cc.id, role: "OWNER", level: "EXECUTIVE", tier: 8, team: "Leadership", title: "Administrator" },
      update: {},
    });
    console.log(`Super admin ready: ${email}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
