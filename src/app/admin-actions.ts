"use server";

import { removeDocsOf } from "@/lib/strategist-docs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ccAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { newToken, requireSuperAdmin, sha256 } from "@/lib/auth";
import { tierLevel } from "@/lib/hierarchy";
import { FEATURE_KEYS, PACKAGES, type PackageKey } from "@/lib/features";
import { setPausedFeatures } from "@/lib/settings";
import { contentDiff } from "@/lib/content";
import { CATALOG } from "@/lib/content-server";
import { slugify } from "@/lib/slug";
import type { FormState } from "./actions";

const id = (fd: FormData, k = "id") => String(fd.get(k) ?? "");
const refresh = () => revalidatePath("/", "layout");

export async function setFeatures(_: FormState, fd: FormData): Promise<FormState> {
  const sa = await requireSuperAdmin();
  const features = FEATURE_KEYS.filter((f) => fd.get("f_" + f) === "on");
  const plan = z.enum(["STARTER", "PRO", "CAMPAIGN"]).safeParse(fd.get("plan"));
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org) return { error: "Organization not found." };
  await ccAudit(sa.user.id, org.id, "cc.features", features.join(", "));
  await db.organization.update({
    where: { id: org.id },
    data: {
      features,
      ...(plan.success ? { plan: plan.data } : {}),
      // Turning the podcast on answers any pending request.
      ...(features.includes("PODCAST") ? { podcastRequestedAt: null } : {}),
    },
  });
  refresh();
  return { ok: "Saved. Changes apply on their next page view." };
}

/** Switches learning content on or off for one organization. Only differences from the defaults are stored. */
export async function setContent(_: FormState, fd: FormData): Promise<FormState> {
  const sa = await requireSuperAdmin();
  const org = await db.organization.findUnique({ where: { id: id(fd) }, select: { id: true, isPlatform: true } });
  if (!org) return { error: "Organization not found." };
  if (org.isPlatform) return { error: "The CC organization always sees all content." };
  const want = new Set(CATALOG.filter((c) => fd.get("c_" + c.key) === "on").map((c) => c.key));
  await db.organization.update({ where: { id: org.id }, data: contentDiff(want, CATALOG) });
  await ccAudit(sa.user.id, id(fd), "cc.content");
  refresh();
  return { ok: `Saved: ${want.size} of ${CATALOG.length} items on. Changes apply on their next page view.` };
}

/** Applies a package in one click. Extras such as an approved podcast or video donor are kept. */
export async function setPackage(fd: FormData): Promise<void> {
  const sa = await requireSuperAdmin();
  const key = String(fd.get("pkg")) as PackageKey;
  if (!(key in PACKAGES)) return;
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org) return;
  const keep = org.features.filter((f) => f === "PODCAST" || f === "SIMULATOR_VIDEO");
  await db.organization.update({ where: { id: org.id }, data: { features: Array.from(new Set([...PACKAGES[key].features, ...keep])) } });
  await ccAudit(sa.user.id, id(fd), "cc.package");
  refresh();
}

/** Pauses sections for every organization. Their data is kept. */
export async function setPaused(_: FormState, fd: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const paused = FEATURE_KEYS.filter((f) => fd.get("p_" + f) === "on");
  await setPausedFeatures(paused);
  refresh();
  return { ok: paused.length ? `Paused for everyone: ${paused.length} ${paused.length === 1 ? "section" : "sections"}. Data is kept.` : "Nothing is paused." };
}

export async function setSuspended(fd: FormData) {
  const sa = await requireSuperAdmin();
  const suspend = fd.get("suspend") === "1";
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org || org.isPlatform) return;
  await db.organization.update({ where: { id: org.id }, data: { suspendedAt: suspend ? new Date() : null } });
  await ccAudit(sa.user.id, org.id, "cc.suspend", suspend ? "Suspended" : "Restored");
  refresh();
}

export async function decidePodcast(fd: FormData) {
  await requireSuperAdmin();
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org) return;
  const approve = fd.get("approve") === "1";
  await db.organization.update({
    where: { id: org.id },
    data: { podcastRequestedAt: null, ...(approve ? { features: Array.from(new Set([...org.features, "PODCAST"])) } : {}) },
  });
  refresh();
}

export async function setSuperAdmin(fd: FormData) {
  const s = await requireSuperAdmin();
  const userId = id(fd);
  if (userId === s.user.id) return; // can't remove yourself
  await db.user.update({ where: { id: userId }, data: { isSuperAdmin: fd.get("on") === "1" } });
  const target = await db.user.findUnique({ where: { id: userId }, include: { memberships: { take: 1, select: { orgId: true } } } });
  await ccAudit(s.user.id, target?.memberships[0]?.orgId ?? null, "cc.superadmin", `${target?.name ?? userId}: ${fd.get("on") === "1" ? "given" : "removed"}`);
  refresh();
}

export async function saveCohort(_: FormState, fd: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const r = z
    .object({ id: z.string().optional(), name: z.string().trim().min(2, "Give the group a name.").max(80), description: z.string().trim().max(400) })
    .safeParse({ id: fd.get("id") || undefined, name: fd.get("name"), description: fd.get("description") ?? "" });
  if (!r.success) return { error: r.error.issues[0].message };
  if (r.data.id) {
    await db.cohort.update({ where: { id: r.data.id }, data: { name: r.data.name, description: r.data.description } });
    refresh();
    return { ok: "Saved." };
  }
  let slug = slugify(r.data.name) || "group";
  if (await db.cohort.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const c = await db.cohort.create({ data: { name: r.data.name, description: r.data.description, slug } });
  refresh();
  redirect(`/admin/groups/${c.id}`);
}

export async function deleteCohort(fd: FormData) {
  await requireSuperAdmin();
  await db.cohort.deleteMany({ where: { id: id(fd) } });
  refresh();
  redirect("/admin/groups");
}

export async function setCohortOrg(fd: FormData) {
  await requireSuperAdmin();
  const cohortId = id(fd, "cohortId");
  const orgId = id(fd, "orgId");
  if (fd.get("on") === "1") {
    await db.cohortOrg.upsert({ where: { cohortId_orgId: { cohortId, orgId } }, create: { cohortId, orgId }, update: {} });
  } else {
    await db.cohortOrg.deleteMany({ where: { cohortId, orgId } });
  }
  refresh();
}

/** Removes community content anywhere on the platform. */
export async function moderate(fd: FormData) {
  await requireSuperAdmin();
  const kind = String(fd.get("kind"));
  const target = id(fd);
  if (kind === "thread") await db.thread.deleteMany({ where: { id: target } });
  if (kind === "reply") {
    const r = await db.reply.findUnique({ where: { id: target } });
    if (r) await db.$transaction([db.reply.delete({ where: { id: target } }), db.thread.update({ where: { id: r.threadId }, data: { replyCount: { decrement: 1 } } })]);
  }
  if (kind === "share") await db.share.deleteMany({ where: { id: target } });
  if (kind === "comment") {
    const c = await db.comment.findUnique({ where: { id: target } });
    if (c) {
      await db.comment.delete({ where: { id: target } });
      if (c.storyId) await db.story.update({ where: { id: c.storyId }, data: { commentCount: { decrement: 1 } } });
      if (c.shareId) await db.share.update({ where: { id: c.shareId }, data: { commentCount: { decrement: 1 } } });
    }
  }
  refresh();
  const back = String(fd.get("back") ?? "");
  if (back.startsWith("/") && !back.startsWith("//")) redirect(back);
}

// ---------- people on any organization ----------

const TIER = z.coerce.number().int().min(1).max(8);
const ROLE = z.enum(["OWNER", "ADMIN", "STAFF", "BOARD", "VOLUNTEER"]);

/** Adds a professional to an organization: directly if they already have an account, otherwise by invite link. */
export async function adminAddPerson(_: FormState, fd: FormData): Promise<FormState> {
  const sa = await requireSuperAdmin();
  const r = z
    .object({
      orgId: z.string().min(1),
      email: z.string().trim().toLowerCase().email("Enter a valid email address."),
      role: ROLE.exclude(["OWNER"]),
      tier: TIER,
      team: z.string().trim().max(80),
      title: z.string().trim().max(120),
    })
    .safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form." };
  const d = r.data;
  const org = await db.organization.findUnique({ where: { id: d.orgId } });
  if (!org) return { error: "Organization not found." };
  await ccAudit(sa.user.id, org.id, "cc.person.add", `${d.email} as ${d.role}`);
  const staff = d.role !== "BOARD" && d.role !== "VOLUNTEER";
  const tier = staff ? d.tier : 1;
  const user = await db.user.findUnique({ where: { email: d.email } });
  if (user) {
    const existing = await db.membership.findUnique({ where: { userId_orgId: { userId: user.id, orgId: org.id } } });
    if (existing) return { error: `${user.name} is already on ${org.name}.` };
    await db.membership.create({ data: { userId: user.id, orgId: org.id, role: d.role, tier, level: staff ? tierLevel(tier) : "ASSOCIATE", team: d.team, title: d.title } });
    revalidatePath(`/admin/orgs/${org.id}`);
    return { ok: `${user.name} added to ${org.name}.` };
  }
  const token = newToken();
  await db.invite.create({
    data: { orgId: org.id, email: d.email, role: d.role, tier, level: staff ? tierLevel(tier) : "ASSOCIATE", team: d.team, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 14 * 86_400_000) },
  });
  revalidatePath(`/admin/orgs/${org.id}`);
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return { ok: `${d.email} has no account yet. Send them this invite link (it works for 14 days):`, link: `${base}/invite/${token}` };
}

/** Changes someone's role, tier or team on any organization. */
export async function adminUpdatePerson(_: FormState, fd: FormData): Promise<FormState> {
  const sa = await requireSuperAdmin();
  const r = z.object({ id: z.string().min(1), role: ROLE, tier: TIER, team: z.string().trim().max(80) }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form." };
  const m = await db.membership.findUnique({ where: { id: r.data.id } });
  if (!m) return { error: "Not found." };
  if (m.role === "OWNER" && r.data.role !== "OWNER") {
    const owners = await db.membership.count({ where: { orgId: m.orgId, role: "OWNER" } });
    if (owners < 2) return { error: "Every organization needs an owner. Make someone else the owner first." };
  }
  const staff = r.data.role !== "BOARD" && r.data.role !== "VOLUNTEER";
  await db.membership.update({ where: { id: m.id }, data: { role: r.data.role, tier: r.data.tier, level: staff ? tierLevel(r.data.tier) : "ASSOCIATE", team: r.data.team } });
  await ccAudit(sa.user.id, m.orgId, "cc.person.update", `${m.role} to ${r.data.role}, tier ${r.data.tier}`);
  revalidatePath(`/admin/orgs/${m.orgId}`);
  return { ok: "Saved." };
}

export async function adminRemovePerson(fd: FormData) {
  const sa = await requireSuperAdmin();
  const m = await db.membership.findUnique({ where: { id: id(fd) } });
  if (!m) return;
  if (m.role === "OWNER" && (await db.membership.count({ where: { orgId: m.orgId, role: "OWNER" } })) < 2) return;
  await db.$transaction([
    db.session.deleteMany({ where: { userId: m.userId, orgId: m.orgId } }),
    db.membership.delete({ where: { id: m.id } }),
  ]);
  await removeDocsOf({ userId: m.userId, orgId: m.orgId }).catch(() => 0);
  const gone = await db.user.findUnique({ where: { id: m.userId }, select: { name: true } });
  await ccAudit(sa.user.id, m.orgId, "cc.person.remove", gone?.name ?? "");
  revalidatePath(`/admin/orgs/${m.orgId}`);
}

export async function adminRevokeInvite(fd: FormData) {
  await requireSuperAdmin();
  const inv = await db.invite.findUnique({ where: { id: id(fd) } });
  if (!inv) return;
  await db.invite.delete({ where: { id: inv.id } });
  revalidatePath(`/admin/orgs/${inv.orgId}`);
}

/** Permanently deletes an organization and everything in it. The name must be typed to confirm. */
export async function deleteOrg(_: FormState, fd: FormData): Promise<FormState> {
  const sa = await requireSuperAdmin();
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org) return { error: "Organization not found." };
  if (org.isPlatform) return { error: "The Comprehensive Campaign's own organization can't be deleted." };
  if (String(fd.get("confirm") ?? "").trim() !== org.name) return { error: `Type the organization's name exactly (${org.name}) to confirm.` };
  // People whose only membership is this organization are removed too.
  const members = await db.membership.findMany({ where: { orgId: org.id }, select: { userId: true, user: { select: { isSuperAdmin: true, _count: { select: { memberships: true } } } } } });
  const orphans = members.filter((m) => m.user._count.memberships === 1 && !m.user.isSuperAdmin).map((m) => m.userId);
  await removeDocsOf({ orgId: org.id }).catch(() => 0);
  await db.$transaction([db.organization.delete({ where: { id: org.id } }), db.user.deleteMany({ where: { id: { in: orphans } } })]);
  await ccAudit(sa.user.id, null, "cc.org.delete", `${org.name} (${orphans.length} accounts removed)`);
  refresh();
  redirect("/admin/orgs?deleted=1");
}

/** Connects an account to its university's login: the WorkOS organization id and the email domains it covers. */
export async function setSso(_: FormState, fd: FormData): Promise<FormState> {
  const sa = await requireSuperAdmin();
  const org = await db.organization.findUnique({ where: { id: id(fd) }, select: { id: true } });
  if (!org) return { error: "Organization not found." };
  await ccAudit(sa.user.id, org.id, "cc.sso", String(fd.get("ssoOrgId") ?? "").trim() ? "Connected" : "Disconnected");
  const ssoOrgId = String(fd.get("ssoOrgId") ?? "").trim();
  if (ssoOrgId && !/^org_[A-Za-z0-9]{10,40}$/.test(ssoOrgId)) return { error: "A WorkOS organization id looks like org_01H… ." };
  const emailDomain = String(fd.get("emailDomain") ?? "").split(",").map((d) => d.trim().toLowerCase().replace(/^@/, "")).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)).join(", ");
  const taken = ssoOrgId ? await db.organization.findFirst({ where: { ssoOrgId, id: { not: org.id } }, select: { name: true } }) : null;
  if (taken) return { error: `That WorkOS organization is already connected to ${taken.name}.` };
  await db.organization.update({ where: { id: org.id }, data: { ssoOrgId: ssoOrgId || null, emailDomain } });
  refresh();
  return { ok: ssoOrgId ? "Saved. Turn on University sign-in (SSO) under features for it to show." : "Saved. University sign-in is disconnected." };
}
