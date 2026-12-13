// Keeps the CC Academy video series in the platform library in step with
// src/data/academy-videos.json on every deploy. A finished video (one with captions)
// gets a hidden library entry with its title, description, captions and chapters.
// It goes live when a CC admin uploads the video file on Admin › Video library.
// The video address and the shown/hidden choice are never changed here.
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const list = JSON.parse(readFileSync(new URL("../src/data/academy-videos.json", import.meta.url), "utf8"));
const db = new PrismaClient();
const cc = await db.organization.findFirst({ where: { isPlatform: true }, select: { id: true } });
let added = 0, updated = 0;
if (cc) {
  for (const v of list.filter((x) => x.captions)) {
    const data = { title: `${v.no}. ${v.title}`, description: v.description, minutes: v.minutes, category: v.category, captions: v.captions, chapters: v.chapters, sort: v.no, presenter: "" };
    const row = await db.videoTraining.findUnique({ where: { academyNo: v.no }, select: { id: true } });
    if (row) { await db.videoTraining.update({ where: { id: row.id }, data }); updated++; }
    else { await db.videoTraining.create({ data: { ...data, academyNo: v.no, orgId: cc.id, url: "", published: false } }); added++; }
  }
}
await db.$disconnect();
console.log(cc ? `CC Academy videos: ${added} added, ${updated} updated.` : "CC Academy videos: no platform organization yet.");
