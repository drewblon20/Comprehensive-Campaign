import "server-only";
import { db } from "./db";
import { sha256 } from "./auth";

export const WINDOW_MS = 15 * 60_000;
export const EMAIL_LIMIT = 5;
export const IP_LIMIT = 30;

export const emailKey = (email: string) => "e:" + sha256(email.trim().toLowerCase());
export const ipKey = (ip: string) => "ip:" + sha256(ip);

/** True when too many recent failures mean this sign-in should be refused without checking the password. */
export function overLimit(emailFails: number, ipFails: number): boolean {
  return emailFails >= EMAIL_LIMIT || ipFails >= IP_LIMIT;
}

export async function recentFailures(email: string, ip: string): Promise<{ email: number; ip: number }> {
  const since = new Date(Date.now() - WINDOW_MS);
  const [e, i] = await Promise.all([
    db.signInFailure.count({ where: { key: emailKey(email), createdAt: { gte: since } } }),
    db.signInFailure.count({ where: { key: ipKey(ip), createdAt: { gte: since } } }),
  ]);
  return { email: e, ip: i };
}

export async function recordFailure(email: string, ip: string) {
  await db.signInFailure.createMany({ data: [{ key: emailKey(email) }, { key: ipKey(ip) }] });
  // Old rows are only useful for the window; clear anything older than a day.
  await db.signInFailure.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } } }).catch(() => undefined);
}

export async function clearFailures(email: string) {
  await db.signInFailure.deleteMany({ where: { key: emailKey(email) } }).catch(() => undefined);
}
