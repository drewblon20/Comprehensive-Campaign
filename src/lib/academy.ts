import "server-only";
import { createHash } from "node:crypto";
import { db } from "./db";
import m1 from "../../prisma/academy/module-01.json";
import m2 from "../../prisma/academy/module-02.json";
import m3 from "../../prisma/academy/module-03.json";
import m4 from "../../prisma/academy/module-04.json";
import m5 from "../../prisma/academy/module-05.json";
import m6 from "../../prisma/academy/module-06.json";
import m7 from "../../prisma/academy/module-07.json";
import m8 from "../../prisma/academy/module-08.json";
import m9 from "../../prisma/academy/module-09.json";
import m10 from "../../prisma/academy/module-10.json";
import m11 from "../../prisma/academy/module-11.json";
import m12 from "../../prisma/academy/module-12.json";
import m13 from "../../prisma/academy/module-13.json";
import m14 from "../../prisma/academy/module-14.json";
import m15 from "../../prisma/academy/module-15.json";
import m16 from "../../prisma/academy/module-16.json";
import m17 from "../../prisma/academy/module-17.json";
import m18 from "../../prisma/academy/module-18.json";
import m19 from "../../prisma/academy/module-19.json";
import m20 from "../../prisma/academy/module-20.json";
import m21 from "../../prisma/academy/module-21.json";
import m22 from "../../prisma/academy/module-22.json";
import m23 from "../../prisma/academy/module-23.json";
import m24 from "../../prisma/academy/module-24.json";
import m25 from "../../prisma/academy/module-25.json";
import m26 from "../../prisma/academy/module-26.json";
import m27 from "../../prisma/academy/module-27.json";
import m28 from "../../prisma/academy/module-28.json";
import m29 from "../../prisma/academy/module-29.json";
import m30 from "../../prisma/academy/module-30.json";
import m31 from "../../prisma/academy/module-31.json";
import m32 from "../../prisma/academy/module-32.json";
import m33 from "../../prisma/academy/module-33.json";
import m34 from "../../prisma/academy/module-34.json";

export type Question = { q: string; choices: string[]; answer: number; why: string };
type ModuleFile = { number: number; title: string; description: string; lessons: { title: string; minutes: string | number; body: string; takeaways: string[]; script: string; questions: Question[] }[] };

export const MODULES = [m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13, m14, m15, m16, m17, m18, m19, m20, m21, m22, m23, m24, m25, m26, m27, m28, m29, m30, m31, m32, m33, m34] as unknown as ModuleFile[];
export const ACADEMY_LESSONS = MODULES.reduce((n, m) => n + m.lessons.length, 0);
/** Changes whenever any module file changes, so edited lessons and questions reach the database. */
export const ACADEMY_HASH = createHash("sha256").update(JSON.stringify(MODULES)).digest("hex").slice(0, 16);
const HASH_KEY = "academy-content-hash";
let syncedHash: string | null = null;
/** Academy courses are the platform organization's courses sorted from 1000. */
export const ACADEMY_SORT = 1000;

/**
 * Makes sure the CC Academy exists in the platform organization. Runs on the
 * first visit to /learn after a deploy (and from the seed), so the program
 * reaches production without a manual step. Lesson text is refreshed from the
 * files when they change; completions are kept.
 */
export async function ensureAcademy(): Promise<string | null> {
  const org = await db.organization.findFirst({ where: { isPlatform: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!org) return null;
  if (syncedHash === ACADEMY_HASH) return org.id;
  const have = await db.lesson.count({ where: { course: { orgId: org.id, sort: { gte: ACADEMY_SORT } } } });
  const stored = await db.setting.findUnique({ where: { key: HASH_KEY } });
  if (have === ACADEMY_LESSONS && stored?.value === ACADEMY_HASH) {
    syncedHash = ACADEMY_HASH;
    return org.id;
  }
  await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(424242)`;
      for (const m of MODULES) {
        const sort = ACADEMY_SORT + m.number;
        const existing = await tx.course.findFirst({ where: { orgId: org.id, sort } });
        const course = existing
          ? await tx.course.update({ where: { id: existing.id }, data: { title: m.title, description: m.description } })
          : await tx.course.create({ data: { orgId: org.id, sort, title: m.title, description: m.description } });
        for (const [i, l] of m.lessons.entries()) {
          const data = { title: l.title, body: l.body, minutes: Number(l.minutes) || 8, takeaways: l.takeaways, script: l.script, questions: l.questions, sort: i };
          const found = await tx.lesson.findFirst({ where: { courseId: course.id, sort: i }, select: { id: true } });
          if (found) await tx.lesson.update({ where: { id: found.id }, data });
          else await tx.lesson.create({ data: { ...data, courseId: course.id } });
        }
      }
      await tx.setting.upsert({ where: { key: HASH_KEY }, create: { key: HASH_KEY, value: ACADEMY_HASH }, update: { value: ACADEMY_HASH } });
    },
    { timeout: 60_000 },
  );
  return org.id;
}
