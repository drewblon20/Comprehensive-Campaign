import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { AREAS, TIERS, tierLevel } from "@/lib/hierarchy";
import { LEVEL_ACCESS } from "@/lib/permissions";

export const metadata = { title: "Advancement roles" };

export default async function Roles() {
  await requireSession();
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <p className="kicker">Guide</p>
            <h1>Advancement roles</h1>
            <p className="muted">The eight tiers of the advancement hierarchy, from support and operations to the cabinet, and the areas that mirror it. Your tier, approved by an admin on your team, decides what you can see here.</p>
          </div>
        </div>

        <section aria-labelledby="tiers">
          <h2 id="tiers" className="teamh">The eight tiers, top to bottom</h2>
          <ol className="tiers">
            {TIERS.slice().reverse().map((t) => (
              <li key={t.n} className="panel tier">
                <div className="tiern" aria-hidden="true">{t.n}</div>
                <div>
                  <h3>{t.name}</h3>
                  <p className="small muted">{t.titles.join(" · ")}</p>
                  <p>{t.scope}</p>
                  <p className="small"><b>Sees on The Comprehensive Campaign:</b> {LEVEL_ACCESS[tierLevel(t.n)]}.</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="areas" style={{ marginTop: 32 }}>
          <h2 id="areas" className="teamh">The areas of advancement</h2>
          <p className="muted" style={{ marginBottom: 16 }}>From tier 3 to tier 7, most universities and large nonprofits repeat the same ladder in each area. Choose your area as your team on your <Link href="/profile">profile</Link>.</p>
          <div className="cards">
            {AREAS.filter((a) => a.ladder).map((a) => (
              <article key={a.name} className="card">
                <h3>{a.name}</h3>
                <p>{a.what}</p>
                <p className="small muted" style={{ marginTop: 8 }}><b>Career ladder:</b> {a.ladder}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
