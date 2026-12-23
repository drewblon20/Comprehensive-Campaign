import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/format";
import { isStaff } from "@/lib/permissions";
import { tierName } from "@/lib/hierarchy";
import { duration } from "@/lib/usage";
import { secondsByUser } from "@/lib/usage-data";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "People · CC Admin" };

export default async function AdminPeople({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; deleted?: string }> }) {
  await requireSuperAdmin();
  const { q = "", sort = "time", deleted } = await searchParams;
  const [users, week, month] = await Promise.all([
    db.user.findMany({
      where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {},
      include: { memberships: { include: { org: { select: { id: true, name: true } } } } },
      take: 500,
    }),
    secondsByUser({}, 7),
    secondsByUser({}, 30),
  ]);
  const rows = users.sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name) : sort === "recent" ? (b.lastSeenAt?.getTime() ?? 0) - (a.lastSeenAt?.getTime() ?? 0) : (month.get(b.id) ?? 0) - (month.get(a.id) ?? 0),
  );
  const sortLink = (k: string, label: string) => <Link href={`/admin/people?sort=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={sort === k ? "page" : undefined}>{label}</Link>;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div><h1>People and time</h1><p className="muted">Active time is counted a minute at a time while someone is using the app (idle tabs don&rsquo;t count).</p>{deleted && <p className="msg ok" role="status">The account was deleted. The entry is in that organization&apos;s access log.</p>}</div>
          <form className="tools" role="search"><input name="q" defaultValue={q} placeholder="Name or email" aria-label="Search people" /><input type="hidden" name="sort" value={sort} /><button className="btn ghost">Search</button></form>
        </div>
        <nav className="chips" aria-label="Sort">{sortLink("time", "Most time")}{sortLink("recent", "Recently active")}{sortLink("name", "Name")}</nav>
        <div className="panel scroll">
          <table className="stack">
            <thead><tr><th>Person</th><th>Organization</th><th>Role and access</th><th>Team</th><th className="num">7 days</th><th className="num">30 days</th><th>Last active</th></tr></thead>
            <tbody>
              {rows.map((u) => {
                const m = u.memberships[0];
                return (
                  <tr key={u.id}>
                    <td data-l="Person"><b><Link href={`/admin/people/${u.id}`}>{u.name}</Link></b>{u.isSuperAdmin && <> <span className="pill ok">CC admin</span></>}<br /><span className="small muted">{u.email}</span></td>
                    <td data-l="Organization">{m ? <Link href={`/admin/orgs/${m.org.id}`}>{m.org.name}</Link> : <span className="muted">None</span>}</td>
                    <td data-l="Role and access">{m ? `${ROLE_LABEL[m.role]}${isStaff(m.role) ? ` · ${tierName(m.tier)}` : ""}` : ""}</td>
                    <td data-l="Team">{m?.team || <span className="muted">None</span>}</td>
                    <td data-l="7 days" className="num">{duration(week.get(u.id) ?? 0)}</td>
                    <td data-l="30 days" className="num">{duration(month.get(u.id) ?? 0)}</td>
                    <td data-l="Last active">{u.lastSeenAt ? <LocalTime iso={u.lastSeenAt.toISOString()} /> : <span className="muted">Never</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
