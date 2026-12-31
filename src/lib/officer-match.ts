// Suggesting which person here each CRM user is. Pure, so the rules are tested; nothing is linked until a manager saves.

export type CrmUser = { id: string; name: string; email?: string | null };
export type Person = { userId: string; name: string; email: string };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z\s'-]/g, " ").replace(/\s+/g, " ").trim();
/** First and last name, without middle names, initials or suffixes like Jr. or III. */
function parts(name: string) {
  const w = norm(name).split(" ").filter((x) => x.length > 1 && !/^(jr|sr|ii|iii|iv|dr|mr|mrs|ms|phd)$/.test(x));
  return { first: w[0] ?? "", last: w[w.length - 1] ?? "" };
}

/** The best guess for each CRM user, and why; an email match beats a name match, and a guess two people fit is no guess. */
export function suggest(users: CrmUser[], people: Person[]): Map<string, { userId: string; why: "email" | "name" | "close" }> {
  const out = new Map<string, { userId: string; why: "email" | "name" | "close" }>();
  for (const u of users) {
    const email = (u.email ?? "").trim().toLowerCase();
    const byEmail = email ? people.filter((p) => p.email.toLowerCase() === email) : [];
    if (byEmail.length === 1) { out.set(u.id, { userId: byEmail[0].userId, why: "email" }); continue; }
    const exact = people.filter((p) => norm(p.name) === norm(u.name));
    if (exact.length === 1) { out.set(u.id, { userId: exact[0].userId, why: "name" }); continue; }
    const a = parts(u.name);
    if (!a.last) continue;
    const close = people.filter((p) => { const b = parts(p.name); return b.last === a.last && !!a.first && !!b.first && (b.first === a.first || b.first[0] === a.first[0]); });
    if (close.length === 1) out.set(u.id, { userId: close[0].userId, why: "close" });
  }
  return out;
}
