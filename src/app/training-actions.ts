"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { refreshTrainings } from "@/lib/trainings";
import { AREAS, classifyArea } from "@/lib/training-feed";
import type { FormState } from "./actions";

const id = (fd: FormData, k = "id") => String(fd.get(k) ?? "");
const refresh = () => { revalidatePath("/admin/trainings"); revalidatePath("/live"); };
const AREA_NAMES = AREAS.map(([n]) => n) as string[];
const area = (v: unknown) => (AREA_NAMES.includes(String(v)) ? String(v) : "");

export async function checkSourcesNow(_: FormState): Promise<FormState> {
  const s = await requireSuperAdmin();
  const r = await refreshTrainings();
  await audit(s, "trainings.check", "", JSON.stringify(r));
  refresh();
  return { ok: `Checked ${r.checked} ${r.checked === 1 ? "source" : "sources"}: ${r.added} new ${r.added === 1 ? "training" : "trainings"} waiting for review${r.errors ? `, ${r.errors} could not be read (see the sources list)` : ""}.` };
}

export async function approveTraining(fd: FormData) { await decide(fd, "APPROVED"); }
export async function rejectTraining(fd: FormData) { await decide(fd, "REJECTED"); }

async function decide(fd: FormData, status: "APPROVED" | "REJECTED") {
  const s = await requireSuperAdmin();
  const t = await db.externalTraining.update({
    where: { id: id(fd) },
    data: { status, reviewedAt: new Date(), reviewedById: s.user.id, ...(fd.has("area") ? { area: area(fd.get("area")) } : {}) },
  });
  await audit(s, `trainings.${status.toLowerCase()}`, t.id, t.title);
  refresh();
}

export async function removeTraining(fd: FormData) {
  const s = await requireSuperAdmin();
  const t = await db.externalTraining.update({ where: { id: id(fd) }, data: { status: "REJECTED", reviewedAt: new Date(), reviewedById: s.user.id } });
  await audit(s, "trainings.remove", t.id, t.title);
  refresh();
}

const manual = z.object({
  title: z.string().trim().min(3, "Add the training's title.").max(200),
  host: z.string().trim().min(2, "Add who is hosting it.").max(120),
  url: z.string().trim().url("Add the link to the host's registration page."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Add the start time (Eastern)."),
  minutes: z.coerce.number().int().min(10).max(480).optional().or(z.literal("").transform(() => undefined)),
  description: z.string().trim().max(400).optional(),
});

/** Eastern wall-clock time to a UTC Date (handles daylight saving). */
function easternToUtc(date: string, time: string): Date {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asEastern = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"));
  return new Date(guess.getTime() + (guess.getTime() - asEastern));
}

export async function addTraining(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSuperAdmin();
  const p = manual.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const startsAt = easternToUtc(p.data.date, p.data.time);
  if (startsAt.getTime() < Date.now()) return { error: "That date has already passed." };
  const description = p.data.description ?? "";
  const t = await db.externalTraining.upsert({
    where: { url_startsAt: { url: p.data.url, startsAt } },
    create: { title: p.data.title, host: p.data.host, url: p.data.url, startsAt, durationMinutes: p.data.minutes ?? null, description, free: true, area: area(fd.get("area")) || classifyArea(`${p.data.title} ${description}`), status: "APPROVED", reviewedAt: new Date(), reviewedById: s.user.id },
    update: { status: "APPROVED", reviewedAt: new Date(), reviewedById: s.user.id },
  });
  await audit(s, "trainings.add", t.id, t.title);
  refresh();
  return { ok: "Added to the Live calendar for partner schools." };
}

export async function saveSource(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSuperAdmin();
  const p = z.object({ name: z.string().trim().min(2, "Name the source.").max(80), url: z.string().trim().url("Add the events page or .ics feed address.") }).safeParse({ name: fd.get("srcName"), url: fd.get("srcUrl") });
  if (!p.success) return { error: p.error.issues[0].message };
  if (await db.trainingSource.findUnique({ where: { url: p.data.url } })) return { error: "That address is already a source." };
  await db.trainingSource.create({ data: p.data });
  await audit(s, "trainings.source.add", "", p.data.url);
  refresh();
  return { ok: "Source added. It will be checked tomorrow morning, or now with “Check all sources now”." };
}

export async function toggleSource(fd: FormData) {
  await requireSuperAdmin();
  await db.trainingSource.update({ where: { id: id(fd) }, data: { active: fd.get("active") === "1" } });
  refresh();
}

export async function deleteSource(fd: FormData) {
  const s = await requireSuperAdmin();
  const src = await db.trainingSource.delete({ where: { id: id(fd) } });
  await audit(s, "trainings.source.remove", "", src.url);
  refresh();
}
