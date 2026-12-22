"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { canReviewSims, EXPERT_CHECKS_ON } from "@/lib/review";
import { canManageTeam } from "@/lib/permissions";
import { videoPractice } from "@/lib/video-practice";
import type { QuizResult } from "./academy-actions";

/** Scores the knowledge check after an academy video, keeps the best result and marks the video watched. */
export async function submitVideoQuiz(no: number, answers: number[]): Promise<QuizResult> {
  const s = await requireSession();
  const v = videoPractice(no);
  const video = await db.videoTraining.findFirst({ where: { academyNo: no, published: true }, select: { id: true } });
  if (!v || !video) return { error: "Video not found." };
  if (answers.length !== v.questions.length || answers.some((a) => !Number.isInteger(a) || a < 0 || a > 3)) return { error: "Answer every question first." };
  const results = v.questions.map((q, i) => ({ correct: answers[i] === q.answer, answer: q.answer, why: q.why }));
  const score = results.filter((r) => r.correct).length;
  const key = { userId_academyNo: { userId: s.user.id, academyNo: no } };
  const prev = await db.videoCheck.findUnique({ where: key });
  if (!prev) await db.videoCheck.create({ data: { userId: s.user.id, academyNo: no, score, total: v.questions.length } });
  else if (prev.score < score) await db.videoCheck.update({ where: key, data: { score, total: v.questions.length } });
  await db.videoView.upsert({ where: { userId_videoId: { userId: s.user.id, videoId: video.id } }, create: { userId: s.user.id, videoId: video.id }, update: {} });
  revalidatePath(`/learn/videos/${video.id}`);
  return { score, total: v.questions.length, results };
}

/** The person asks an experienced colleague to score their meeting; this opens the transcript to reviewers. */
export async function askForReview(fd: FormData) {
  const s = await requireSession();
  if (!EXPERT_CHECKS_ON) return;
  const id = String(fd.get("id") ?? "");
  const undo = fd.get("undo") === "1";
  await db.simSession.updateMany({ where: { id, userId: s.user.id, endedAt: { not: null }, seat: "pro" }, data: { reviewAsked: undo ? null : new Date() } });
  revalidatePath(`/simulator/${id}`);
}

/** A reviewer's own score (0–100) for a shared meeting, with a short note. */
export async function reviewSim(fd: FormData) {
  const s = await requireSession();
  if (!canReviewSims(s)) return;
  const id = String(fd.get("id") ?? "");
  const score = Math.round(Number(fd.get("score")));
  const note = String(fd.get("note") ?? "").trim().slice(0, 1000);
  if (!Number.isFinite(score) || score < 0 || score > 100) return;
  const sim = await db.simSession.findFirst({ where: { id, reviewAsked: { not: null }, userId: { not: s.user.id }, ...(s.user.superAdmin ? {} : { orgId: s.org.id }) }, select: { id: true } });
  if (!sim) return;
  await db.simReview.upsert({ where: { simId_reviewerId: { simId: id, reviewerId: s.user.id } }, create: { simId: id, reviewerId: s.user.id, score, note }, update: { score, note } });
  revalidatePath(`/simulator/${id}`);
  revalidatePath("/team/reviews");
}

/** The day training began for this account: results before it are the baseline. Blank uses each person's first training activity. */
export async function setTrainingStart(fd: FormData) {
  const s = await requireSession();
  if (!canManageTeam(s.role)) return;
  const v = String(fd.get("start") ?? "").trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00:00Z") : null;
  if (d && (d.getTime() > Date.now() || d.getFullYear() < 2000)) return;
  await db.organization.update({ where: { id: s.org.id }, data: { trainingStart: d } });
  revalidatePath("/team/results");
}

/** Puts away the "Start here" checklist on Your week. */
export async function finishStart() {
  const s = await requireSession();
  await db.user.update({ where: { id: s.user.id }, data: { startDone: new Date() } });
  revalidatePath("/dashboard");
}
