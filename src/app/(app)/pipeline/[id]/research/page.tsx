import { Fragment } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff, seesAllProspects } from "@/lib/permissions";
import { formatDate } from "@/lib/dates";
import { moneyFull, STAGE_LABEL } from "@/lib/format";
import { scoreProspect } from "@/lib/crm";
import { aiEnabled } from "@/lib/ai";
import { auditView } from "@/lib/audit";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { CAREERS, cleanGifts, cleanSources, rate, researchNextStep, RATINGS } from "@/lib/research";
import { applyAiDraft, discardAiDraft, runAiResearch, saveResearch, useEstimate, type AiDraft } from "@/app/research-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";

export const metadata = { title: "Prospect research" };
export const maxDuration = 60;

const RESEARCH_MODULE = 31;
const n = (v: { toString(): string } | null) => (v == null ? null : Number(v));
const amt = (v: number | null) => (v == null ? "" : v.toLocaleString("en-US"));

export default async function Research({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFeature("PIPELINE");
  if (!isStaff(s.role)) redirect("/pipeline");
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    include: { research: true },
  });
  if (!p) notFound();
  await auditView(s, "research.view", p.id, p.name);
  const r = p.research;
  const gifts = cleanGifts(r?.publicGifts);
  const sources = cleanSources(r?.sources);
  const rating = rate({
    career: r?.career ?? "", realEstate: n(r?.realEstate ?? null), properties: r?.properties ?? 0, stock: n(r?.stock ?? null),
    business: n(r?.business ?? null), foundation: n(r?.foundation ?? null), publicGifts: gifts, largestGift: Number(p.largestGift),
    screening: null, sources,
  });
  const sc = scoreProspect({ ...p, capacity: n(p.capacity), lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift) });
  const steps = researchNextStep({ rating, affinity: sc.affinity, stage: p.stage, age: p.age, career: r?.career ?? "", foundation: n(r?.foundation ?? null) });
  const academy = s.org.features.includes("ACADEMY") ? await ensureAcademy() : null;
  const lessons = academy ? await db.lesson.findMany({ where: { course: { orgId: academy, sort: ACADEMY_SORT + RESEARCH_MODULE } }, orderBy: { sort: "asc" }, select: { id: true, title: true, sort: true } }) : [];
  const lessonAt = (k: number) => lessons.find((l) => l.sort === k - 1);
  const draft = r?.aiDraft as AiDraft | null | undefined;
  const ai = aiEnabled();
  const capacityNow = n(p.capacity);
  const facts: [string, string][] = [
    ["Stage", STAGE_LABEL[p.stage]],
    ["Lifetime giving", Number(p.lifetimeGiving) ? moneyFull(Number(p.lifetimeGiving)) : "–"],
    ["Largest gift", Number(p.largestGift) ? moneyFull(Number(p.largestGift)) : "–"],
    ["Years giving", p.giftYears ? String(p.giftYears) : "–"],
    ["Location", p.location || "–"],
    ["Ties", [p.alumni && "Alumni", p.volunteer && "Volunteer", p.boardOrCommittee && "Board or committee", p.eventsAttended ? `${p.eventsAttended} events` : ""].filter(Boolean).join(", ") || "–"],
    ["Capacity on record", capacityNow ? moneyFull(capacityNow) : "Not set"],
  ];

  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/pipeline">Donors</Link> / <Link href={`/pipeline/${p.id}`}>{p.name}</Link> /</p>
        <div className="vh">
          <div>
            <h1>Research: {p.name}</h1>
            <p className="muted">Estimate what {p.name} could give over five years from public wealth and giving signals, see why, and get the next step. Public sources only. Estimates are for planning, never for sharing with the donor.</p>
          </div>
          <div className="tools"><Link href={`/pipeline/${p.id}/rehearse`} className="btn ghost sm">Prepare for a visit</Link></div>
        </div>

        <div className="kpis">
          <div><span>Capacity rating</span><b>{rating.letter}</b><span>{rating.band}</span></div>
          <div><span>Five-year capacity</span><b>{rating.estimate ? moneyFull(rating.estimate) : "–"}</b><span>{rating.estimate ? `range ${moneyFull(Math.round(rating.low))} to ${moneyFull(Math.round(rating.high))}` : "Add signals below"}</span></div>
          <div><span>Confidence</span><b>{rating.confidence}</b><span>{rating.confidenceWhy}</span></div>
          <div><span>Affinity</span><b>{sc.affinity}</b><span>out of 100, from your own records</span></div>
        </div>

        <div className="prepgrid">
          <div className="stackgap">
            <section className="panel" aria-labelledby="next">
              <h2 id="next" className="sech">Next step</h2>
              {steps.length ? (
                <ol className="steps">
                  {steps.map((st) => (
                    <li key={st.title}>
                      <b>{st.title}</b>
                      <p>{st.detail}</p>
                      {st.lessons.some((k) => lessonAt(k)) && (
                        <p className="small">Learn how: {st.lessons.map((k) => lessonAt(k)).filter(Boolean).map((l, i) => <Fragment key={l!.id}>{i > 0 && " · "}<Link href={`/learn/${l!.id}`}>{l!.title}</Link></Fragment>)}</p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : <p className="muted">Add what you know below to get a recommendation.</p>}
              {rating.estimate > 0 && capacityNow !== rating.estimate && (
                <form action={useEstimate} className="tools" style={{ marginTop: 12 }}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="btn sm">Use {moneyFull(rating.estimate)} as {p.name}&rsquo;s capacity</button>
                  <span className="small muted">Updates the AI strategist, scoring and suggested asks.</span>
                </form>
              )}
            </section>

            <section className="panel" aria-labelledby="how">
              <h2 id="how" className="sech">How the estimate is built</h2>
              {rating.indicators.length ? (
                <div className="tablewrap">
                  <table className="indtable">
                    <thead><tr><th>Signal</th><th className="num">Five-year range</th><th>Why</th></tr></thead>
                    <tbody>
                      {rating.indicators.map((i) => (
                        <tr key={i.key} className={i.strength === "weak" && rating.indicators.some((x) => x.strength !== "weak") ? "muted" : ""}>
                          <td data-l="Signal"><b>{i.label}</b><div className="small muted">{i.strength === "weak" ? "Weak signal" : i.strength === "medium" ? "Medium signal" : "Strong signal"}</div></td>
                          <td data-l="Range" className="num">{moneyFull(Math.round(i.low))} to {moneyFull(Math.round(i.high))}</td>
                          <td data-l="Why" className="small">{i.why}{i.strength === "weak" && rating.indicators.some((x) => x.strength !== "weak") && <b> Not used here, since better evidence exists.</b>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="muted">No signals yet. Add real estate, stock, a business, a foundation or gifts to other organizations below{ai ? ", or let AI search public sources first" : ""}.</p>}
              <p className="small muted" style={{ marginTop: 10 }}>The estimate starts from the strongest evidence: the bottom of the range is the highest floor any signal sets. Ratings: {RATINGS.map((x) => `${x.letter} ${x.label}`).join(" · ")}.</p>
            </section>

            <section className="panel" aria-labelledby="ai">
              <h2 id="ai" className="sech">Research public sources with AI</h2>
              {ai ? (
                <>
                  <p className="small muted">The AI searches property records, SEC filings, foundation filings, news and donor lists, confirms it has the right person, and suggests what it found with links. Nothing is saved to the record until you apply it.{lessonAt(6) && <> <Link href={`/learn/${lessonAt(6)!.id}`}>How to check AI research</Link>.</>}</p>
                  <ActionForm action={runAiResearch} submitLabel={draft ? "Search again" : "Search public sources"}>
                    <input type="hidden" name="id" value={p.id} />
                    <Field name="hints" label="Details that help find the right person (optional)" wide hint="For example: retired surgeon, lives in Upper Arlington, class of 1988." />
                  </ActionForm>
                </>
              ) : <p className="muted">AI research turns on when The Comprehensive Campaign adds an Anthropic API key. Until then, enter what you find below and the rating still works.</p>}
              {draft && (
                <div className="aidraft">
                  <h3>Suggestions from {r?.aiAt ? formatDate(r.aiAt) : "AI"} <span className={`tag soft id-${draft.identity}`}>Identity: {draft.identity}</span></h3>
                  {draft.identityNotes && <p className="small">{draft.identityNotes}</p>}
                  <dl className="prepdl">
                    {([
                      ["Title", [draft.title, draft.employer].filter(Boolean).join(", ")],
                      ["Real estate", draft.realEstate ? `${moneyFull(draft.realEstate)}${draft.properties > 1 ? ` (${draft.properties} properties)` : ""}` : ""],
                      ["Stock", draft.stock ? moneyFull(draft.stock) : ""],
                      ["Business", draft.business ? moneyFull(draft.business) : ""],
                      ["Foundation", draft.foundation ? moneyFull(draft.foundation) : ""],
                      ["Gifts elsewhere", draft.publicGifts.map((g) => `${g.org} ${moneyFull(g.amount)}${g.year ? ` (${g.year})` : ""}`).join("; ")],
                      ["Affiliations", draft.affiliations],
                    ] as [string, string][]).filter(([, v]) => v).map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
                  </dl>
                  {draft.summary && <p>{draft.summary}</p>}
                  {draft.sources.length > 0 && <ul className="srclist">{draft.sources.map((x) => <li key={x.url || x.label}>{x.url ? <a href={x.url} target="_blank" rel="noopener noreferrer">{x.label || x.url}</a> : x.label}</li>)}</ul>}
                  <div className="tools">
                    <form action={applyAiDraft}><input type="hidden" name="id" value={p.id} /><button className="btn sm">Apply suggestions</button></form>
                    <form action={discardAiDraft}><input type="hidden" name="id" value={p.id} /><button className="btn ghost sm">Discard</button></form>
                  </div>
                  <p className="small muted">Check each link before applying. AI can mix up people with the same name.</p>
                </div>
              )}
            </section>

            <section className="panel" aria-labelledby="found">
              <h2 id="found" className="sech">What you found</h2>
              <ActionForm action={saveResearch} submitLabel="Save research">
                <input type="hidden" name="id" value={p.id} />
                <Field name="title" label="Job title" defaultValue={r?.title ?? ""} />
                <Field name="employer" label="Employer or business" defaultValue={r?.employer ?? ""} />
                <Field name="career" label="Career" type="select" options={CAREERS.map(([k, v]) => [k, v] as [string, string])} defaultValue={r?.career ?? ""} wide />
                <Field name="realEstate" label="Real estate owned ($)" defaultValue={amt(n(r?.realEstate ?? null))} hint="Total assessed or market value from property records." />
                <Field name="properties" label="Number of properties" type="number" defaultValue={r?.properties || ""} />
                <Field name="stock" label="Public stock holdings ($)" defaultValue={amt(n(r?.stock ?? null))} hint="Insider holdings from SEC proxy statements or Form 4." />
                <Field name="business" label="Business value or sale ($)" defaultValue={amt(n(r?.business ?? null))} hint="A reported sale price or valuation." />
                <Field name="foundation" label="Family foundation assets ($)" defaultValue={amt(n(r?.foundation ?? null))} hint="From the foundation's IRS Form 990-PF." />
                <Field name="gifts" label="Gifts to other organizations" type="textarea" wide defaultValue={gifts.map((g) => `${g.org}, ${g.amount}${g.year ? `, ${g.year}` : ""}`).join("\n")} hint="One per line: Organization, amount, year. From honor rolls, annual reports and news. Use the bottom of a listed range." />
                <Field name="affiliations" label="Boards and affiliations" type="textarea" wide defaultValue={r?.affiliations ?? ""} />
                <Field name="sources" label="Sources" type="textarea" wide defaultValue={sources.map((x) => [x.label, x.url].filter(Boolean).join(" | ")).join("\n")} hint="One per line: what it is | https:// link. At least two independent sources for medium or high confidence." />
                <Field name="summary" label="Research summary" type="textarea" wide defaultValue={r?.summary ?? ""} hint="Plain facts a colleague can use. No speculation and nothing personal." />
              </ActionForm>
              {r && <p className="small muted" style={{ marginTop: 8 }}>Last updated {formatDate(r.updatedAt)}.</p>}
            </section>
          </div>

          <aside className="stackgap">
            <section className="panel" aria-labelledby="rec">
              <h2 id="rec" className="sech">From your records</h2>
              <dl className="prepdl">{facts.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
              {sc.affinityWhy.length > 0 && <p className="small muted" style={{ marginTop: 8 }}>Affinity: {sc.affinityWhy.join(", ")}.</p>}
            </section>
            <section className="panel ethics" aria-labelledby="eth">
              <h2 id="eth" className="sech">Keep it ethical</h2>
              <ul className="small">
                <li>Public, professional and philanthropic information only.</li>
                <li>Never record health, religion, ethnicity, sexual orientation, family matters, politics, rumors or anything about children.</li>
                <li>Write every note as if the donor will read it. In many places they have the right to.</li>
                <li>Never tell a donor what you looked up. Let them tell you about their lives.</li>
              </ul>
              {lessonAt(1) && <p className="small"><Link href={`/learn/${lessonAt(1)!.id}`}>Lesson: {lessonAt(1)!.title}</Link></p>}
              <p className="small muted">Views and changes to this page are logged for your organization&rsquo;s owner.</p>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
