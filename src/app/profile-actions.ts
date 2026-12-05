"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { canManageTeam, isStaff } from "@/lib/permissions";
import { isTier, tierLevel } from "@/lib/hierarchy";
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
      yearsExperience: z
        .string()
        .trim()
        .refine((v) => v === "" || (/^\d{1,2}$/.test(v) && +v <= 60), "Years of experience should be a number from 0 to 60."),
      credentials: z.string().trim().max(120),
      bio: z.string().trim().max(1200),
    }),
    fd,
  );
  if ("error" in r) return r;
  const d = r.data;
  if (isStaff(s.role) && !d.seniority) return { error: "Choose your seniority." };
  await db.$transaction([
    db.user.update({
      where: { id: s.user.id },
      data: { name: d.name, credentials: d.credentials, bio: d.bio, yearsExperience: d.yearsExperience === "" ? null : +d.yearsExperience, openToTalk: d.openToTalk === "on", talkTopics: d.talkTopics },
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
  const r = parse(z.object({ id: z.string(), tier: TIER, team: z.string().trim().max(80) }), fd);
  if ("error" in r) return r;
  const m = await db.membership.findFirst({ where: { id: r.data.id, orgId: s.org.id } });
  if (!m) return { error: "That person isn't on your team." };
  const tier = +r.data.tier;
  if (m.role === "OWNER" && tierLevel(tier) !== "EXECUTIVE") return { error: "The owner always has executive access (tier 7 or 8)." };
  await db.membership.update({ where: { id: m.id }, data: { tier, level: tierLevel(tier), team: r.data.team } });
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
