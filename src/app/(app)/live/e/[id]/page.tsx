import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { durationText, FORMAT_HINT, FORMAT_LABEL, INTERACTIVE, NOTE_KINDS, presenterList } from "@/lib/events";
import { initials } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";
import { findVisibleEvent } from "@/lib/live-access";
import { addNote, deleteNote, register, voteNote } from "../../../../live-actions";
import { ActionForm } from "@/components/ActionForm";
import { LocalTime } from "@/components/LocalTime";
import { Stage } from "../../Stage";

export const metadata = { title: "Event · Live" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const ev = await findVisibleEvent(s, id);
  if (!ev) notFound();
  const [count, mine, notes, myVotes] = await Promise.all([
    db.eventRegistration.count({ where: { eventId: id } }),
    db.eventRegistration.findUnique({ where: { eventId_userId: { eventId: id, userId: s.user.id } } }),
    db.eventNote.findMany({ where: { eventId: id }, orderBy: [{ votes: "desc" }, { createdAt: "asc" }], include: { user: { select: { name: true } }, org: { select: { name: true } } } }),
    db.eventNoteVote.findMany({ where: { userId: s.user.id, note: { eventId: id } }, select: { noteId: true } }),
  ]);
  const voted = new Set(myVotes.map((v) => v.noteId));
  const own = ev.orgId === s.org.id && canEditCampaignData(s.role);
  const people = presenterList(ev.presenters);
  const full = ev.capacity !== null && count >= ev.capacity;
  const registrants = own ? await db.eventRegistration.findMany({ where: { eventId: id }, include: { user: { select: { name: true } }, org: { select: { name: true } } }, orderBy: { createdAt: "asc" } }) : [];
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/live">Live</Link> / {ev.org.isPlatform ? "The Comprehensive Campaign" : ev.org.name}</p>
        <div className="vh">
          <div>
            <div className="cardtop" style={{ marginBottom: 8 }}>
              <span className="tag dark">{FORMAT_LABEL[ev.format]}</span>
              {INTERACTIVE.includes(ev.format) && <span className="tag">Interactive: come ready to take part</span>}
              {ev.forLeadership && <span className="tag hot">Leadership briefing</span>}
            </div>
            <h1>{ev.title}</h1>
            <p className="muted"><LocalTime iso={ev.startsAt.toISOString()} /> · {durationText(ev.durationMinutes)}</p>
          </div>
          {own && <Link href={`/live/${ev.id}`} className="btn ghost">Edit event</Link>}
        </div>
        <Stage ev={{ ...ev, description: "", goal: Number(ev.goal), raised: Number(ev.raised) }} publicView={!own} />
        <div className="grid2" style={{ marginTop: 24 }}>
          <div>
            {ev.description && <section className="panel" style={{ marginBottom: 20 }}><h2 className="sech">About this event</h2><div className="prose" style={{ margin: 0 }}>{ev.description.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div></section>}
            <section aria-labelledby="notes">
              <h2 id="notes" className="sech">Plus / delta board</h2>
              <p className="muted small" style={{ marginBottom: 12 }}>What worked, what to change, ideas to try and questions for the presenters. Vote up the ones you agree with.</p>
              <div className="pdboard">
                {NOTE_KINDS.map((k) => {
                  const list = notes.filter((n) => n.kind === k.kind);
                  return (
                    <div key={k.kind} className={"pdcol " + k.kind.toLowerCase()}>
                      <h3>{k.label} <span className="muted small">{k.hint}</span></h3>
                      {list.map((n) => (
                        <div key={n.id} className="pdnote">
                          <p>{n.body}</p>
                          <div className="pdfoot">
                            <span className="small muted">{n.user.name} · {n.org.name}</span>
                            <span className="tools">
                              <form action={voteNote}><input type="hidden" name="id" value={n.id} /><button className={"vote" + (voted.has(n.id) ? " on" : "")} aria-pressed={voted.has(n.id)} aria-label={`Agree, ${n.votes} votes`}>▲ {n.votes}</button></form>
                              {(n.userId === s.user.id || s.user.superAdmin) && <form action={deleteNote}><input type="hidden" name="id" value={n.id} /><button className="linkbtn small muted">Delete</button></form>}
                            </span>
                          </div>
                        </div>
                      ))}
                      {!list.length && <p className="small muted">Nothing yet.</p>}
                    </div>
                  );
                })}
              </div>
              <div className="panel" style={{ marginTop: 16 }}>
                <ActionForm action={addNote} submitLabel="Add note" className="form">
                  <input type="hidden" name="id" value={ev.id} />
                  <label className="field" htmlFor="f_kind"><span>Type</span><select id="f_kind" name="kind" defaultValue="PLUS">{NOTE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}: {k.hint}</option>)}</select></label>
                  <label className="field wide" htmlFor="f_note"><span>Note</span><textarea id="f_note" name="body" rows={2} /></label>
                </ActionForm>
              </div>
            </section>
          </div>
          <aside className="side">
            <section className="panel" aria-labelledby="reg">
              <h2 id="reg" className="sech">Registration</h2>
              {ev.registration ? (
                <>
                  <p className="muted">{count}{ev.capacity ? ` of ${ev.capacity}` : ""} registered</p>
                  <form action={register} style={{ marginTop: 12 }}>
                    <input type="hidden" name="id" value={ev.id} />
                    {mine ? <><input type="hidden" name="cancel" value="1" /><p className="okc" style={{ marginBottom: 8 }}><b>You&rsquo;re registered.</b></p><button className="btn ghost sm">Cancel registration</button></> : full ? <p><b>This event is full.</b></p> : <button className="btn">Register</button>}
                  </form>
                </>
              ) : <p className="muted">Open to everyone. No registration needed.</p>}
            </section>
            <section className="panel" aria-labelledby="det">
              <h2 id="det" className="sech">Details</h2>
              <dl className="dl">
                <dt>Type</dt><dd>{FORMAT_LABEL[ev.format]}: {FORMAT_HINT[ev.format].toLowerCase()}</dd>
                {ev.audience && <><dt>Most meant for</dt><dd>{ev.audience}</dd></>}
                <dt>Length</dt><dd>{durationText(ev.durationMinutes)}</dd>
                <dt>Hosted by</dt><dd>{ev.org.isPlatform ? "The Comprehensive Campaign" : ev.org.name}</dd>
              </dl>
            </section>
            {people.length > 0 && (
              <section className="panel" aria-labelledby="pres">
                <h2 id="pres" className="sech">Presenters</h2>
                {people.map((p) => <div key={p.name} className="presenter"><span className="avatar ink" aria-hidden="true">{initials(p.name)}</span><span><b>{p.name}</b>{p.role && <><br /><span className="small muted">{p.role}</span></>}</span></div>)}
              </section>
            )}
            {own && (
              <section className="panel" aria-labelledby="who">
                <h2 id="who" className="sech">Who&rsquo;s registered</h2>
                {registrants.length ? <ul className="plain">{registrants.map((r) => <li key={r.userId}>{r.user.name} <span className="muted small">· {r.org.name}</span></li>)}</ul> : <p className="muted">No one yet.</p>}
              </section>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
