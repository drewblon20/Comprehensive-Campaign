import "server-only";
import { db } from "./db";

/** The Comprehensive Campaign's own organization, which hosts live events, the podcast and the Academy. */
export async function platformOrg() {
  return db.organization.findFirst({ where: { isPlatform: true }, orderBy: { createdAt: "asc" } });
}
