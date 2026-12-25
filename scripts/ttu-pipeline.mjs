// Turns on the donor pipeline for the Texas Tech demo organization and adds sample donors whose
// history spans two former gift officers, so the handoff brief and the strategist's onboarding
// briefing have something to show. Runs once: it does nothing if the demo already has donors,
// so donors edited in the app, or the pipeline turned off later by an admin, are left alone.
// All donors, officers and foundations here are fictional.
import { PrismaClient } from "@prisma/client";

const ORG = process.env.TTU_DEMO_ORG || "Texas Tech University (demo)";
const d = (s) => new Date(s + "T00:00:00Z");
const RACHEL = "Rachel Morgan (former officer)";
const KEVIN = "Kevin Walsh (former officer)";

const DONORS = [
  {
    name: "Eleanor Whitfield", stage: "CULTIVATING", ask: 250000, location: "Dallas, TX", age: 71, alumni: false, lifetimeGiving: 48000, largestGift: 10000, firstGiftYear: 2012, giftYears: 11, interests: "engineering, scholarships, her late husband's class",
    reports: [
      [RACHEL, "2022-04-12", "VISIT", "First visit at her home in Dallas. Her late husband was a 1972 mechanical engineering graduate; she wants to honor him. Loves hearing from students.", "Invite her to the engineering scholarship luncheon"],
      [RACHEL, "2022-10-07", "EVENT", "Attended the engineering scholarship luncheon and sat with two scholarship recipients. Very moved; asked how an endowed scholarship works.", "Send a one-page overview of endowed scholarships"],
      [KEVIN, "2024-03-19", "VISIT", "Reintroduced myself after Rachel left. Discussed a $250,000 endowed scholarship in her husband's name, paid over five years. She wants to see a draft gift agreement and meet the engineering dean first.", "Send a draft gift agreement and set up a campus visit with the dean"],
      [KEVIN, "2024-09-02", "CALL", "She asked again about the draft agreement; I said it was with the gift office. Still keen. Prefers phone calls to email.", "Follow up with the gift office on the draft agreement"],
    ],
  },
  {
    name: "Robert Lang", stage: "ASKED", ask: 500000, location: "Austin, TX", age: 58, alumni: true, lifetimeGiving: 120000, largestGift: 50000, firstGiftYear: 2008, giftYears: 15, interests: "Honors College, undergraduate research, technology entrepreneurship",
    reports: [
      [RACHEL, "2023-02-28", "VISIT", "Lunch in Austin. Founded and sold a software company; credits an undergraduate research project for his start. Interested in Honors College research funding.", "Arrange a meeting with the Honors College dean"],
      [KEVIN, "2025-05-14", "VISIT", "Met with the Honors College dean on campus. He responded well to an undergraduate research fund for first-year students.", "Prepare a proposal for an undergraduate research fund"],
      [KEVIN, "2025-09-22", "EMAIL", "Sent the $500,000 proposal for the Lang Undergraduate Research Fund, five-year pledge. He said he would review it with his financial advisor by the end of the year.", "Check in after the new year; he prefers email and dislikes surprise visits"],
    ],
  },
  {
    name: "Thomas Brennan", stage: "ASK_READY", ask: 100000, location: "Lubbock, TX", age: 64, alumni: true, lifetimeGiving: 35000, largestGift: 5000, firstGiftYear: 2001, giftYears: 22, interests: "athletics, Red Raider Club, baseball",
    reports: [
      [RACHEL, "2022-08-30", "EVENT", "Season-ticket holder and longtime Red Raider Club member. Talked at the baseball reception about a lead gift toward player development.", "Coordinate with the Red Raider Club on his interests"],
      [KEVIN, "2024-11-08", "VISIT", "Toured the baseball facilities with the coaching staff. Asked what a $100,000 gift would accomplish; Red Raider Club staff are aligned on the ask.", "Make the $100,000 ask with Red Raider Club staff in the spring"],
      [KEVIN, "2025-06-10", "CALL", "He mentioned he hadn't received an impact report for his last gift. I apologized and promised one. The ask was postponed until after the report.", "Send the impact report on his last gift, then schedule the ask"],
    ],
  },
  {
    name: "Carol Bishop", stage: "CULTIVATING", ask: 75000, location: "Midland, TX", age: 78, alumni: true, lifetimeGiving: 22000, largestGift: 2500, firstGiftYear: 1995, giftYears: 25, interests: "music, School of Music, planned giving",
    reports: [
      [RACHEL, "2023-06-15", "VISIT", "Retired music teacher and alumna. Said she has included Texas Tech in her will but hasn't told anyone the details.", "Refer to the gift planning team about documenting her bequest and the Matador Society"],
      [KEVIN, "2025-01-20", "CALL", "Gift planning hasn't reached her yet. She would like to support music education students. She enjoys the spring concert invitations.", "Introduce her to the gift planning team and invite her to the spring concert"],
    ],
  },
  {
    name: "West Plains Family Foundation", stage: "CULTIVATING", ask: 150000, location: "Amarillo, TX", age: null, alumni: false, lifetimeGiving: 60000, largestGift: 30000, firstGiftYear: 2018, giftYears: 5, interests: "first-generation students, scholarships, rural communities",
    reports: [
      [RACHEL, "2022-11-03", "MEETING", "Met the foundation's executive director. They fund first-generation students from rural West Texas counties. Renewed a $30,000 grant.", "Send the year-end report on the scholars they fund"],
      [KEVIN, "2025-04-29", "EMAIL", "The executive director said the board will consider a larger multi-year grant. Their letter of inquiry deadline is March 1.", "Draft a letter of inquiry for a $150,000 three-year grant before March 1"],
    ],
  },
  {
    name: "Diane Mercer", stage: "IDENTIFIED", ask: 50000, location: "Fort Worth, TX", age: 49, alumni: true, lifetimeGiving: 4500, largestGift: 1000, firstGiftYear: 2015, giftYears: 8, interests: "agricultural sciences, ranching, young alumni",
    reports: [
      [KEVIN, "2025-08-16", "EVENT", "Met at the Fort Worth alumni event. Runs a family ranching business; agricultural sciences alumna. Interested in student internships in ranch management.", "Schedule a discovery visit"],
    ],
  },
];

const db = new PrismaClient();
const org = await db.organization.findFirst({ where: { name: ORG }, select: { id: true, features: true } });
if (!org) { console.log("TTU pipeline: demo organization not found."); await db.$disconnect(); process.exit(0); }
const campaign = await db.campaign.findUnique({ where: { orgId: org.id }, select: { id: true } })
  ?? await db.campaign.create({ data: { orgId: org.id, name: "ON&ON (demo)", goal: 0, startDate: d("2020-09-01"), endDate: d("2028-12-31") }, select: { id: true } });
if (await db.prospect.count({ where: { campaignId: campaign.id } })) { console.log("TTU pipeline: demo already has donors; nothing changed."); await db.$disconnect(); process.exit(0); }

const owner = await db.membership.findFirst({ where: { orgId: org.id, role: "OWNER" }, orderBy: { createdAt: "asc" }, select: { userId: true, user: { select: { name: true } } } });
if (!org.features.includes("PIPELINE")) await db.organization.update({ where: { id: org.id }, data: { features: { set: [...org.features, "PIPELINE"] } } });

const handed = d("2025-12-01");
for (const x of DONORS) {
  const last = x.reports.map((r) => d(r[1])).sort((a, b) => b - a)[0];
  const p = await db.prospect.create({
    data: {
      campaignId: campaign.id, ownerId: owner?.userId ?? null, name: x.name, stage: x.stage, ask: x.ask, location: x.location, age: x.age, alumni: x.alumni,
      lifetimeGiving: x.lifetimeGiving, largestGift: x.largestGift, firstGiftYear: x.firstGiftYear, giftYears: x.giftYears, interests: x.interests, lastContact: last,
    },
    select: { id: true },
  });
  await db.contactReport.createMany({
    data: [
      ...x.reports.map(([who, date, kind, summary, nextStep]) => ({ prospectId: p.id, authorId: null, authorName: who, date: d(date), kind: kind === "MEETING" ? "VISIT" : kind, summary, nextStep })),
      ...(owner ? [{ prospectId: p.id, authorId: null, authorName: "Advancement services", date: handed, kind: "HANDOFF", summary: `Relationship handed from Kevin Walsh to ${owner.user.name} after Kevin left.`, nextStep: "" }] : []),
    ],
  });
}
console.log(`TTU pipeline: turned on, ${DONORS.length} sample donors added.`);
await db.$disconnect();
