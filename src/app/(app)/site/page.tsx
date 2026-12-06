import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureOrgSlug } from "@/lib/slug";
import { canManageTeam } from "@/lib/permissions";
import { SITE_SECTIONS } from "@/lib/site";
import { savePublicPage } from "@/app/content-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { CopyLink } from "./CopyLink";

export const metadata = { title: "Public page" };

export default async function Site() {
  const s = await requireSession();
  const slug = await ensureOrgSlug(s.org.id);
  const base = process.env.APP_URL ?? "https://comprehensive-campaign.vercel.app";
  const url = `${base}/c/${slug}`;
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [org, campaign, posts, recent, episodes, views] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { tagline: true, giveUrl: true, caseStatement: true, siteHidden: true } }),
    db.campaign.findUnique({ where: { orgId: s.org.id }, include: { priorities: true } }),
    db.post.count({ where: { orgId: s.org.id, status: "PUBLISHED", kind: { not: "UPDATE" } } }),
    db.post.count({ where: { orgId: s.org.id, status: "PUBLISHED", kind: { not: "UPDATE" }, publishedAt: { gte: since } } }),
    db.episode.count({ where: { orgId: s.org.id, status: "PUBLISHED", audioUrl: { not: "" } } }),
    db.siteView.findMany({ where: { orgId: s.org.id, day: { gte: since } }, select: { count: true } }),
  ]);
  const admin = canManageTeam(s.role);
  const visits = views.reduce((n, v) => n + v.count, 0);
  const checks: { ok: boolean; text: string; fix?: { href: string; label: string } }[] = [
    { ok: !!org.giveUrl, text: "A Give button that goes to your online giving page", fix: { href: "#edit", label: "Add the link" } },
    { ok: org.caseStatement.length >= 200, text: "A case for support: why this campaign, why now", fix: { href: "#edit", label: "Write it" } },
    { ok: !!org.tagline, text: "A one-line description under the campaign name", fix: { href: "#edit", label: "Add one" } },
    { ok: (campaign?.priorities.length ?? 0) >= 2, text: "At least two campaign priorities donors can choose from", fix: { href: "/settings", label: "Add priorities" } },
    { ok: posts >= 3, text: `At least three published stories (${posts} so far)`, fix: { href: "/news/new?kind=DONOR_STORY", label: "Write a donor story" } },
    { ok: recent > 0, text: "A new story in the last 30 days, so the page feels alive", fix: { href: "/news/new", label: "Publish something" } },
  ];
  const score = checks.filter((c) => c.ok).length;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Your public campaign page</h1>
            <p className="muted">The page you send to donors, put in email signatures and link from your website. It shows your progress, what gifts build, your stories, podcast and live events, and a Give button. Gifts and donor names are never shown. Stories and Podcast (the next tabs) are what fill it.</p>
          </div>
          <a href={url} target="_blank" rel="noopener" className="btn">View the page ↗</a>
        </div>
        <div className="kpis">
          <div><span>Visits, last 30 days</span><b>{visits.toLocaleString("en-US")}</b><span>people opening the page</span></div>
          <div><span>Page health</span><b>{score} of {checks.length}</b><span>{score === checks.length ? "Ready to share" : "See what's missing below"}</span></div>
          <div><span>Published stories</span><b>{posts}</b><span>{recent} in the last 30 days</span></div>
          <div><span>Podcast episodes</span><b>{episodes}</b><span>on the page</span></div>
        </div>
        <div className="grid2">
          <div className="stackgap">
            <section className="panel" aria-labelledby="health">
              <h2 id="health" className="sech">Page health</h2>
              <ul className="checklist">
                {checks.map((c) => (
                  <li key={c.text} className={c.ok ? "ok" : ""}>
                    <span aria-hidden="true">{c.ok ? "✓" : "○"}</span>
                    <span>{c.text}</span>
                    {!c.ok && c.fix && admin && <Link href={c.fix.href} className="small">{c.fix.label}</Link>}
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel" aria-labelledby="share">
              <h2 id="share" className="sech">Share it</h2>
              <CopyLink url={url} />
              <p className="small muted" style={{ marginTop: 10 }}>Ideas: add it to every gift officer&rsquo;s email signature, link it in thank-you letters and impact reports, and send it after a visit so the donor can see the progress they&rsquo;re part of.</p>
            </section>
            {admin && (
              <section className="panel" aria-labelledby="edit" id="edit">
                <h2 className="sech">Edit the page</h2>
                <ActionForm action={savePublicPage} submitLabel="Save public page">
                  <Field name="slug" label="Web address" defaultValue={slug} wide required hint={`${base}/c/your-address`} />
                  <Field name="tagline" label="One-line description" defaultValue={org.tagline} wide hint="For example: Building a learning center and scholarships for the next generation." />
                  <Field name="giveUrl" label="Online giving page (https://)" defaultValue={org.giveUrl} wide hint="Where the Give button goes: your existing donation form." />
                  <Field name="caseStatement" label="Why this campaign" type="textarea" defaultValue={org.caseStatement} wide hint="Two or three short paragraphs: the need, what the campaign will change, and why now. Leave a blank line between paragraphs." />
                  <fieldset className="field wide">
                    <legend>Sections to show</legend>
                    {SITE_SECTIONS.map(([k, label]) => (
                      <label key={k} className="check"><input type="checkbox" name={`show_${k}`} defaultChecked={!org.siteHidden.includes(k)} /> <span>{label}</span></label>
                    ))}
                  </fieldset>
                </ActionForm>
              </section>
            )}
          </div>
          <aside className="panel sitepreview" aria-label="Preview">
            <div className="ph"><h2 className="sech" style={{ margin: 0 }}>Preview</h2><a href={url} target="_blank" rel="noopener" className="small">Open ↗</a></div>
            <div className="previewbox"><iframe src={`/c/${slug}`} title="Preview of your public campaign page" loading="lazy" tabIndex={-1} /></div>
          </aside>
        </div>
      </div>
    </main>
  );
}
