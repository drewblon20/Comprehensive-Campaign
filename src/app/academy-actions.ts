"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { ACADEMY_SORT, type Question } from "@/lib/academy";
import { moduleOn } from "@/lib/content-server";

export type QuizResult = { error?: string; score?: number; total?: number; results?: { correct: boolean; answer: number; why: string }[] };

/** Scores a lesson's knowledge check, keeps the best result and marks the lesson complete. */
export async function submitQuiz(lessonId: string, answers: number[]): Promise<QuizResult> {
  const s = await requireFeature("ACADEMY");
  const lesson = await db.lesson.findFirst({ where: { id: lessonId, course: { sort: { gte: ACADEMY_SORT }, org: { isPlatform: true } } }, include: { course: { select: { sort: true } } } });
  if (!lesson || !moduleOn(s.org.content, lesson.course.sort - ACADEMY_SORT)) return { error: "Lesson not found." };
  const qs = (lesson.questions ?? []) as Question[];
  if (answers.length !== qs.length || answers.some((a) => !Number.isInteger(a) || a < 0 || a > 3)) return { error: "Answer every question first." };
  const results = qs.map((q, i) => ({ correct: answers[i] === q.answer, answer: q.answer, why: q.why }));
  const score = results.filter((r) => r.correct).length;
  const key = { userId_lessonId: { userId: s.user.id, lessonId } };
  const prev = await db.lessonCompletion.findUnique({ where: key });
  if (!prev) await db.lessonCompletion.create({ data: { userId: s.user.id, lessonId, score, total: qs.length } });
  else if ((prev.score ?? -1) < score) await db.lessonCompletion.update({ where: key, data: { score, total: qs.length } });
  revalidatePath("/learn");
  return { score, total: qs.length, results };
}
