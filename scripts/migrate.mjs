// Applies database migrations. A database first created with `prisma db push`
// (before migrations existed) is marked as already having the initial
// migration, then the newer migrations are applied.
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const BASELINE = "20261205000000_init";
const run = (cmd) => execSync(cmd, { stdio: "inherit" });

const db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL });
const [{ migrations, tables }] = await db.$queryRaw`
  SELECT to_regclass('public."_prisma_migrations"')::text AS migrations,
         to_regclass('public."Organization"')::text AS tables`;
await db.$disconnect();

if (!migrations && tables) {
  console.log("Existing database without migration history: marking the initial migration as applied.");
  run(`npx prisma migrate resolve --applied ${BASELINE}`);
}
run("npx prisma migrate deploy");

// Set SEED_DEMO=true for one build to (re)create the demo organization.
if (process.env.SEED_DEMO === "true") run("npm run db:seed");

// Set SEED_READINESS=true for one build to add sample readiness activity to the
// demo organization and sample schools (only where none exists yet).
if (process.env.SEED_READINESS === "true") run("npx tsx --conditions=react-server prisma/seed-readiness.ts");

// Hand-checked free live trainings: new ones go to the CC admin review queue.
run("node scripts/import-trainings.mjs");

// CC Academy video series: finished videos get a hidden entry, ready for their file.
run("node scripts/import-academy.mjs");

// Sample team courses for the Texas Tech demo organization (added once, never overwritten).
run("node scripts/import-demo-courses.mjs");
// The Texas Tech demo's donor pipeline and sample donors with past officers (added once).
run("node scripts/ttu-pipeline.mjs");
// Saved video and cover addresses follow the video storage address (R2_PUBLIC_URL).
run("node scripts/media-domain.mjs");
// One-time: clear test practice sessions from the Texas Tech demo (only those before 28 Dec 2026).
run("node scripts/ttu-demo-reset.mjs");
// One-time: set up the Ohio State, Fisher College of Business organization (removed after it runs).
run("node scripts/osu-setup.mjs");
// Screen reading (Raven-2, no callouts) on the video personas, so shared screens are seen.
run("node scripts/tavus-perception.mjs");
