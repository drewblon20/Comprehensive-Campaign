"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { isPublicHttps } from "@/lib/og";
import { jobArea } from "@/lib/jobs";
import type { FormState } from "./actions";

/** Organization admins (and CC admins) post their own openings. */
export async function postJob(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("JOBS");
  if (!canManageTeam(s.role) && !s.user.superAdmin) return { error: "Only your organization's admins can post openings." };
  const r = z
    .object({
      title: z.string().trim().min(3, "Add the job title.").max(200),
      url: z.string().trim().refine(isPublicHttps, "Add the https:// link where people apply."),
      location: z.string().trim().max(80),
      summary: z.string().trim().max(280),
    })
    .safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form." };
  if (await db.job.findUnique({ where: { url: r.data.url } })) return { error: "That opening is already on the board." };
  const recent = await db.job.count({ where: { postedById: s.user.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (recent >= 10) return { error: "You've posted 10 openings today. Try again tomorrow." };
  await db.job.create({ data: { ...r.data, employer: s.org.name, area: jobArea(r.data.title), source: "Posted by a member", postedById: s.user.id, postedAt: new Date() } });
  revalidatePath("/jobs");
  return { ok: "Posted. Openings stay up for 60 days." };
}

export async function deleteJob(fd: FormData) {
  const s = await requireFeature("JOBS");
  const id = String(fd.get("id") ?? "");
  await db.job.deleteMany({ where: { id, ...(s.user.superAdmin ? {} : { postedById: s.user.id }) } });
  revalidatePath("/jobs");
}
