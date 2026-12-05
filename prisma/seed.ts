// Demo data: a sample organization with a $5M campaign.
// Log in with demo@example.org and the password printed at the end.
// Running it again replaces the demo organization; nothing else is touched.
import { PrismaClient, type Stage } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();
const DEMO_EMAIL = "demo@example.org";
const DEMO_PASSWORD = "campaign-demo-2026";
const d = (s: string) => new Date(s + "T00:00:00Z");

async function main() {
  const old = await db.user.findUnique({ where: { email: DEMO_EMAIL }, include: { memberships: true } });
  if (old) {
    for (const m of old.memberships) await db.organization.delete({ where: { id: m.orgId } });
    await db.user.deleteMany({ where: { email: { in: [DEMO_EMAIL, "board@example.org"] } } });
  }

  const org = await db.organization.create({ data: { name: "Riverside Community Foundation", plan: "PRO" } });
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const owner = await db.user.create({ data: { email: DEMO_EMAIL, name: "Demo Director", passwordHash: hash } });
  const board = await db.user.create({ data: { email: "board@example.org", name: "Demo Board Chair", passwordHash: hash } });
  await db.membership.createMany({
    data: [
      { userId: owner.id, orgId: org.id, role: "OWNER" },
      { userId: board.id, orgId: org.id, role: "BOARD" },
    ],
  });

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

  type R = [string, Stage, number, keyof typeof P, "owner" | "board" | null, string, string];
  const prospects: R[] = [
    ["Beatrice Lowell", "CULTIVATING", 400000, "capital", "owner", "2026-10-28", "Toured the site in October. Interested in naming the reading room."],
    ["Ramirez Family Fund", "ASK_READY", 200000, "endow", "board", "2026-11-19", "Proposal drafted. Ask meeting to schedule in December."],
    ["Thomas Achebe", "ASKED", 100000, "capital", "owner", "2026-11-30", "Asked on Nov 30. Reviewing with his advisor."],
    ["Greenleaf Partners", "CULTIVATING", 100000, "capital", null, "2026-08-02", "Corporate gift. Needs a sponsorship package."],
    ["Helen Ostrowski", "IDENTIFIED", 100000, "planned", null, "2026-06-15", "Annual donor for 22 years. Good bequest prospect."],
    ["Marcus and Joy Bell", "ASK_READY", 50000, "annual", "board", "2026-11-05", "Heard podcast episode 2. Want to fund a scholarship year."],
    ["Sato Family", "CULTIVATING", 50000, "endow", null, "2026-09-01", ""],
    ["Priya Raman", "ASKED", 25000, "annual", "board", "2026-11-22", "Asked at the giving day reception."],
    ["Westbrook Credit Union", "IDENTIFIED", 25000, "capital", null, "2026-07-30", ""],
    ["Owen Fairchild", "CULTIVATING", 100000, "endow", "board", "2026-10-10", "Scholarship alum. Possible podcast guest."],
  ];
  await db.prospect.createMany({
    data: prospects.map(([name, stage, ask, p, who, last, notes]) => ({
      campaignId: c.id, name, stage, ask, priorityId: P[p], ownerId: who === "owner" ? owner.id : who === "board" ? board.id : null, lastContact: d(last), notes,
    })),
  });

  console.log(`Demo ready. Log in as ${DEMO_EMAIL} (owner) or board@example.org (board member), password: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
