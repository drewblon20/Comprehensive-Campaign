import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { isFundraisingJob, JOB_AREAS, jobArea } from "@/lib/jobs";
import { SENIORITY, SECTORS, seniorityOf, sectorOf, stateOf } from "@/lib/job-tags";
import { postJob, deleteJob } from "../../jobs-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Jobs" };

const SEN_LABEL: Record<string, string> = Object.fromEntries(SENIORITY.map((x) => [x.key, x.label.split(" (")[0]]));
const SEC_LABEL: Record<string, string> = { ...Object.fromEntries(SECTORS.map((x) => [x.key, x.label])), other: "Other nonprofits" };
const DAY = 864e5;
const AREA_LABEL: Record<string, string> = { ...Object.fromEntries(JOB_AREAS.map((a) => [a.key, a.label])), other: "Other nonprofit roles" };

export default async function Jobs({ searchParams }: { searchParams: Promise<{ area?: string; q?: string; level?: string; sector?: string; state?: string }> }) {
  const s = await requireFeature("JOBS");
  const sp = await searchParams;
  const area = sp.area && AREA_LABEL[sp.area] ? sp.area : "";
  const level = sp.level && SEN_LABEL[sp.level] ? sp.level : "";
  const sector = sp.sector && SEC_LABEL[sp.sector] ? sp.sector : "";
  const state = (sp.state ?? "").slice(0, 10);
  const q = (sp.q ?? "").trim().slice(0, 60).toLowerCase();
  const rows = await db.job.findMany({ where: { postedAt: { gte: new Date(Date.now() - 31 * DAY) } }, orderBy: { postedAt: "desc" }, take: 3000 });
  // Older rows were split at " at " ("University of X" / "Y: Title"); put them back together.
  const fixed = rows.map((j) => {
    const m = /^([^:]{2,120}):\s+(.+)$/.exec(j.employer);
    return m && !j.title.includes(":") ? { ...j, employer: `${j.title} at ${m[1]}`, title: m[2] } : j;
  }).filter((j) => j.postedById || isFundraisingJob(j.title));
  const all = fixed.map((j) => ({ ...j, area: jobArea(j.title), level: seniorityOf(j.title), sector: sectorOf(`${j.employer} ${j.title} ${j.summary ?? ""}`), state: stateOf(j.location ?? "") }));
  const match = (j: (typeof all)[number], skip?: string) =>
    (skip === "area" || !area || j.area === area) &&
    (skip === "level" || !level || j.level === level) &&
    (skip === "sector" || !sector || j.sector === sector) &&
    (skip === "state" || !state || j.state === state) &&
    (!q || `${j.title} ${j.employer} ${j.location ?? ""}`.toLowerCase().includes(q));
  const count = (key: "area" | "level" | "sector" | "state") => {
    const m = new Map<string, number>();
    for (const j of all) if (match(j, key)) m.set(j[key], (m.get(j[key]) ?? 0) + 1);
    return m;
  };
  const areaN = count("area"), levelN = count("level"), sectorN = count("sector"), stateN = count("state");
  const jobs = all.filter((j) => match(j));
  const shown = jobs.slice(0, 200);
  const states = [...stateN.entries()].filter(([k]) => k).sort((a, b) => (a[0] === "Remote" ? -1 : b[0] === "Remote" ? 1 : a[0].localeCompare(b[0])));
  const canPost = canManageTeam(s.role) || s.user.superAdmin;
  const filtered = Boolean(area || level || sector || state || q);
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Jobs</h1>
            <p className="muted">{all.length.toLocaleString("en-US")} advancement and nonprofit openings posted in the last 31 days, gathered every day from public job boards, plus openings posted by member organizations. Apply on the employer&rsquo;s site.</p>
          </div>
        </div>
        <form className="panel jobfilters" role="search" aria-label="Filter jobs">
          <label>Search<input name="q" defaultValue={sp.q ?? ""} placeholder="Title, employer or city" /></label>
          <label>Area<select name="area" defaultValue={area}>
            <option value="">All areas</option>
            {[...JOB_AREAS.map((a) => a.key), "other"].map((k) => <option key={k} value={k}>{AREA_LABEL[k]} ({areaN.get(k) ?? 0})</option>)}
          </select></label>
          <label>Seniority<select name="level" defaultValue={level}>
            <option value="">All levels</option>
            {SENIORITY.map((x) => <option key={x.key} value={x.key}>{SEN_LABEL[x.key]} ({levelN.get(x.key) ?? 0})</option>)}
          </select></label>
          <label>Type of nonprofit<select name="sector" defaultValue={sector}>
            <option value="">All types</option>
            {[...SECTORS.map((x) => x.key), "other"].map((k) => <option key={k} value={k}>{SEC_LABEL[k]} ({sectorN.get(k) ?? 0})</option>)}
          </select></label>
          <label>Location<select name="state" defaultValue={state}>
            <option value="">Anywhere</option>
            {states.map(([k, n]) => <option key={k} value={k}>{k} ({n})</option>)}
          </select></label>
          <div className="tools"><button className="btn sm">Show jobs</button>{filtered && <Link className="small" href="/jobs">Clear</Link>}</div>
        </form>
        {all.some((j) => j.source === "Adzuna") && <p className="small muted">Some listings: <a href="https://www.adzuna.com" target="_blank" rel="noopener">Jobs by Adzuna</a></p>}
        <p className="small muted" aria-live="polite">{jobs.length.toLocaleString("en-US")} {jobs.length === 1 ? "opening" : "openings"}{jobs.length > shown.length ? `, newest ${shown.length} shown` : ""}</p>
        <div className="grid2">
          <section aria-label="Openings">
            {shown.length ? (
              <ul className="joblist">
                {shown.map((j) => (
                  <li key={j.id} className="panel job">
                    <p className="fmeta">
                      <span className="tag">{AREA_LABEL[j.area] ?? AREA_LABEL.other}</span>
                      <span className="tag soft">{SEN_LABEL[j.level]}</span>
                      {j.sector !== "other" && <span className="tag soft">{SEC_LABEL[j.sector]}</span>}
                      <span className="small muted">{j.source} · <LocalTime iso={j.postedAt.toISOString()} withTime={false} /></span>
                    </p>
                    <h3><a href={j.url} target="_blank" rel="noopener noreferrer nofollow">{j.title}<span className="ext" aria-hidden="true"> ↗</span></a></h3>
                    <p className="small"><b>{j.employer}</b>{j.location ? <> · 📍 {j.location}</> : null}</p>
                    {j.summary && <p className="small muted">{j.summary.length > 260 ? j.summary.slice(0, 257) + "…" : j.summary}</p>}
                    {(j.postedById === s.user.id || (s.user.superAdmin && j.postedById)) && (
                      <form action={deleteJob}><input type="hidden" name="id" value={j.id} /><button className="linkbtn small muted">Remove</button></form>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="empty panel">{filtered ? "No openings match. Loosen a filter or clear them." : "No openings yet. The board fills in after the next daily update."}</p>}
          </section>
          <div className="side">
            {canPost ? (
              <section className="panel" aria-labelledby="post">
                <h2 id="post" className="sech">Post an opening</h2>
                <ActionForm action={postJob} submitLabel="Post opening" className="form one">
                  <Field name="title" label="Job title" required />
                  <Field name="url" label="Link to apply (https://)" required />
                  <Field name="location" label="Location" hint="City, ST (for example Austin, TX) or Remote" />
                  <Field name="summary" label="One or two sentences" type="textarea" />
                </ActionForm>
                <p className="small muted" style={{ marginTop: 8 }}>Listed as {s.org.name}. Openings stay up for 60 days.</p>
              </section>
            ) : (
              <p className="panel small muted">Your organization&rsquo;s admins can post openings here.</p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
