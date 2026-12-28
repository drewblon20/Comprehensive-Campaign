import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { startStrategist, strategistAllowance, strategistSessionsThisMonth } from "@/app/strategist-actions";
import { callPlan } from "@/lib/coldcall";
import { FOCUSES, ROLES, SESSIONS_PER_PERSON, STRATEGIST_MINUTES, type StrategistPlan, type StrategistSetup } from "@/lib/strategist";
import { canManageTeam, seesAllProspects } from "@/lib/permissions";
import { videoEnabled } from "@/lib/tavus";
import { pastPlans } from "@/lib/strategist-past";
import { DOC_MAX_MB, DOC_TYPES, myDocs } from "@/lib/strategist-docs";
import { deleteStrategistDoc } from "@/app/strategist-doc-actions";
import { r2Enabled } from "@/lib/r2";
import { DocUpload } from "./DocUpload";

export const metadata = { title: "Strategist" };

export default async function Strategist({ searchParams }: { searchParams: Promise<{ donor?: string }> }) {
  const sp = await searchParams;
  const s = await requireFeature("SIMULATOR");
  const on = videoEnabled() && s.org.features.includes("SIMULATOR_VIDEO");
  const base = SESSIONS_PER_PERSON[callPlan(s.org.features)];
  const { allowed, carried } = await strategistAllowance(s.user.id, s.org.id, s.org.features);
  const used = await strategistSessionsThisMonth(s.user.id, s.org.id);
  const left = Math.max(0, allowed - used);
  const member = await db.membership.findFirst({ where: { userId: s.user.id, orgId: s.org.id }, select: { team: true } });
  const myRole = ROLES.find((r) => r.key === member?.team)?.key ?? "Major Gifts";
  const org = await db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { strategyNotes: true, caseStatement: true, talkingPoints: true } });
  const thin = !org.strategyNotes.trim() && org.caseStatement.trim().length < 150;
  const past = await db.simSession.findMany({ where: { userId: s.user.id, orgId: s.org.id, mode: "strategist", endedAt: { not: null } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, persona: true, feedback: true, createdAt: true } });

  const last = (await pastPlans(s.user.id, s.org.id))[0];
  const myDonors = await db.prospect.findMany({ where: { campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, orderBy: { name: "asc" }, take: 400, select: { id: true, name: true, ownerId: true } });
  const docs = on && r2Enabled() ? await myDocs(s.user.id, s.org.id) : [];
  const ready = docs.filter((d) => d.status === "ready");
  const fresh = (d: { createdAt: Date; lastUsed: Date | null }) => !d.lastUsed && Date.now() - d.createdAt.getTime() < 3 * 86_400_000;
  const pick = myDonors.find((d) => d.id === sp.donor)?.id ?? "";
  const mineFirst = [...myDonors.filter((d) => d.ownerId === s.user.id), ...myDonors.filter((d) => d.ownerId !== s.user.id)];

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Strategist</h1>
            <p className="muted">A video session with a senior advancement strategist who knows the profession and knows {s.org.name.replace(/\s*\(demo\)\s*$/i, "")}. Bring a real situation: a donor, a program, a campaign question, your team or your career. Up to {STRATEGIST_MINUTES} minutes, and you leave with a written plan.</p>
          </div>
        </div>

        <section className="panel" aria-labelledby="al" style={{ marginBottom: 24 }}>
          <div className="vh"><h2 id="al">Your sessions this month</h2><b>{left} of {allowed} left</b></div>
          <span className="callbar" aria-hidden="true"><i className={left ? "" : "low"} style={{ width: `${Math.min(100, Math.round((used / allowed) * 100))}%` }} /></span>
          <p className="small muted">{base} video session{base === 1 ? "" : "s"} per person each month on your plan{carried ? `, plus ${carried} carried over from last month` : ""}. Unused sessions carry into the next month, up to half your monthly number (rounded up).</p>
        </section>

        {thin && canManageTeam(s.role) && (
          <p className="panel small" style={{ marginBottom: 24 }}><b>Make the strategist yours.</b> It already knows your campaign, priorities, stories and courses. Add your policies, structure and goals in <Link href="/settings#officer">Settings → What the officer and strategist know</Link>.</p>
        )}

        {on && r2Enabled() && (
          <section className="panel" aria-labelledby="docs" style={{ marginBottom: 24 }}>
            <div className="vh"><h2 id="docs">Your documents</h2><DocUpload accept={DOC_TYPES.join(",")} maxMb={DOC_MAX_MB} reading={docs.some((d) => d.status === "processing")} /></div>
            <p className="small muted">Share a proposal, a gift agreement draft, a campaign plan or a report before your session. The strategist reads it ahead of time (about 5 to 10 minutes) and can talk about specifics. Your documents stay here for later sessions until you delete them, and only you can see or use them. PDF, Word, PowerPoint, Excel, CSV, text or images, up to {DOC_MAX_MB} MB. Leave out anything your office keeps out of outside tools, such as donors&apos; financial or medical details.</p>
            {docs.length > 0 && (
              <ul className="mlist">
                {docs.map((d) => (
                  <li key={d.id} className="vh">
                    <span><b>{d.name}</b> <span className="small muted">· {d.status === "ready" ? (d.lastUsed ? `last used ${d.lastUsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}` : "ready") : d.status === "processing" ? "the strategist is reading it…" : "couldn't be read; try a PDF"}</span></span>
                    <form action={deleteStrategistDoc}><input type="hidden" name="id" value={d.id} /><button className="btn sm ghost" type="submit" aria-label={`Delete ${d.name}`}>Delete</button></form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {!on ? (
          <p className="panel">The video strategist turns on when video practice is set up for your organization.</p>
        ) : (
          <section className="panel" aria-labelledby="ns" style={{ marginBottom: 24 }}>
            <h2 id="ns">Book a session now</h2>
            {last && (
              <div className="teamcard small" style={{ marginBottom: 16 }}>
                <b>Picking up from {last.plan.date}</b> ({last.plan.focus.toLowerCase()}) with {last.strategist.name}.
                {last.plan.summary && <> {last.plan.summary}</>}
                {last.plan.steps.length > 0 && <ol style={{ margin: "6px 0 6px 18px" }}>{last.plan.steps.map((x) => <li key={x}>{x}</li>)}</ol>}
                {last.strategist.name.split(" ")[last.strategist.name.startsWith("Dr.") ? 1 : 0]} will start by asking how this went, then turn to today. Only you see your plans and sessions.
              </div>
            )}
            <ActionForm action={startStrategist} submitLabel={left ? "Start the video session" : "No sessions left this month"} className="form">
              <Field label="Your area" name="role">
                <select id="role" name="role" defaultValue={myRole}>{ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
              </Field>
              <fieldset className="field wide focuschips">
                <legend>What do you want to work on?</legend>
                {FOCUSES.map(([v, t], i) => (
                  <label key={v} className="chip"><input type="radio" name="focus" value={v} defaultChecked={pick ? v === "donor" : i === 0} /><span><b>{t}</b></span></label>
                ))}
              </fieldset>
              {myDonors.length > 0 && (
                <Field label="About a specific donor? (optional)" name="prospectId" wide hint="The strategist reads their full record, including what earlier officers logged. Choosing “Get up to speed on my donors” covers your whole portfolio instead.">
                  <select id="prospectId" name="prospectId" defaultValue={pick}>
                    <option value="">No specific donor</option>
                    {mineFirst.map((d) => <option key={d.id} value={d.id}>{d.name}{d.ownerId === s.user.id ? "" : " (not yours)"}</option>)}
                  </select>
                </Field>
              )}
              <Field label="Tell the strategist about it (optional, helps a lot)" name="situation" wide>
                <textarea id="situation" name="situation" rows={4} maxLength={1200} placeholder="For example: a $250,000 prospect went quiet after our proposal in March. Or: our day of giving dropped 12% and I need a new plan. Leave out donors' private details." />
              </Field>
              {ready.length > 0 && (
                <fieldset className="field wide focuschips tight">
                  <legend>Documents for this session (up to 5)</legend>
                  {ready.slice(0, 20).map((d) => (
                    <label key={d.id} className="chip"><input type="checkbox" name="doc" value={d.id} defaultChecked={fresh(d)} /><span><b>{d.name}</b></span></label>
                  ))}
                </fieldset>
              )}
              <fieldset className="field wide focuschips tight">
                <legend>Strategist</legend>
                <label className="chip"><input type="radio" name="face" value="" defaultChecked /><span><b>{last ? `Same as last time (${last.strategist.name})` : "Either"}</b></span></label>
                <label className="chip"><input type="radio" name="face" value="woman" /><span><b>Woman</b></span></label>
                <label className="chip"><input type="radio" name="face" value="man" /><span><b>Man</b></span></label>
              </fieldset>
              <p className="small muted wide">Your browser will ask for your camera and microphone. Headphones give the clearest conversation. Only you see the session; it isn&apos;t recorded, and the transcript is kept for your plan. If you chose a donor, you&apos;ll be offered a draft of the donor strategy to review and save to their record; nothing else leaves your session.</p>
              <p className="small muted wide"><b>Your people come first.</b> The strategist helps you prepare. It doesn&apos;t replace your supervisor, your colleagues or your leadership team. Bring big decisions, concerns and questions to them, and use what you plan here to make those conversations better.</p>
            </ActionForm>
          </section>
        )}

        {past.length > 0 && (
          <section className="panel" aria-labelledby="ps">
            <h2 id="ps">Your plans</h2>
            <p className="small"><Link href="/progress/history?type=strategist">See every session in your practice history</Link></p>
            <ul className="mlist">
              {past.map((x) => {
                const p = x.persona as unknown as StrategistSetup;
                const plan = (x.feedback as { plan?: StrategistPlan | null } | null)?.plan;
                return (
                  <li key={x.id}>
                    <Link href={`/strategist/${x.id}`}>{FOCUSES.find((f) => f[0] === p.focus)?.[1] ?? "Session"}</Link> with {p.strategist.name}{plan?.steps.length ? ` · ${plan.steps.length} steps` : ""} <span className="small muted">{x.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

function Field({ label, name, children, wide = false, hint }: { label: string; name: string; children: React.ReactNode; wide?: boolean; hint?: string }) {
  return (
    <div className={"field" + (wide ? " wide" : "")}>
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && <p className="small muted">{hint}</p>}
    </div>
  );
}
