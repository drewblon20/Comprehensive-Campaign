"use server";

import { SITE_SECTIONS } from "@/lib/site";
import { resolvePhoto } from "@/lib/photos";
import { storiesFromForm } from "@/lib/stories";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFeature, requireSession, requireSuperAdmin } from "@/lib/auth";
import { platformOrg } from "@/lib/platform";
import { parseDateInput } from "@/lib/dates";
import { POST_KINDS } from "@/lib/format";
import { canEditCampaignData, canManageTeam } from "@/lib/permissions";
import { SLUG_RE } from "@/lib/slug";
import type { FormState } from "./actions";

const text = (max = 200) => z.string().trim().max(max);
const required = (label: string, max = 200) => z.string().trim().min(1, `${label} is required.`).max(max);
const httpsUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(500)
    .refine((s) => s === "" || /^https:\/\/[^\s]+$/i.test(s), `${label} must start with https://`);
const money = z
  .string()
  .transform((s) => s.replace(/[$,\s]/g, "") || "0")
  .pipe(z.coerce.number().min(0, "Amounts can't be negative.").max(1e12));

function parse<T extends z.ZodTypeAny>(schema: T, fd: FormData): { data: z.infer<T> } | { error: string } {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  const r = schema.safeParse(obj);
  return r.success ? { data: r.data } : { error: r.error.issues[0]?.message ?? "Check the form and try again." };
}

const done = (...paths: string[]) => {
  for (const p of paths) revalidatePath(p);
  revalidatePath("/feed");
  revalidatePath("/c/[slug]", "page");
};

// ---------- feed ----------

export async function postUpdate(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(z.object({ body: required("Your update", 4000) }), fd);
  if ("error" in r) return r;
  await db.post.create({
    data: { orgId: s.org.id, authorId: s.user.id, kind: "UPDATE", body: r.data.body, status: "PUBLISHED", publishedAt: new Date() },
  });
  done();
  return { ok: "Posted." };
}

export async function deleteUpdate(fd: FormData) {
  const s = await requireSession();
  const id = String(fd.get("id"));
  // Authors delete their own updates; staff can delete any.
  await db.post.deleteMany({
    where: { id, orgId: s.org.id, kind: "UPDATE", ...(canEditCampaignData(s.role) ? {} : { authorId: s.user.id }) },
  });
  done();
}

// ---------- news and publications ----------

export async function savePost(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canEditCampaignData);
  const r = parse(
    z.object({
      id: z.string().optional(),
      kind: z.enum(POST_KINDS),
      title: required("Title"),
      body: required("Text", 50_000),
      status: z.enum(["DRAFT", "PUBLISHED"]),
    }),
    fd,
  );
  if ("error" in r) return r;
  const { id, ...data } = r.data;
  if (id) {
    const old = await db.post.findFirst({ where: { id, orgId: s.org.id } });
    if (!old) return { error: "That post no longer exists." };
    await db.post.update({
      where: { id },
      data: { ...data, publishedAt: data.status === "PUBLISHED" ? old.publishedAt ?? new Date() : null },
    });
  } else {
    await db.post.create({
      data: { ...data, orgId: s.org.id, authorId: s.user.id, publishedAt: data.status === "PUBLISHED" ? new Date() : null },
    });
  }
  done("/feed");
  redirect("/feed");
}

export async function deletePost(fd: FormData) {
  const s = await requireSession(canEditCampaignData);
  await db.post.deleteMany({ where: { id: String(fd.get("id")), orgId: s.org.id } });
  done("/feed");
  redirect("/feed");
}

// ---------- podcast ----------

export async function saveEpisode(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("PODCAST", canEditCampaignData);
  const r = parse(
    z.object({
      id: z.string().optional(),
      number: z.coerce.number({ invalid_type_error: "Episode number must be a number." }).int().min(0).max(100_000),
      title: required("Title"),
      guest: text(200),
      status: z.enum(["PLANNED", "RECORDED", "PUBLISHED"]),
      releaseDate: z.string(),
      summary: text(10_000),
      ask: text(2000),
      priorityId: z.string().optional().default(""),
      audioUrl: httpsUrl("Audio link"),
    }),
    fd,
  );
  if ("error" in r) return r;
  const { id, releaseDate, priorityId, ...rest } = r.data;
  const date = releaseDate.trim() ? parseDateInput(releaseDate) : null;
  if (releaseDate.trim() && !date) return { error: "Release date must be a valid date." };
  if (rest.status === "PUBLISHED" && !rest.audioUrl) return { error: "Add a recording or an audio link before publishing." };
  const prio = priorityId ? await db.priority.findFirst({ where: { id: priorityId, campaign: { orgId: s.org.id } } }) : null;
  const data = { ...rest, releaseDate: date, priorityId: prio?.id ?? null };
  let epId = id;
  if (id) {
    const res = await db.episode.updateMany({ where: { id, orgId: s.org.id }, data });
    if (!res.count) return { error: "That episode no longer exists." };
  } else {
    epId = (await db.episode.create({ data: { ...data, orgId: s.org.id } })).id;
  }
  done("/podcast");
  redirect(id ? "/podcast" : `/podcast/${epId}?new=1`);
}

/** Called by the recorder after the audio file has been uploaded to storage. */
export async function attachAudio(episodeId: string, url: string, bytes: number): Promise<FormState> {
  const s = await requireFeature("PODCAST", canEditCampaignData);
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return { error: "Upload failed. Try again." };
  }
  if (!url.startsWith("https://") || !host.endsWith(".public.blob.vercel-storage.com")) return { error: "Upload failed. Try again." };
  const res = await db.episode.updateMany({
    where: { id: episodeId, orgId: s.org.id },
    data: { audioUrl: url, audioBytes: Math.max(0, Math.floor(bytes) || 0), status: "RECORDED" },
  });
  if (!res.count) return { error: "That episode no longer exists." };
  done("/podcast", `/podcast/${episodeId}`);
  return { ok: "Recording saved to this episode." };
}

export async function deleteEpisode(fd: FormData) {
  const s = await requireFeature("PODCAST", canEditCampaignData);
  await db.episode.deleteMany({ where: { id: String(fd.get("id")), orgId: s.org.id } });
  done("/podcast");
  redirect("/podcast");
}

// ---------- live events ----------

/** Only CC admins create live events; they belong to CC's own organization and show on every member's calendar. */
export async function saveEvent(_: FormState, fd: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const cc = await platformOrg();
  if (!cc) return { error: "Set up The Comprehensive Campaign's own organization first." };
  const r = parse(
    z.object({
      id: z.string().optional(),
      title: required("Title"),
      description: text(5000),
      startsAtISO: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Choose a date and time."),
      status: z.enum(["SCHEDULED", "LIVE", "REPLAY"]),
      access: z.enum(["PUBLIC", "TEAM"]),
      videoUrl: httpsUrl("Video link"),
      goal: money,
      raised: money,
      format: z.enum(["WEBINAR", "PANEL", "DISCUSSION", "WORKSHOP", "FIRESIDE", "OFFICE_HOURS"]),
      audience: text(400),
      presenters: text(2000),
      durationMinutes: z.coerce.number({ invalid_type_error: "Duration should be in minutes." }).int().min(5, "Duration should be at least 5 minutes.").max(1440),
      capacity: z.string().trim().refine((v) => v === "" || /^\d{1,6}$/.test(v), "Capacity should be a number."),
      registration: z.string().optional(),
      forLeadership: z.string().optional(),
    }),
    fd,
  );
  if ("error" in r) return r;
  const { id, startsAtISO, capacity, registration, forLeadership, ...rest } = r.data;
  const data = {
    ...rest,
    startsAt: new Date(startsAtISO),
    capacity: capacity ? +capacity : null,
    registration: registration === "on",
    forLeadership: forLeadership === "on",
  };
  if (id) {
    const res = await db.liveEvent.updateMany({ where: { id }, data });
    if (!res.count) return { error: "That event no longer exists." };
  } else {
    await db.liveEvent.create({ data: { ...data, orgId: cc.id } });
  }
  done("/live");
  redirect("/live");
}

export async function deleteEvent(fd: FormData) {
  await requireSuperAdmin();
  await db.liveEvent.deleteMany({ where: { id: String(fd.get("id")) } });
  done("/live");
  redirect("/live");
}

// ---------- training ----------

export async function saveCourse(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canEditCampaignData);
  const r = parse(z.object({ id: z.string().optional(), title: required("Course title"), description: text(4000) }), fd);
  if ("error" in r) return r;
  const { id, ...data } = r.data;
  let courseId = id;
  if (id) {
    const res = await db.course.updateMany({ where: { id, orgId: s.org.id }, data });
    if (!res.count) return { error: "That course no longer exists." };
  } else {
    const count = await db.course.count({ where: { orgId: s.org.id } });
    courseId = (await db.course.create({ data: { ...data, orgId: s.org.id, sort: count } })).id;
  }
  revalidatePath("/training");
  redirect(`/training/${courseId}`);
}

export async function deleteCourse(fd: FormData) {
  const s = await requireSession(canEditCampaignData);
  await db.course.deleteMany({ where: { id: String(fd.get("id")), orgId: s.org.id } });
  revalidatePath("/training");
  redirect("/training");
}

export async function saveLesson(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canEditCampaignData);
  const r = parse(
    z.object({ courseId: z.string(), id: z.string().optional(), title: required("Lesson title"), body: text(20_000), videoUrl: httpsUrl("Video link") }),
    fd,
  );
  if ("error" in r) return r;
  const { courseId, id, ...data } = r.data;
  const course = await db.course.findFirst({ where: { id: courseId, orgId: s.org.id }, include: { _count: { select: { lessons: true } } } });
  if (!course) return { error: "That course no longer exists." };
  if (id) {
    await db.lesson.updateMany({ where: { id, courseId }, data });
  } else {
    await db.lesson.create({ data: { ...data, courseId, sort: course._count.lessons } });
  }
  revalidatePath(`/training/${courseId}`);
  revalidatePath("/training");
  return { ok: id ? "Lesson saved." : "Lesson added." };
}

export async function deleteLesson(fd: FormData) {
  const s = await requireSession(canEditCampaignData);
  const id = String(fd.get("id"));
  const lesson = await db.lesson.findFirst({ where: { id, course: { orgId: s.org.id } } });
  if (lesson) await db.lesson.delete({ where: { id } });
  revalidatePath("/training");
  if (lesson) revalidatePath(`/training/${lesson.courseId}`);
}

export async function toggleLesson(fd: FormData) {
  const s = await requireSession();
  const lessonId = String(fd.get("lessonId"));
  const lesson = await db.lesson.findFirst({ where: { id: lessonId, course: { orgId: s.org.id } } });
  if (!lesson) return;
  const key = { userId_lessonId: { userId: s.user.id, lessonId } };
  if (await db.lessonCompletion.findUnique({ where: key })) await db.lessonCompletion.delete({ where: key });
  else await db.lessonCompletion.create({ data: { userId: s.user.id, lessonId } });
  revalidatePath(`/training/${lesson.courseId}`);
  revalidatePath("/training");
}

// ---------- public page ----------

export async function savePublicPage(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(z.object({ slug: z.string().trim().toLowerCase(), tagline: text(240), giveUrl: text(500), caseStatement: text(4000) }), fd);
  if ("error" in r) return r;
  if (!SLUG_RE.test(r.data.slug)) return { error: "Use 3 to 48 lowercase letters, numbers and dashes for the web address." };
  if (r.data.giveUrl && !/^https:\/\/\S+$/i.test(r.data.giveUrl)) return { error: "The giving page link must start with https://" };
  const taken = await db.organization.findFirst({ where: { slug: r.data.slug, NOT: { id: s.org.id } } });
  if (taken) return { error: "That web address is taken. Try another." };
  const siteHidden = SITE_SECTIONS.map(([k]) => k).filter((k) => fd.get(`show_${k}`) !== "on");
  await db.organization.update({ where: { id: s.org.id }, data: { slug: r.data.slug, tagline: r.data.tagline, giveUrl: r.data.giveUrl, caseStatement: r.data.caseStatement, siteHidden } });
  revalidatePath("/", "layout");
  return { ok: "Public page updated." };
}

/** What the practice development officer knows ("Switch seats" in the simulator): the case for support and talking points. Private to the team. */
export async function saveOfficerKnowledge(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(z.object({ caseStatement: text(4000), talkingPoints: text(3000), strategyNotes: text(10000) }), fd);
  if ("error" in r) return r;
  await db.organization.update({ where: { id: s.org.id }, data: { caseStatement: r.data.caseStatement, talkingPoints: r.data.talkingPoints, ...(fd.has("strategyNotes") ? { strategyNotes: r.data.strategyNotes } : {}) } });
  revalidatePath("/settings");
  revalidatePath("/simulator");
  revalidatePath("/strategist");
  return { ok: "Saved. The officer and strategist will use this from now on." };
}

/** Private talking points for the practice development officer ("Switch seats" in the simulator). Never shown on the public page. */
export async function saveTalkingPoints(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(z.object({ talkingPoints: text(3000) }), fd);
  if ("error" in r) return r;
  await db.organization.update({ where: { id: s.org.id }, data: { talkingPoints: r.data.talkingPoints } });
  revalidatePath("/simulator");
  return { ok: "Talking points saved." };
}

/** Hero photo and impact stories for the public page. */
export async function savePageStories(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const choice = String(fd.get("heroPhoto") ?? "");
  const own = String(fd.get("heroUrl") ?? "").trim();
  const heroPhoto = choice === "own" ? own : choice;
  const heroCredit = String(fd.get("heroCredit") ?? "").trim().slice(0, 160);
  if (heroPhoto && !resolvePhoto(heroPhoto, heroCredit)) return { error: "Use a photo from the library, or a link to your own image that starts with https:// and ends in .jpg, .png or .webp." };
  if (choice === "own" && own && !heroCredit) return { error: "Add a photo credit for your own image (the photographer, or your organization if you own it)." };
  const stories = storiesFromForm(fd);
  for (const x of stories) if (x.photo && !resolvePhoto(x.photo)) return { error: `The photo for "${x.title || "a story"}" isn't one from the library.` };
  await db.organization.update({ where: { id: s.org.id }, data: { heroPhoto, heroCredit: choice === "own" ? heroCredit : "", impactStories: stories } });
  revalidatePath("/", "layout");
  return { ok: stories.length ? `Saved. ${stories.length} ${stories.length === 1 ? "story is" : "stories are"} on your page.` : "Saved." };
}

// ---------- podcast requests ----------

/** Organizations ask CC to approve their own podcast. */
export async function requestPodcast(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const note = String(fd.get("note") ?? "").trim().slice(0, 600);
  await db.organization.update({ where: { id: s.org.id }, data: { podcastRequestedAt: new Date(), podcastRequestNote: note } });
  revalidatePath("/podcast");
  return { ok: "Request sent. The Comprehensive Campaign team will review it." };
}
