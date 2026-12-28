import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { endStrategist, saveDonorStrategy, skipDonorStrategy } from "@/app/strategist-actions";
import { ActionForm } from "@/components/ActionForm";
import { recordScreenShare } from "@/app/sim-actions";
import { FOCUSES, ROLES, STRATEGIST_MINUTES, type StrategistPlan, type StrategistSetup } from "@/lib/strategist";
import type { Line } from "@/lib/simulator";
import { VideoCall } from "../../simulator/[id]/VideoCall";
import { VideoTimer } from "../../simulator/[id]/VideoTimer";
import { Waiting } from "./Waiting";

export const metadata = { title: "Strategy session" };

export default async function Session({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const { id } = await params;
  const sim = await db.simSession.findFirst({ where: { id, userId: s.user.id, orgId: s.org.id, mode: "strategist" } });
  if (!sim) notFound();
  const p = sim.persona as unknown as StrategistSetup;
  const lines = sim.transcript as Line[];
  const fb = (sim.feedback ?? {}) as { plan?: StrategistPlan | null; donorDraft?: { summary: string; nextStep: string }; donorSaved?: boolean | string };
  const plan = fb.plan ?? null;
  const live = Boolean(sim.videoUrl && !sim.endedAt && !sim.videoEnd);
  const focus = FOCUSES.find((f) => f[0] === p.focus)?.[1] ?? "Strategy session";
  const role = ROLES.find((r) => r.key === p.role)?.label ?? p.role;
  const first = p.strategist.name.replace(/^Dr\. /, "").split(" ")[0];

  return (
    <main className="band">
      <div className="wrap">
        <p className="small"><Link href="/strategist">Strategist</Link> / {focus}</p>
        <div className="vh">
          <div>
            <h1>{focus}</h1>
            <p className="muted">With {p.strategist.name}, senior advancement strategist · {role} · {sim.createdAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
            {p.docs?.length ? <p className="small muted">Documents shared ahead: {p.docs.join(", ")}</p> : null}
          </div>
        </div>

        {live ? (
          <section className="vroom" aria-label={`Video session with ${p.strategist.name}`}>
            <VideoCall onShare={recordScreenShare.bind(null, sim.id)} url={sim.videoUrl!} donor={p.strategist.name} role="Senior advancement strategist" you={s.user.name || "You"} />
            <div className="vbar">
              {sim.videoStart && <VideoTimer start={sim.videoStart.toISOString()} minutes={STRATEGIST_MINUTES} />}
              <form action={endStrategist}>
                <input type="hidden" name="id" value={sim.id} />
                <button className="btn" type="submit">End the session and get my plan</button>
              </form>
            </div>
            <p className="small muted">Talk it through as you would with a mentor. Ask {first} for &ldquo;my plan&rdquo; whenever you&apos;re ready; it also comes near the end. After you speak, give {first} a second or two to answer.</p>
            {p.situation && <p className="small"><b>What you sent ahead:</b> {p.situation}</p>}
          </section>
        ) : !sim.endedAt ? (
          <Waiting id={sim.id} />
        ) : (
          <>
            <section className="panel" aria-labelledby="pl" style={{ marginBottom: 16 }}>
              <h2 id="pl">Your plan</h2>
              {plan ? (
                <>
                  {plan.summary && <p>{plan.summary}</p>}
                  <ol className="brief">{plan.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
                  {plan.line && <p className="small"><b>A line to use:</b> {plan.line}</p>}
                </>
              ) : (
                <p className="muted">{lines.length ? `${first} didn't get to the plan before the session ended. Read the conversation below, or book another session and ask for "my plan" near the end.` : "Nothing from the session reached us, so there's no plan. Check that your microphone was allowed and unmuted, and try again."}</p>
              )}
              <p className="small muted">Only you see this plan and conversation{p.prospectId ? ", unless you save the donor strategy below" : ""}. Copy the steps into your calendar or share them with your manager.</p>
            </section>
            {p.prospectId && fb.donorDraft && !fb.donorSaved && (
              <section className="panel" aria-labelledby="ds" style={{ marginBottom: 16 }}>
                <h2 id="ds">Save the strategy to {p.prospectName}&apos;s record?</h2>
                <p className="small muted">This draft holds only what you discussed about {p.prospectName}. Saved, it joins their record so whoever works with them next, including a future officer, knows the thinking. Edit it and take out anything personal first. The rest of this session stays private either way.</p>
                <ActionForm action={saveDonorStrategy} submitLabel={`Save to ${p.prospectName}'s record`} className="form">
                  <input type="hidden" name="id" value={sim.id} />
                  <div className="field wide"><label htmlFor="summary">Strategy</label><textarea id="summary" name="summary" rows={5} maxLength={4000} defaultValue={fb.donorDraft.summary} /></div>
                  <div className="field wide"><label htmlFor="nextStep">Next step</label><input id="nextStep" name="nextStep" maxLength={300} defaultValue={fb.donorDraft.nextStep} /></div>
                </ActionForm>
                <form action={skipDonorStrategy} style={{ marginTop: 8 }}><input type="hidden" name="id" value={sim.id} /><button className="linkbtn small" type="submit">Don&apos;t save anything to the record</button></form>
              </section>
            )}
            {p.prospectId && fb.donorSaved === true && <p className="small msg ok" role="status">The donor strategy is saved to <Link href={`/pipeline/${p.prospectId}`}>{p.prospectName}&apos;s record</Link>. The rest of this session stays private.</p>}
            {lines.length > 0 && (
              <details className="panel">
                <summary>The conversation</summary>
                <div className="chatlog">{lines.map((l, i) => <p key={i} className={"bubble " + l.role}><b>{l.role === "you" ? "You" : first}:</b> {l.text}</p>)}</div>
              </details>
            )}
            <p style={{ marginTop: 16 }}><Link className="btn" href="/strategist">Book another session</Link></p>
          </>
        )}
      </div>
    </main>
  );
}
