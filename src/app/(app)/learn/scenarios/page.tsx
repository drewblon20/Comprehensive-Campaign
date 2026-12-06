import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { SCENARIO_CATEGORIES, SCENARIOS, slug } from "@/lib/guides";
import { LearnTabs } from "../LearnTabs";
import { Practice } from "./Practice";

export const metadata = { title: "Scenario practice" };

export default async function Scenarios({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  await requireFeature("ACADEMY");
  const { cat } = await searchParams;
  const active = SCENARIO_CATEGORIES.find((c) => slug(c) === cat) ?? SCENARIO_CATEGORIES[0];
  const list = SCENARIOS.map((s, i) => ({ s, n: i + 1 })).filter((x) => x.s.category === active);
  return (
    <main className="band">
      <div className="wrap narrow">
        <LearnTabs on="scenarios" />
        <div className="vh">
          <div>
            <h1>Scenario practice</h1>
            <p className="muted">{SCENARIOS.length} real situations across {SCENARIO_CATEGORIES.length} areas: choosing the right gift, first visits, the ask, objections, stewardship, ethics, campaigns, healthcare, boards, foundations, annual giving and leading a team. Read the situation, choose what you would do, and see why.</p>
          </div>
        </div>
        <nav className="chips" aria-label="Choose an area" style={{ marginBottom: 16 }}>
          {SCENARIO_CATEGORIES.map((c) => <Link key={c} href={`/learn/scenarios?cat=${slug(c)}`} aria-current={active === c ? "page" : undefined}>{c} <span className="muted">· {SCENARIOS.filter((s) => s.category === c).length}</span></Link>)}
        </nav>
        <div className="vlist">{list.map(({ s, n }) => <Practice key={n} s={s} n={n} />)}</div>
      </div>
    </main>
  );
}
