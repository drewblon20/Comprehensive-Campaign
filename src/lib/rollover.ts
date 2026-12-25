// Unused video time carries into the next month, up to half the monthly allowance (rounded up to a whole
// session or minute). One month only: it never stacks past 1.5 times the allowance.
// Example: 40 minutes a month, 20 or more left unused -> 60 next month. 1 session a month, unused -> 2.

/** Most a month can hold: the allowance plus half of it, rounded up. */
export const rolloverCap = (base: number): number => (base > 0 ? Math.ceil(base * 1.5) : 0);

/** What can carry over from last month, given how much of last month's allowance was used. */
export function carried(base: number, usedLastMonth: number): number {
  if (base <= 0) return 0;
  return Math.min(Math.max(0, base - usedLastMonth), rolloverCap(base) - base);
}

/** This month's allowance: the plan's amount plus what carried over. */
export const withRollover = (base: number, usedLastMonth: number): number => base + carried(base, usedLastMonth);

/** The first instant of a calendar month (UTC), counting back from this month (0 = this month). */
export function monthStart(monthsAgo = 0, now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1));
}

/** Only time from a whole month counts: someone who joined partway through last month carries nothing. */
export const hadAllOfLastMonth = (since: Date, now = new Date()): boolean => since.getTime() <= monthStart(1, now).getTime();
