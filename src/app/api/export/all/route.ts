// Everything an organization has stored, as one JSON file, for owners and admins:
// for leaving the service, a records request or a security review. Secrets are left out.
import { Prisma } from "@prisma/client";
import { getApiSession, recentStepUp } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Never exported: sign-in secrets and tokens. */
const SKIP_MODELS = new Set(["Session", "PasswordReset"]);
const SKIP_FIELDS = new Set(["passwordHash", "totpSecret", "totpLastStep", "recoveryCodes", "tokenHash", "token", "secret"]);

const clean = (rows: Record<string, unknown>[]) =>
  rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !SKIP_FIELDS.has(k)).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v])));

export async function GET(req: Request) {
  const s = await getApiSession();
  if (!s || !(s.role === "OWNER" || s.role === "ADMIN")) return new Response("Not allowed", { status: 403 });
  // Downloads need a fresh password check (Settings › Your data).
  if (!(await recentStepUp())) return Response.redirect(new URL("/settings/data?confirm=1", req.url), 303);
  const orgId = s.org.id;
  const campaignIds = (await db.campaign.findMany({ where: { orgId }, select: { id: true } })).map((c) => c.id);
  const out: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    organization: clean([(await db.organization.findUniqueOrThrow({ where: { id: orgId } })) as unknown as Record<string, unknown>])[0],
    note: "Every record your organization has stored in The Comprehensive Campaign. Passwords, sign-in tokens and two-step secrets are left out.",
  };
  const people = await db.membership.findMany({ where: { orgId }, select: { userId: true } });
  out.People = clean((await db.user.findMany({ where: { id: { in: people.map((p) => p.userId) } } })) as unknown as Record<string, unknown>[]);
  const delegates = db as unknown as Record<string, { findMany: (a: unknown) => Promise<Record<string, unknown>[]> }>;
  for (const m of Prisma.dmmf.datamodel.models) {
    if (SKIP_MODELS.has(m.name) || m.name === "Organization" || m.name === "User") continue;
    const fields = new Set(m.fields.map((f) => f.name));
    const where = fields.has("orgId") ? { orgId } : fields.has("campaignId") && campaignIds.length ? { campaignId: { in: campaignIds } } : null;
    if (!where) continue;
    const d = delegates[m.name[0].toLowerCase() + m.name.slice(1)];
    if (!d) continue;
    const rows = await d.findMany({ where });
    if (rows.length) out[m.name] = clean(rows);
  }
  await audit(s, "export.org", "", "All organization data (JSON)");
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(out, null, 1), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="all-data-${day}.json"`, "Cache-Control": "no-store" } });
}
