"use server";

import { removeDocsOf } from "@/lib/strategist-docs";
import { seedStarters } from "@/lib/engage-seed";
import { tierLevel } from "@/lib/hierarchy";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { planStewardship } from "@/lib/steward-plan";
import { linkGifts } from "@/lib/giftlink";
import { headers } from "next/headers";
import { AUDIENCE_KEYS, isLight, type Audience } from "@/lib/content";
import { clearFailures, overLimit, recentFailures, recordFailure } from "@/lib/signin-limit";
import { missingPolicies } from "@/lib/policies";
import { checkNewPassword, MIN_PASSWORD } from "@/lib/password-rules";
import { auditRaw, clientNote } from "@/lib/audit";
import {
  createSession,
  destroySession,
  getSession,
  hashPassword,
  newToken,
  requireSession,
  sha256,
  verifyPassword,
} from "@/lib/auth";
import { parseDateInput, todayUTC } from "@/lib/dates";
import { SOURCES, STAGES } from "@/lib/format";
import { layout, sendEmail } from "@/lib/email";
import { canEditCampaignData, canManageTeam, isStaff, seesAllProspects, STAFF_ROLES } from "@/lib/permissions";
import { PLANS, seatsAllowed, STARTER_PROSPECT_LIMIT } from "@/lib/plans";

export type FormState = { error?: string; ok?: string; link?: string } | undefined;

// ---------- validation helpers ----------

const text = (max = 200) => z.string().trim().max(max);
const required = (label: string, max = 200) => z.string().trim().min(1, `${label} is required.`).max(max);
const money = (label: string) =>
  z
    .string()
    .transform((s) => s.replace(/[$,\s]/g, ""))
    .pipe(z.coerce.number<string>({ error: `${label} must be a number.` }).min(0, `${label} can't be negative.`).max(1e12));
const date = (label: string) =>
  z.string().transform((s, ctx) => {
    const d = parseDateInput(s);
    if (!d) {
      ctx.addIssue({ code: "custom", message: `${label} must be a valid date.` });
      return z.NEVER;
    }
    return d;
  });
const optionalDate = z.string().transform((s) => (s.trim() ? parseDateInput(s) : null));
const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);
const password = z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters for the password.`).max(200);

function parse<T extends z.ZodTypeAny>(schema: T, fd: FormData): { data: z.infer<T> } | { error: string } {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  const r = schema.safeParse(obj);
  return r.success ? { data: r.data } : { error: r.error.issues[0]?.message ?? "Check the form and try again." };
}

async function campaignFor(orgId: string) {
  const c = await db.campaign.findUnique({ where: { orgId }, include: { priorities: true } });
  if (!c) throw new Error("Campaign not found");
  return c;
}

async function staffSeatCount(orgId: string, extra = 0) {
  const [members, invites] = await Promise.all([
    // Light askers (deans, faculty, coaches) use lighter seats and don't count against staff seats.
    db.membership.count({ where: { orgId, role: { in: STAFF_ROLES }, audience: "OFFICER" } }),
    db.invite.count({ where: { orgId, role: { in: STAFF_ROLES }, audience: "OFFICER", acceptedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  return members + invites + extra;
}

// ---------- accounts ----------

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const r = parse(
    z.object({ orgName: required("Organization name"), name: required("Your name"), email, password }),
    fd,
  );
  if ("error" in r) return r;
  const { orgName, name, email: em, password: pw } = r.data;
  if (await db.user.findUnique({ where: { email: em } })) {
    return { error: "An account with that email already exists. Log in instead." };
  }
  const start = todayUTC();
  const end = new Date(Date.UTC(start.getUTCFullYear() + 3, start.getUTCMonth(), start.getUTCDate()));
  const weak = await checkNewPassword(pw, { email: em, name });
  if (weak) return { error: weak };
  const passwordHash = await hashPassword(pw);
  const { user, org } = await db.$transaction(async (tx) => {
    const org = await tx.organization.create({ data: { name: orgName } });
    const user = await tx.user.create({ data: { name, email: em, passwordHash } });
    await tx.membership.create({ data: { userId: user.id, orgId: org.id, role: "OWNER", level: "EXECUTIVE", tier: 8, team: "Leadership" } });
    await tx.campaign.create({
      data: {
        orgId: org.id,
        name: "The Comprehensive Campaign",
        goal: 1_000_000,
        startDate: start,
        endDate: end,
        priorities: {
          create: [
            { name: "Annual fund", goal: 200_000, sort: 0 },
            { name: "Capital project", goal: 450_000, sort: 1 },
            { name: "Endowment", goal: 250_000, sort: 2 },
            { name: "Planned giving", goal: 100_000, sort: 3 },
          ],
        },
      },
    });
    return { user, org };
  });
  // A ready-made list of typical events, roles and giving opportunities, so donor suggestions work on day one.
  await seedStarters(org.id).catch(() => 0);
  await createSession(user.id, org.id);
  redirect(`/agree?next=${encodeURIComponent("/dashboard")}`);
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const r = parse(z.object({ email, password: z.string().min(1, "Enter your password.") }), fd);
  if ("error" in r) return r;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const fails = await recentFailures(r.data.email, ip);
  if (overLimit(fails.email, fails.ip)) return { error: "Too many sign-in attempts. Wait 15 minutes and try again, or reset your password." };
  const user = await db.user.findUnique({
    where: { email: r.data.email },
    include: { memberships: { orderBy: { createdAt: "asc" }, take: 1 } },
  });
  // Same message either way so the form doesn't reveal which emails have accounts.
  if (!user || !(await verifyPassword(r.data.password, user.passwordHash)) || !user.memberships[0]) {
    await recordFailure(r.data.email, ip);
    if (user?.memberships[0]) await auditRaw(user.memberships[0].orgId, user.id, "login.fail", clientNote(await headers()));
    return { error: "That email and password don't match an account." };
  }
  await clearFailures(r.data.email);
  if (await createSession(user.id, user.memberships[0].orgId)) redirect("/login/verify");
  await auditRaw(user.memberships[0].orgId, user.id, "login.ok", clientNote(await headers()));
  // Straight to the agreements when a policy is new or changed, without passing through the dashboard.
  const owed = await missingPolicies(user.id, user.memberships[0].orgId, user.memberships[0].role === "OWNER");
  redirect(owed.all.length ? "/agree" : "/dashboard");
}

export async function logout() {
  const s = await getSession();
  if (s) await auditRaw(s.org.id, s.user.id, "logout");
  await destroySession();
  redirect("/login");
}

// ---------- campaign settings ----------

export async function saveCampaign(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(
    z.object({ orgName: required("Organization name"), name: required("Campaign name"), goal: money("Goal"), start: date("Start date"), end: date("End date") }),
    fd,
  );
  if ("error" in r) return r;
  const { orgName, name, goal, start, end } = r.data;
  if (goal <= 0) return { error: "Set a goal above $0." };
  if (end <= start) return { error: "The end date must be after the start date." };

  const c = await campaignFor(s.org.id);
  const ids = fd.getAll("pid").map(String);
  const names = fd.getAll("pname").map((v) => String(v).trim().slice(0, 200));
  const goals = fd.getAll("pgoal").map((v) => Number(String(v).replace(/[$,\s]/g, "")));
  if (goals.some((g, i) => names[i] && (!Number.isFinite(g) || g < 0))) return { error: "Each priority goal must be a number." };
  const own = new Set(c.priorities.map((p) => p.id));

  await db.$transaction(async (tx) => {
    await tx.organization.update({ where: { id: s.org.id }, data: { name: orgName } });
    await tx.campaign.update({ where: { id: c.id }, data: { name, goal, startDate: start, endDate: end } });
    for (let i = 0; i < names.length; i++) {
      const id = ids[i];
      if (id && !own.has(id)) continue;
      if (id && !names[i]) await tx.priority.delete({ where: { id } });
      else if (id) await tx.priority.update({ where: { id }, data: { name: names[i], goal: goals[i] || 0, sort: i } });
      else if (names[i]) await tx.priority.create({ data: { campaignId: c.id, name: names[i], goal: goals[i] || 0, sort: i } });
    }
  });
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

// ---------- gifts ----------

const giftSchema = z.object({
  id: z.string().optional(),
  donorName: required("Donor"),
  amount: money("Amount"),
  kind: z.enum(["CASH", "PLEDGE"]),
  source: z.enum(SOURCES),
  priorityId: z.string(),
  date: date("Date"),
  giftCount: z.coerce.number().int().min(1, "Number of gifts must be at least 1.").max(1_000_000),
  notes: text(2000),
});

export async function saveGift(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canEditCampaignData);
  const r = parse(giftSchema, fd);
  if ("error" in r) return r;
  const { id, priorityId, ...data } = r.data;
  if (data.amount <= 0) return { error: "Amount must be above $0." };
  const c = await campaignFor(s.org.id);
  const pid = c.priorities.some((p) => p.id === priorityId) ? priorityId : null;
  if (id) {
    const before = await db.gift.findFirst({ where: { id, campaignId: c.id }, select: { donorName: true } });
    if (!before) return { error: "That gift no longer exists." };
    // A changed donor name means a different donor: match it again.
    const renamed = before.donorName.trim().toLowerCase() !== data.donorName.trim().toLowerCase();
    await db.gift.updateMany({ where: { id, campaignId: c.id }, data: { ...data, priorityId: pid, ...(renamed ? { prospectId: null, crmDonorId: "" } : {}) } });
    if (renamed) await linkGifts(c.id);
  } else {
    await db.gift.create({ data: { ...data, priorityId: pid, campaignId: c.id } });
    await linkGifts(c.id);
    await planStewardship(c.id);
  }
  revalidatePath("/", "layout");
  redirect("/gifts");
}

export async function deleteGift(fd: FormData) {
  const s = await requireSession(canEditCampaignData);
  const c = await campaignFor(s.org.id);
  await db.gift.deleteMany({ where: { id: String(fd.get("id")), campaignId: c.id } });
  revalidatePath("/", "layout");
  redirect("/gifts");
}

// ---------- prospects ----------

const prospectSchema = z.object({
  id: z.string().optional(),
  name: required("Name"),
  stage: z.enum(STAGES as [string, ...string[]]),
  ask: money("Ask amount"),
  priorityId: z.string().optional().default(""),
  ownerId: z.string().optional().default(""),
  lastContact: optionalDate,
  notes: text(4000),
});

export async function saveProspect(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(prospectSchema, fd);
  if ("error" in r) return r;
  const { id, priorityId, ownerId, stage, ...rest } = r.data;
  const c = await campaignFor(s.org.id);
  const staff = seesAllProspects(s);

  const pid = c.priorities.some((p) => p.id === priorityId) ? priorityId : null;
  let owner: string | null = s.user.id;
  if (staff) {
    owner = ownerId ? (await db.membership.findUnique({ where: { userId_orgId: { userId: ownerId, orgId: s.org.id } } }))?.userId ?? null : null;
  }
  const data = { ...rest, stage: stage as (typeof STAGES)[number], priorityId: pid, ownerId: owner };

  if (id) {
    // Board members and volunteers may only update prospects assigned to them.
    const where = staff ? { id, campaignId: c.id } : { id, campaignId: c.id, ownerId: s.user.id };
    const before = await db.prospect.findFirst({ where, select: { stage: true } });
    const res = await db.prospect.updateMany({ where, data });
    if (!res.count) return { error: "You can't edit that prospect." };
    if (before && before.stage !== data.stage) await db.stageEvent.create({ data: { prospectId: id, from: before.stage, to: data.stage, userId: s.user.id } });
  } else {
    if (s.org.plan === "STARTER" && (await db.prospect.count({ where: { campaignId: c.id } })) >= STARTER_PROSPECT_LIMIT) {
      return { error: `Your plan holds up to ${STARTER_PROSPECT_LIMIT} prospects. Contact us to raise the limit.` };
    }
    await db.prospect.create({ data: { ...data, campaignId: c.id } });
  }
  revalidatePath("/", "layout");
  redirect("/pipeline");
}

export async function deleteProspect(fd: FormData) {
  const s = await requireSession(canEditCampaignData);
  const c = await campaignFor(s.org.id);
  await db.prospect.deleteMany({ where: { id: String(fd.get("id")), campaignId: c.id, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) } });
  revalidatePath("/", "layout");
  redirect("/pipeline");
}

// ---------- team ----------

const ROLES = ["ADMIN", "STAFF", "BOARD", "VOLUNTEER"] as const;

export async function createInvite(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(z.object({ email, role: z.enum(ROLES), tier: z.coerce.number().int().min(1).max(8).default(3), team: z.string().trim().max(80).default(""), audience: z.enum(AUDIENCE_KEYS as [Audience, ...Audience[]]).optional() }), fd);
  if ("error" in r) return r;
  const { email: em, role, tier, team } = r.data;
  // Board members and volunteers who aren't given a type take the board track.
  const audience: Audience = !isStaff(role) && (r.data.audience ?? "OFFICER") === "OFFICER" ? "BOARD" : (r.data.audience ?? "OFFICER");
  const org = await db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { emailDomain: true } });
  const domains = org.emailDomain.split(",").map((d) => d.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
  if (domains.length && isStaff(role) && !domains.some((d) => em.endsWith("@" + d))) {
    return { error: `Staff must use a work email ending in ${domains.map((d) => "@" + d).join(" or ")}. You can change this in Settings.` };
  }

  const existing = await db.user.findUnique({ where: { email: em }, include: { memberships: { where: { orgId: s.org.id } } } });
  if (existing?.memberships.length) return { error: "That person is already on your team." };
  if (isStaff(role) && !isLight(audience) && !seatsAllowed(s.org.plan, await staffSeatCount(s.org.id, 1))) {
    return { error: `Your plan includes ${PLANS[s.org.plan].included} staff seats, and they're all in use. Invite this person as a board member or volunteer (always free), or contact us to add staff seats.` };
  }

  const token = newToken();
  await db.invite.deleteMany({ where: { orgId: s.org.id, email: em, acceptedAt: null } });
  await db.invite.create({
    data: { orgId: s.org.id, email: em, role, tier: isStaff(role) ? tier : 1, level: isStaff(role) ? tierLevel(tier) : "ASSOCIATE", team, audience, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 14 * 86_400_000) },
  });
  revalidatePath("/team");
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const link = `${base}/invite/${token}`;
  const sent = await sendEmail(em, `${s.user.name} invited you to ${s.org.name} on The Comprehensive Campaign`, layout({
    heading: `Join ${s.org.name}`,
    paragraphs: [`${s.user.name} invited you to join ${s.org.name} on The Comprehensive Campaign, where fundraising teams learn, practice donor conversations and work their campaign together.`, "The link works for 14 days."],
    button: { label: "Accept the invite", url: link },
    footer: "If you weren't expecting this, you can ignore this email.",
  }));
  return { ok: sent ? `Invite emailed to ${em}. You can also send them this link (it works for 14 days):` : `Invite created for ${em}. Send them this link (it works for 14 days):`, link };
}

export async function revokeInvite(fd: FormData) {
  const s = await requireSession(canManageTeam);
  await db.invite.deleteMany({ where: { id: String(fd.get("id")), orgId: s.org.id } });
  revalidatePath("/team");
}

export async function removeMember(fd: FormData) {
  const s = await requireSession(canManageTeam);
  const id = String(fd.get("id"));
  const m = await db.membership.findFirst({ where: { id, orgId: s.org.id } });
  if (!m || m.role === "OWNER" || m.userId === s.user.id) return;
  await db.$transaction([
    db.prospect.updateMany({ where: { ownerId: m.userId, campaign: { orgId: s.org.id } }, data: { ownerId: null } }),
    db.session.deleteMany({ where: { userId: m.userId, orgId: s.org.id } }),
    db.membership.delete({ where: { id } }),
  ]);
  await removeDocsOf({ userId: m.userId, orgId: s.org.id }).catch(() => 0);
  const gone = await db.user.findUnique({ where: { id: m.userId }, select: { name: true } });
  await auditRaw(s.org.id, s.user.id, "member.remove", gone?.name ?? "");
  revalidatePath("/team");
}

export async function changeRole(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession(canManageTeam);
  const r = parse(z.object({ id: z.string(), role: z.enum(ROLES) }), fd);
  if ("error" in r) return r;
  const m = await db.membership.findFirst({ where: { id: r.data.id, orgId: s.org.id } });
  if (!m || m.role === "OWNER") return { error: "The owner's role can't be changed." };
  if (isStaff(r.data.role as Role) && !isStaff(m.role) && !seatsAllowed(s.org.plan, await staffSeatCount(s.org.id, 1))) {
    return { error: `All ${PLANS[s.org.plan].included} staff seats on your plan are in use. Contact us to add staff seats.` };
  }
  await db.membership.update({ where: { id: m.id }, data: { role: r.data.role } });
  const who = await db.user.findUnique({ where: { id: m.userId }, select: { name: true } });
  await auditRaw(s.org.id, s.user.id, "member.role", `${who?.name ?? ""}: ${m.role} to ${r.data.role}`);
  revalidatePath("/team");
  return { ok: "Role updated." };
}

export async function acceptInvite(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const invite = await db.invite.findUnique({ where: { tokenHash: sha256(token) } });
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) return { error: "This invite link has expired or was already used." };

  const existing = await db.user.findUnique({ where: { email: invite.email } });
  let userId: string;
  if (existing) {
    const pw = String(fd.get("password") ?? "");
    if (!(await verifyPassword(pw, existing.passwordHash))) return { error: "That password doesn't match your existing account." };
    userId = existing.id;
  } else {
    const r = parse(z.object({ name: required("Your name"), password }), fd);
    if ("error" in r) return r;
    const weak = await checkNewPassword(r.data.password, { email: invite.email, name: r.data.name });
    if (weak) return { error: weak };
    userId = (await db.user.create({ data: { email: invite.email, name: r.data.name, passwordHash: await hashPassword(r.data.password) } })).id;
  }
  await db.$transaction([
    db.membership.upsert({
      where: { userId_orgId: { userId, orgId: invite.orgId } },
      create: { userId, orgId: invite.orgId, role: invite.role, level: invite.level, tier: invite.tier, team: invite.team, audience: invite.audience },
      update: {},
    }),
    db.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } }),
  ]);
  await createSession(userId, invite.orgId);
  redirect(`/agree?next=${encodeURIComponent("/profile?welcome=1")}`);
}
