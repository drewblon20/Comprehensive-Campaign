"use server";

import { isAudience } from "@/lib/content";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { canManageTeam, isStaff } from "@/lib/permissions";
import { isTier, tierLevel } from "@/lib/hierarchy";
import { makesCycle } from "@/lib/orgchart";
import type { FormState } from "./actions";

const TIER = z.string().refine((v) => isTier(+v), "Choose a tier.");

function parse<T extends z.ZodTypeAny>(schema: T, fd: FormData): { data: z.infer<T> } | { error: string } {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  const r = schema.safeParse(obj);
  return r.success ? { data: r.data } : { error: r.error.issues[0]?.message ?? "Check the form and try again." };
}

export async function saveProfile(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(
    z.object({
      name: z.string().trim().min(1, "Your name is required.").max(120),
      title: z.string().trim().min(1, "Your job title is required.").max(120),
      team: z.string().trim().min(1, "Choose your team.").max(80),
      seniority: z.union([TIER, z.literal("")]),
      openToTalk: z.string().optional(),
      talkTopics: z.string().trim().max(300),
      talkMin: z.string().optional(),
      talkMax: z.string().optional(),
      yearsExperience: z
        .string()
        .trim()
        .refine((v) => v === "" || (/^\d{1,2}$/.test(v) && +v <= 60), "Years of experience should be a number from 0 to 60."),
      credentials: z.string().trim().max(120),
      bio: z.string().trim().max(1200),
      location: z.string().trim().max(80).default(""),
      education: z.string().trim().max(200).default(""),
      specialties: z.string().trim().max(200).default(""),
      languages: z.string().trim().max(120).default(""),
      highlights: z.string().trim().max(600).default(""),
      linkedinUrl: z.string().trim().max(200).refine((v) => v === "" || /^https:\/\/([a-z]+\.)?linkedin\.com\/\S+$/i.test(v), "LinkedIn should be a link like https://www.linkedin.com/in/your-name").default(""),
      mentorAvailable: z.string().optional(),
    }),
    fd,
  );
  if ("error" in r) return r;
  const d = r.data;
  if (isStaff(s.role) && !d.seniority) return { error: "Choose your seniority." };
  const lo = isTier(+(d.talkMin ?? 1)) ? +(d.talkMin ?? 1) : 1;
  const hi = isTier(+(d.talkMax ?? 8)) ? +(d.talkMax ?? 8) : 8;
  if (lo > hi) return { error: "In “who can request a conversation”, the lowest tier must be at or below the highest." };
  await db.$transaction([
    db.user.update({
      where: { id: s.user.id },
      data: { name: d.name, credentials: d.credentials, bio: d.bio, location: d.location, education: d.education, specialties: d.specialties, languages: d.languages, highlights: d.highlights, linkedinUrl: d.linkedinUrl, mentorAvailable: d.mentorAvailable === "on", yearsExperience: d.yearsExperience === "" ? null : +d.yearsExperience, openToTalk: d.openToTalk === "on", talkTopics: d.talkTopics, talkMinTier: lo, talkMaxTier: hi },
    }),
    db.membership.update({
      where: { userId_orgId: { userId: s.user.id, orgId: s.org.id } },
      data: { title: d.title, team: d.team, seniorityTier: d.seniority ? +d.seniority : null, profileDoneAt: new Date() },
    }),
  ]);
  revalidatePath("/", "layout");
  return { ok: "Profile saved." };
}

/** Admins approve the tier, which decides what someone can see. */
export async function setAccess(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(z.object({ id: z.string(), tier: TIER, team: z.string().trim().max(80), reportsTo: z.string().optional() }), fd);
  if ("error" in r) return r;
  const m = await db.membership.findFirst({ where: { id: r.data.id, orgId: s.org.id } });
  if (!m) return { error: "That person isn't on your team." };
  const tier = +r.data.tier;
  if (m.role === "OWNER" && tierLevel(tier) !== "EXECUTIVE") return { error: "The owner always has executive access (tier 7 or 8)." };
  let reportsToId: string | null | undefined = undefined;
  if (r.data.reportsTo !== undefined) {
    reportsToId = r.data.reportsTo || null;
    if (reportsToId) {
      const all = await db.membership.findMany({ where: { orgId: s.org.id }, select: { id: true, reportsToId: true, role: true } });
      const boss = all.find((x) => x.id === reportsToId);
      if (!boss || !isStaff(boss.role)) return { error: "Choose a staff member on your team as the manager." };
      if (makesCycle(all, m.id, reportsToId)) return { error: "That would make a loop: the manager already reports to this person." };
    }
  }
  await db.membership.update({ where: { id: m.id }, data: { tier, level: tierLevel(tier), team: r.data.team, ...(reportsToId !== undefined ? { reportsToId } : {}) } });
  revalidatePath("/team");
  return { ok: "Saved." };
}

/** Admins set who someone is as an asker: their learning track and practice allowance follow. */
export async function setAudience(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const a = String(fd.get("audience") ?? "");
  if (!isAudience(a)) return { error: "Choose who this person is." };
  const m = await db.membership.findFirst({ where: { id: String(fd.get("id") ?? ""), orgId: s.org.id } });
  if (!m) return { error: "That person isn't on your team." };
  await db.membership.update({ where: { id: m.id }, data: { audience: a } });
  revalidatePath("/team");
  return { ok: "Saved." };
}

export async function saveOrgPrefs(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(
    z.object({
      emailDomain: z
        .string()
        .trim()
        .toLowerCase()
        .max(200)
        .refine((v) => v === "" || v.split(",").every((d) => /^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d.trim())), "Enter domains like riverside.org, separated by commas."),
      rosterPublic: z.string().optional(),
    }),
    fd,
  );
  if ("error" in r) return r;
  await db.organization.update({
    where: { id: s.org.id },
    data: { emailDomain: r.data.emailDomain.split(",").map((d) => d.trim().replace(/^@/, "")).filter(Boolean).join(", "), rosterPublic: r.data.rosterPublic === "on" },
  });
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}
