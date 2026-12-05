import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { JOB_AREAS } from "@/lib/jobs";
import { postJob, deleteJob } from "../../jobs-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Jobs" };

const AREA_LABEL: Record<string, string> = { ...Object.fromEntries(JOB_AREAS.map((a) => [a.key, a.label])), other: "Other nonprofit roles" };

export default async function Jobs({ searchParams }: { searchParams: Promise<{ area?: string; q?: string }> }) {
  const s = await requireFeature("JOBS");
  const sp = await searchParams;
  const area = sp.area && AREA_LABEL[sp.area] ? sp.area : undefined;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const ci = "insensitive" as const;
  const jobs = await db.job.findMany({
    where: {
      ...(area ? { area } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: ci } }, { employer: { contains: q, mode: ci } }, { location: { contains: q, mode: ci } }] } : {}),
    },
    orderBy: { postedAt: "desc" },
    take: 120,
  });
  const canPost = canManageTeam(s.role) || s.user.superAdmin;
  const href = (a?: string) => `/jobs?${new URLSearchParams({ ...(a ? { area: a } : {}), ...(q ? { q } : {}) })}`;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Jobs</h1>
            <p className="muted">Advancement and nonprofit openings gathered every day from public job boards, plus openings posted by member organizations. Apply on the employer&rsquo;s site.</p>
          </div>
          <form className="tools" role="search">
            {area && <input type="hidden" name="area" value={area} />}
            <input name="q" defaultValue={q} placeholder="Title, employer or city" aria-label="Search jobs" />
            <button className="btn ghost sm">Search</button>
          </form>
        </div>
        <nav className="chips" aria-label="Filter by area" style={{ marginBottom: 16 }}>
          <Link href={href()} aria-current={!area ? "page" : undefined}>All areas</Link>
          {[...JOB_AREAS.map((a) => a.key), "other"].map((k) => <Link key={k} href={href(k)} aria-current={area === k ? "page" : undefined}>{AREA_LABEL[k]}</Link>)}
        </nav>
        <div className="grid2">
          <section aria-label="Openings">
            {jobs.length ? (
              <ul className="joblist">
                {jobs.map((j) => (
                  <li key={j.id} className="panel job">
                    <p className="fmeta"><span className="tag">{AREA_LABEL[j.area] ?? AREA_LABEL.other}</span><span className="small muted">{j.source} · <LocalTime iso={j.postedAt.toISOString()} withTime={false} /></span></p>
                    <h3><a href={j.url} target="_blank" rel="noopener noreferrer nofollow">{j.title}<span className="ext" aria-hidden="true"> ↗</span></a></h3>
                    <p className="small">{[j.employer, j.location].filter(Boolean).join(" · ")}</p>
                    {j.summary && <p className="small muted">{j.summary}</p>}
                    {(j.postedById === s.user.id || (s.user.superAdmin && j.postedById)) && (
                      <form action={deleteJob}><input type="hidden" name="id" value={j.id} /><button className="linkbtn small muted">Remove</button></form>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="empty panel">{q || area ? "No openings match. Try another area or search." : "No openings yet. The board fills in after the next daily update."}</p>}
          </section>
          <div className="side">
            {canPost ? (
              <section className="panel" aria-labelledby="post">
                <h2 id="post" className="sech">Post an opening</h2>
                <ActionForm action={postJob} submitLabel="Post opening" className="form one">
                  <Field name="title" label="Job title" required />
                  <Field name="url" label="Link to apply (https://)" required />
                  <Field name="location" label="Location" hint="City and state, or Remote" />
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
