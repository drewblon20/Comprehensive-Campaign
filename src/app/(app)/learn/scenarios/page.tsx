import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiEnabled } from "@/lib/ai";
import { SCENARIO_CATEGORIES, SCENARIOS, slug, type Scenario } from "@/lib/guides";
import { generateScenarios } from "@/app/scenario-actions";
import { ActionForm } from "@/components/ActionForm";
import { Practice } from "./Practice";
import { scenariosOn } from "@/lib/content-server";
import { trackFor } from "@/lib/content";

export const metadata = { title: "Scenario practice" };

export default async function Scenarios({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const s = await requireFeature("ACADEMY");
  const { cat } = await searchParams;
  const own = trackFor(s.audience)?.scenarios;
  const areas = SCENARIO_CATEGORIES.filter((c) => scenariosOn(s.org.content, c)).sort((a, b) => Number(b === own) - Number(a === own));
  if (!areas.length) return <main className="band"><div className="wrap narrow"><h1>Scenario practice</h1><p className="empty panel">No scenario areas are switched on for your organization yet.</p></div></main>;
  const active = areas.find((c) => slug(c) === cat) ?? areas[0];
  const [answers, generated] = await Promise.all([
    db.scenarioAnswer.findMany({ where: { userId: s.user.id }, select: { key: true, correct: true } }),
    db.generatedScenario.findMany({ where: { userId: s.user.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const done = new Map(answers.map((a) => [a.key, a.correct]));
  const bank = SCENARIOS.map((x, i) => ({ s: x, key: `bank:${i + 1}`, n: i + 1 })).filter((x) => areas.includes(x.s.category));
  const list = bank.filter((x) => x.s.category === active);
  const finished = list.filter((x) => done.has(x.key)).length;
  const right = list.filter((x) => done.get(x.key)).length;
  const mine = generated.filter((g) => g.category === active).map((g) => ({ key: `gen:${g.id}`, s: { category: g.category, title: g.title, situation: g.situation, question: g.question, choices: g.choices as string[], answer: g.answer, why: g.why } as Scenario }));
  const newOpen = mine.filter((x) => !done.has(x.key));
  const allDone = finished === list.length;
  const countIn = (c: string) => bank.filter((x) => x.s.category === c);
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh">
          <div>
            <h1>Scenario practice</h1>
            <p className="muted">{bank.length} real situations across {areas.length} areas. Read the situation, choose what you would do, and see why. When you finish an area, AI writes new scenarios for you so practice never runs out.</p>
          </div>
        </div>
        <nav className="chips" aria-label="Choose an area" style={{ marginBottom: 16 }}>
          {areas.map((c) => {
            const all = countIn(c);
            const d = all.filter((x) => done.has(x.key)).length;
            return <Link key={c} href={`/learn/scenarios?cat=${slug(c)}`} aria-current={active === c ? "page" : undefined}>{d === all.length ? "✓ " : ""}{c} <span className="muted">· {d}/{all.length}</span></Link>;
          })}
        </nav>
        <div className="panel scenprog">
          <div>
            <b>{active}</b>
            <div className="small muted">{finished} of {list.length} done{finished ? ` · ${right} right the first time` : ""}{mine.length ? ` · ${mine.length} AI scenarios written for you` : ""}</div>
            <div className="meter" aria-hidden="true"><span style={{ width: `${(finished / list.length) * 100}%` }} /></div>
          </div>
          {allDone ? (
            newOpen.length < 5 ? (
              <ActionForm action={generateScenarios} submitLabel={mine.length ? "Write 5 more for me" : "Write 5 new scenarios for me"} className="form one">
                <input type="hidden" name="category" value={active} />
                {!aiEnabled() && <p className="small muted">New scenarios are written by AI, which turns on when your administrator adds the AI key.</p>}
              </ActionForm>
            ) : <p className="small muted">Answer your new scenarios below to unlock more.</p>
          ) : <p className="small muted">Finish all {list.length} to unlock new AI-written scenarios.</p>}
        </div>
        {newOpen.length > 0 && <h2 className="sech">New for you</h2>}
        <div className="vlist">{newOpen.map((x) => <Practice key={x.key} s={x.s} id={x.key} label="New · written for you" done={false} />)}</div>
        {newOpen.length > 0 && <h2 className="sech" style={{ marginTop: 24 }}>{active}</h2>}
        <div className="vlist">
          {list.map((x) => <Practice key={x.key} s={x.s} id={x.key} label={`Scenario ${x.n}`} done={done.has(x.key)} />)}
          {mine.filter((x) => done.has(x.key)).map((x) => <Practice key={x.key} s={x.s} id={x.key} label="Written for you" done />)}
        </div>
      </div>
    </main>
  );
}
