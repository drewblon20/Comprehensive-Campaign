import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "campaign";
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/;

/** Returns the organization's public address, creating one from its name if needed. */
export async function ensureOrgSlug(orgId: string): Promise<string> {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { slug: true, name: true } });
  if (org.slug) return org.slug;
  const base = slugify(org.name);
  for (let i = 0; i < 5; i++) {
    const slug = i === 0 ? base : `${base.slice(0, 41)}-${randomBytes(3).toString("hex")}`;
    try {
      await db.organization.update({ where: { id: orgId }, data: { slug } });
      return slug;
    } catch {
      // taken: try a suffixed one
    }
  }
  throw new Error("Could not create a public address");
}
