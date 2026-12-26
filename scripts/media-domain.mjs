// Points saved video, cover and audio addresses at the current video storage address (R2_PUBLIC_URL).
// Files keep their paths; only the address in front changes. Safe to run on every deploy, and it
// switches back the same way if R2_PUBLIC_URL is set back to the old address.
import { PrismaClient } from "@prisma/client";

const KNOWN = ["https://pub-d165b3cbd8ff44239ae0d1b99557eec8.r2.dev", "https://media.thecomprehensivecampaign.com"];
const now = (process.env.R2_PUBLIC_URL ?? "").replace(/\/$/, "");
const COLUMNS = [["VideoTraining", "url"], ["VideoTraining", "cover"], ["Lesson", "videoUrl"], ["Episode", "audioUrl"], ["LiveEvent", "videoUrl"], ["Story", "imageUrl"], ["Share", "imageUrl"], ["User", "photoUrl"]];

if (!now.startsWith("https://") || !KNOWN.includes(now)) {
  console.log("Media addresses: R2_PUBLIC_URL isn't one of the known addresses; nothing changed.");
} else {
  const db = new PrismaClient();
  let total = 0;
  for (const old of KNOWN.filter((k) => k !== now)) {
    for (const [table, col] of COLUMNS) {
      total += await db.$executeRawUnsafe(`UPDATE "${table}" SET "${col}" = $2 || substr("${col}", length($1) + 1) WHERE "${col}" LIKE $1 || '/%'`, old, now);
    }
  }
  console.log(`Media addresses: ${total} updated to ${now}.`);
  await db.$disconnect();
}
