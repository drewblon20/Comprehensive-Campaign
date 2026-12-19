import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { slug, VEHICLE_CATEGORIES, VEHICLES } from "@/lib/guides";

export const metadata = { title: "Giving vehicles" };

export default async function Vehicles({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const s = await requireFeature("ACADEMY");
  if (!s.org.content.includes("guide:vehicles")) notFound();
  const { cat } = await searchParams;
  const active = VEHICLE_CATEGORIES.find((c) => slug(c) === cat);
  const list = active ? VEHICLES.filter((v) => v.category === active) : VEHICLES;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Giving vehicles: when to use each one</h1>
            <p className="muted">{VEHICLES.length} ways donors give, from a check to a charitable lead trust. For each: what it is, when it fits and when it doesn&rsquo;t, who to bring in, a real situation and the words to use. Tax notes are general; donors should always confirm with their own advisors.</p>
          </div>
        </div>
        <nav className="chips" aria-label="Filter by kind of gift" style={{ marginBottom: 16 }}>
          <Link href="/learn/vehicles" aria-current={!active ? "page" : undefined}>All</Link>
          {VEHICLE_CATEGORIES.map((c) => <Link key={c} href={`/learn/vehicles?cat=${slug(c)}`} aria-current={active === c ? "page" : undefined}>{c}</Link>)}
        </nav>
        <div className="panel scroll" style={{ marginBottom: 20 }}>
          <h2 className="sech">At a glance</h2>
          <table className="stack vtable">
            <thead><tr><th>Vehicle</th><th>Use it when</th><th>Typical size</th><th>Timeline</th></tr></thead>
            <tbody>
              {list.map((v) => (
                <tr key={v.key}>
                  <td data-l="Vehicle"><a href={`#${v.key}`}><b>{v.name}</b></a><br /><span className="small muted">{v.category}</span></td>
                  <td data-l="Use it when">{v.bestWhen[0]}</td>
                  <td data-l="Typical size">{v.typicalSize}</td>
                  <td data-l="Timeline">{v.timeline}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="vlist">
          {list.map((v) => (
            <article key={v.key} id={v.key} className="panel vehicle">
              <p className="fmeta"><span className="tag">{v.category}</span><span className="small muted">{v.typicalSize} · {v.timeline}</span></p>
              <h2>{v.name}</h2>
              <p>{v.what}</p>
              <div className="grid2 vcols">
                <div><h3 className="teamh">Use it when</h3><ul className="brief">{v.bestWhen.map((x) => <li key={x}>{x}</li>)}</ul></div>
                <div><h3 className="teamh">Avoid it when</h3><ul className="brief">{v.avoidWhen.map((x) => <li key={x}>{x}</li>)}</ul></div>
              </div>
              <dl className="ocdl vdl">
                <dt>How it works</dt><dd>{v.howItWorks}</dd>
                <dt>Typical donor</dt><dd>{v.donorProfile}</dd>
                <dt>Tax note</dt><dd>{v.taxNote}</dd>
                <dt>Who to involve</dt><dd>{v.whoToInvolve}</dd>
              </dl>
              <div className="vscenario"><h3 className="teamh">A real situation</h3><p>{v.scenario}</p></div>
              <p className="vsay"><b>Say it like this:</b> {v.sayItLikeThis}</p>
            </article>
          ))}
        </div>
        <p className="small muted">General education, not legal or tax advice. Rules change; check current law and involve the donor&rsquo;s attorney, accountant or financial advisor.</p>
      </div>
    </main>
  );
}
