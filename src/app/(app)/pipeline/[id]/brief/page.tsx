import { crmLabel } from "@/lib/crm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff, seesAllProspects } from "@/lib/permissions";
import { formatDate, todayUTC } from "@/lib/dates";
import { moneyFull, STAGE_LABEL } from "@/lib/format";
import { scoreProspect } from "@/lib/crm";
import { cleanGifts, cleanSources, rate } from "@/lib/research";
import { todoFor } from "@/lib/followup";
import { PrintButton } from "@/components/PrintButton";
import { auditView } from "@/lib/audit";

export const metadata = { title: "Pre-visit brief" };

const n = (d: unknown) => (d == null ? null : Number(d));
const KIND: Record<string, string> = { VISIT: "Visit", CALL: "Call", EMAIL: "Email", EVENT: "Event", NOTE: "Note", STRATEGY: "Strategy", HANDOFF: "Handoff" };

/** One page to read before a visit: who they are, what they've given, what happened last, what to do next. */
export default async function Brief({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    include: {
      owner: { select: { name: true } },
      research: true,
      priority: { select: { name: true } },
      reports: { orderBy: { date: "desc" }, take: 5, include: { author: { select: { name: true } } } },
      relationsFrom: { include: { to: { select: { name: true } } } },
      relationsTo: { include: { from: { select: { name: true } } } },
    },
  });
  if (!p) notFound();
  const staff = isStaff(s.role);
  const gifts = staff
    ? await db.gift.findMany({ where: { campaignId: p.campaignId, OR: [{ prospectId: p.id }, { prospectId: null, donorName: { equals: p.name, mode: "insensitive" } }] }, orderBy: { date: "desc" }, take: 400 })
    : [];
  await auditView(s, "prospect.brief", p.id);

  const r = p.research;
  const sc = scoreProspect({ ...p, capacity: n(p.capacity), lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift) });
  const rating = r ? rate({ career: r.career, realEstate: n(r.realEstate), properties: r.properties, stock: n(r.stock), business: n(r.business), foundation: n(r.foundation), publicGifts: cleanGifts(r.publicGifts), largestGift: Number(p.largestGift), screening: null, sources: cleanSources(r.sources) }) : null;
  const today = todayUTC();
  const seen = [p.lastContact, p.reports.find((x) => x.kind !== "NOTE")?.date ?? null].filter((x): x is Date => !!x).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const todo = todoFor({ ...p, ask: Number(p.ask), lastContact: seen }, today);
  const next = p.followUpOn ? todo.what : p.reports[0]?.nextStep || sc.nextMove;

  const recent = gifts.slice(0, 5);
  const largest = [...gifts].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 5);
  const fund = (notes: string) => /Fund: ([^·]+)/.exec(notes)?.[1]?.trim() ?? "";
  const relations = [...p.relationsFrom.map((x) => `${x.to.name} (${x.label.toLowerCase()})`), ...p.relationsTo.map((x) => `${x.from.name} (${x.label.toLowerCase()})`)];
  const facts: [string, string][] = [
    ["Stage", STAGE_LABEL[p.stage]],
    ["Owner", p.owner?.name ?? "Unassigned"],
    ["Ask", Number(p.ask) ? `${moneyFull(Number(p.ask))}${p.priority ? ` for ${p.priority.name}` : ""}` : "Not set"],
    ["Capacity", rating ? `Rated ${rating.letter} (${rating.band})` : `${sc.capacitySource === "screening" ? "Screened" : "Estimated"} ${moneyFull(sc.capacity)}`],
    ["Affinity", `${sc.affinity} of 100`],
    ["Last contact", seen ? formatDate(seen) : "None logged"],
  ];
  const giving: [string, string][] = [
    ["Lifetime giving", moneyFull(Number(p.lifetimeGiving))],
    ["Largest gift", Number(p.largestGift) ? moneyFull(Number(p.largestGift)) : "None"],
    ["Giving since", p.firstGiftYear ? String(p.firstGiftYear) : "No gifts yet"],
    ["Years of giving", p.giftYears ? String(p.giftYears) : "0"],
    ["Last gift", p.lastGiftDate ? formatDate(p.lastGiftDate) : "None"],
  ];

  return (
    <main className="band printpage">
      <div className="wrap brief1">
        <div className="noprint briefbar">
          <Link href={`/pipeline/${p.id}`} className="small">← Back to {p.name}</Link>
          <PrintButton />
        </div>

        <header className="bhead1">
          <div>
            <p className="eyebrow">Pre-visit brief · {formatDate(today)}</p>
            <h1>{p.name}</h1>
            <p className="muted">{[p.location, p.age ? `age ${p.age}` : "", p.alumni ? "alum" : "", p.boardOrCommittee ? "board or committee" : "", p.volunteer ? "volunteer" : ""].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="bnext">
            <b>Next step</b>
            <p>{next}</p>
            {p.followUpOn && <p className="small">Due {formatDate(p.followUpOn)}</p>}
          </div>
        </header>

        <div className="bgrid">
          <section>
            <h2>The relationship</h2>
            <dl className="bdl">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {(p.interests || r?.employer || r?.title || r?.affiliations) && (
              <>
                <h3>What they care about</h3>
                <ul className="brief">
                  {p.interests && <li><b>Interests:</b> {p.interests}</li>}
                  {(r?.title || r?.employer) && <li><b>Work:</b> {[r?.title, r?.employer].filter(Boolean).join(", ")}</li>}
                  {r?.affiliations && <li><b>Boards and affiliations:</b> {r.affiliations}</li>}
                </ul>
              </>
            )}
            {relations.length > 0 && <><h3>People connected to them</h3><p>{relations.join(" · ")}</p></>}
            {p.notes && <><h3>Notes</h3><p className="bnotes">{p.notes}</p></>}
          </section>

          {staff && (
            <section>
              <h2>Giving</h2>
              <dl className="bdl">{giving.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              {gifts.length > 0 ? (
                <div className="btables">
                  <table className="btable"><caption>Most recent gifts</caption><tbody>{recent.map((g) => <tr key={g.id}><td>{formatDate(g.date)}</td><td className="num">{moneyFull(Number(g.amount))}{g.kind === "PLEDGE" ? " pledge" : ""}</td><td>{fund(g.notes)}</td></tr>)}</tbody></table>
                  <table className="btable"><caption>Largest gifts</caption><tbody>{largest.map((g) => <tr key={g.id}><td>{formatDate(g.date)}</td><td className="num">{moneyFull(Number(g.amount))}{g.kind === "PLEDGE" ? " pledge" : ""}</td><td>{fund(g.notes)}</td></tr>)}</tbody></table>
                  <p className="small muted">{gifts.length} {gifts.length === 1 ? "gift" : "gifts"} on record. The full history is on {p.name.split(" ")[0]}&rsquo;s page.</p>
                </div>
              ) : <p className="small muted">No individual gift records. Import gifts from your CRM to list them here.</p>}
            </section>
          )}
        </div>

        <section>
          <h2>Last contacts</h2>
          {p.reports.length ? (
            <ol className="breports">
              {p.reports.map((x) => (
                <li key={x.id}>
                  <p className="small"><b>{formatDate(x.date)} · {KIND[x.kind] ?? x.kind}</b>{(x.author?.name || x.authorName) ? ` · ${x.author?.name || x.authorName}` : ""}</p>
                  <p>{x.summary.length > 420 ? x.summary.slice(0, 417).replace(/\s+\S*$/, "") + "…" : x.summary}</p>
                  {x.nextStep && <p className="small muted">Next step then: {x.nextStep}</p>}
                </li>
              ))}
            </ol>
          ) : <p className="muted">No contact reports yet.</p>}
        </section>

        <p className="small muted bfoot">Confidential: for {s.org.name} staff only. {p.crm ? `Donor record from ${crmLabel(p.crm)}${p.importedAt ? `, last ${p.crmRecordId ? "synced" : "imported"} ${formatDate(p.importedAt)}` : ""}.` : ""}</p>
      </div>
    </main>
  );
}
