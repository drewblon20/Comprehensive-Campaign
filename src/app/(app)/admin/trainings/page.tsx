import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureDefaultSources } from "@/lib/trainings";
import { AREAS } from "@/lib/training-feed";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { addTraining, checkSourcesNow, approveTraining, rejectTraining, deleteSource, removeTraining, saveSource, toggleSource } from "../../../training-actions";

export const metadata = { title: "Free trainings · CC Admin" };
export const maxDuration = 60;

const ET = { timeZone: "America/New_York" } as const;
const when = (d: Date) => `${d.toLocaleDateString("en-US", { ...ET, weekday: "short", month: "short", day: "numeric", year: "numeric" })}, ${d.toLocaleTimeString("en-US", { ...ET, hour: "numeric", minute: "2-digit" })} ET`;
const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return u; } };
const AREA_OPTS: [string, string][] = [["", "Area: not set"], ...AREAS.map(([n]): [string, string] => [n, n])];

export default async function AdminTrainings() {
  await requireSuperAdmin();
  await ensureDefaultSources();
  const now = new Date();
  const [pending, approved, sources, rejected] = await Promise.all([
    db.externalTraining.findMany({ where: { status: "PENDING", startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, include: { source: { select: { name: true } } } }),
    db.externalTraining.findMany({ where: { status: "APPROVED", startsAt: { gte: now } }, orderBy: { startsAt: "asc" } }),
    db.trainingSource.findMany({ orderBy: { name: "asc" } }),
    db.externalTraining.count({ where: { status: "REJECTED", startsAt: { gte: now } } }),
  ]);
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Free live trainings</h1>
            <p className="muted">Free live webinars and streams from across the field. Each morning the sources below are checked for upcoming free live sessions. Nothing reaches partner schools until you approve it. Approved trainings appear on the Live calendar for every employee of a partner school with Live turned on, and link to the host's own registration page.</p>
          </div>
          <ActionForm action={checkSourcesNow} submitLabel="Check all sources now" className="form inline"><span /></ActionForm>
        </div>

        <section aria-labelledby="pq" style={{ marginBottom: 28 }}>
          <h2 id="pq" className="teamh">Waiting for your review ({pending.length})</h2>
          {pending.length ? (
            <div className="tqueue">
              {pending.map((t) => (
                <article key={t.id} className="panel tq">
                  <div>
                    <h3>{t.title}</h3>
                    <p className="small muted">{t.host} · {when(t.startsAt)}{t.durationMinutes ? ` · ${t.durationMinutes} min` : ""} · {t.free === true ? "Free" : "Price not stated, check before approving"}{t.source ? ` · found on ${t.source.name}` : ""}</p>
                    {t.description && <p className="small">{t.description}</p>}
                    <p className="small"><a href={t.url} target="_blank" rel="noopener noreferrer">Open the host's page on {host(t.url)} ↗</a></p>
                  </div>
                  <form action={approveTraining} className="tqact">
                    <input type="hidden" name="id" value={t.id} />
                    <label className="sr" htmlFor={"a" + t.id}>Area</label>
                    <select id={"a" + t.id} name="area" defaultValue={t.area}>{AREA_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                    <button className="btn sm">Approve</button>
                    <button className="btn ghost sm" formAction={rejectTraining}>Reject</button>
                  </form>
                </article>
              ))}
            </div>
          ) : <p className="empty panel">Nothing waiting. New finds appear here after the morning check.{rejected ? ` ${rejected} upcoming ${rejected === 1 ? "training was" : "trainings were"} rejected.` : ""}</p>}
        </section>

        <div className="grid2">
          <section aria-labelledby="ap">
            <h2 id="ap" className="teamh">On the Live calendar ({approved.length})</h2>
            {approved.length ? (
              <table className="stack">
                <thead><tr><th>Training</th><th>When</th><th><span className="sr">Remove</span></th></tr></thead>
                <tbody>
                  {approved.map((t) => (
                    <tr key={t.id}>
                      <td><a href={t.url} target="_blank" rel="noopener noreferrer">{t.title}</a><br /><span className="small muted">{t.host}{t.area ? ` · ${t.area}` : ""}</span></td>
                      <td className="small">{when(t.startsAt)}</td>
                      <td><form action={removeTraining}><input type="hidden" name="id" value={t.id} /><button className="btn ghost sm">Remove</button></form></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty panel">None approved yet.</p>}
          </section>
          <section className="panel" aria-labelledby="add">
            <h2 id="add" className="sech">Add one yourself</h2>
            <p className="small muted">Heard about a free live session? Add it here. It goes straight onto the calendar.</p>
            <ActionForm action={addTraining} submitLabel="Add to the calendar" className="form one">
              <Field name="title" label="Title" required />
              <Field name="host" label="Host" required hint="For example: CASE District VI" />
              <Field name="url" label="Registration link" required />
              <Field name="date" label="Date" type="date" required />
              <Field name="time" label="Start time (Eastern)" required hint="24-hour, for example 14:00" />
              <Field name="minutes" label="Length in minutes" type="number" />
              <Field name="area" label="Area" type="select" options={AREA_OPTS} />
              <Field name="description" label="Short description" type="textarea" />
            </ActionForm>
          </section>
        </div>

        <section aria-labelledby="src" style={{ marginTop: 28 }}>
          <h2 id="src" className="teamh">Sources</h2>
          <p className="small muted">Events pages or calendar (.ics) feeds. We read the event details sites publish for search engines, respect each site's robots.txt and only link back. A page that shows no results may load its events in a way we can't read: add the site's .ics feed instead if it has one, or add its trainings by hand.</p>
          <table className="stack">
            <thead><tr><th>Source</th><th>Last check</th><th>Result</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.id} className={s.active ? "" : "muted"}>
                  <td>{s.name}<br /><a className="small" href={s.url} target="_blank" rel="noopener noreferrer">{host(s.url)}</a></td>
                  <td className="small">{s.lastCheckedAt ? when(s.lastCheckedAt) : "Not yet"}</td>
                  <td className="small">{!s.lastCheckedAt ? "—" : s.lastError ? s.lastError : `${s.lastFound} upcoming free live ${s.lastFound === 1 ? "session" : "sessions"}`}</td>
                  <td className="tools">
                    <form action={toggleSource}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={s.active ? "0" : "1"} /><button className="btn ghost sm">{s.active ? "Pause" : "Resume"}</button></form>
                    <form action={deleteSource}><input type="hidden" name="id" value={s.id} /><button className="btn ghost sm">Remove</button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="panel" style={{ marginTop: 14 }}>
            <h3 className="sech">Add a source</h3>
            <ActionForm action={saveSource} submitLabel="Add source" className="form">
              <Field name="srcName" label="Name" required />
              <Field name="srcUrl" label="Events page or .ics feed" required />
            </ActionForm>
          </div>
        </section>
      </div>
    </main>
  );
}
