// A training-only sample organization: the base package (Your week, Learn, Network,
// Live and meetings, Team, Settings) with no donor data. Sign in as
// training@example.org with the demo password. Only created if it does not exist yet;
// seedReadiness then adds lessons, practice meetings and assignments.
import type { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PACKAGES } from "../src/lib/features";
import { seedReportingLines } from "./seed-schools";

export const TRAINING_SLUG = "northbridge-training";
const DOMAIN = "northbridge.example.org";
const PASSWORD = "campaign-demo-2026";

type Person = [name: string, email: string, title: string, team: string, tier: number, role: Role, years: number, location: string, talk?: string];

const PEOPLE: Person[] = [
  ["Jordan Avery", "training@example.org", "Vice President for Advancement", "Leadership", 8, "OWNER", 21, "Minneapolis, MN", "Building a team, coaching new fundraisers"],
  ["Renee Calloway", `rcalloway@${DOMAIN}`, "Director of Development", "Leadership", 6, "ADMIN", 14, "Minneapolis, MN", "Moving annual donors to major gifts"],
  ["Jordan Wells", `jwells@${DOMAIN}`, "Gift Planning Officer", "Gift Planning", 4, "STAFF", 9, "St. Paul, MN", "Bequest conversations"],
  ["Marcus Lee", `mlee@${DOMAIN}`, "Major Gifts Officer", "Major Gifts", 3, "STAFF", 4, "Minneapolis, MN"],
  ["Sofia Alvarez", `salvarez@${DOMAIN}`, "Associate Director, Annual Giving", "Annual Giving", 3, "STAFF", 5, "Duluth, MN"],
  ["Priya Nair", `pnair@${DOMAIN}`, "Donor Relations Manager", "Donor Relations and Stewardship", 3, "STAFF", 6, "Minneapolis, MN"],
  ["Daniel Okafor", `dokafor@${DOMAIN}`, "Development Associate", "Major Gifts", 2, "STAFF", 1, "Minneapolis, MN"],
  ["Hannah Pierce", `hpierce@${DOMAIN}`, "Development Coordinator", "Advancement Services", 1, "STAFF", 2, "Bloomington, MN"],
];

export async function seedTraining(db: PrismaClient) {
  const existing = await db.organization.findUnique({ where: { slug: TRAINING_SLUG }, select: { id: true, campaign: { select: { id: true } } } });
  if (existing) {
    if (!existing.campaign) await db.campaign.create({ data: { orgId: existing.id, name: "Northbridge", goal: 1_000_000, startDate: new Date("2026-07-01T00:00:00Z"), endDate: new Date("2029-06-30T00:00:00Z") } });
    return;
  }
  if (await db.user.findUnique({ where: { email: PEOPLE[0][1] } })) return; // never take over an existing account
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const org = await db.organization.create({
    data: {
      name: "Northbridge Community Foundation",
      slug: TRAINING_SLUG,
      plan: "STARTER",
      features: [...PACKAGES.TRAINING.features],
      tagline: "Training and readiness for the Northbridge advancement team.",
      emailDomain: DOMAIN,
      rosterPublic: true,
      createdAt: new Date(Date.now() - 90 * 86_400_000),
    },
  });
  // Every organization has a campaign record; a training organization simply never uses it.
  await db.campaign.create({ data: { orgId: org.id, name: "Northbridge", goal: 1_000_000, startDate: new Date("2026-07-01T00:00:00Z"), endDate: new Date("2029-06-30T00:00:00Z") } });
  const today = new Date();
  for (const [name, email, title, team, tier, role, years, location, talk] of PEOPLE) {
    const u = await db.user.create({
      data: { email, name, passwordHash, yearsExperience: years, location, bio: `${title} at Northbridge Community Foundation.`, openToTalk: !!talk, talkTopics: talk ?? "", createdAt: new Date(Date.now() - 90 * 86_400_000) },
    });
    const level = tier >= 7 ? "EXECUTIVE" : tier >= 5 ? "DIRECTOR" : tier === 2 ? "ASSOCIATE" : "OFFICER";
    await db.membership.create({ data: { userId: u.id, orgId: org.id, role, title, team, tier, seniorityTier: tier, level, profileDoneAt: today } });
  }
  await seedReportingLines(db, org.id);
  console.log("Training sample organization created: sign in as training@example.org");
}
