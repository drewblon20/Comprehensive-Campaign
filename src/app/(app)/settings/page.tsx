import { requireSession } from "@/lib/auth";
import { loadCampaign } from "@/lib/data";
import { toDateInput } from "@/lib/dates";
import { canManageTeam } from "@/lib/permissions";
import { saveCampaign } from "../../actions";
import { savePublicPage } from "../../content-actions";
import { saveOrgPrefs } from "../../profile-actions";
import { ensureOrgSlug } from "@/lib/slug";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";

export const metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const s = await requireSession(canManageTeam);
  const { welcome } = await searchParams;
  const c = await loadCampaign(s.org.id);
  const slug = await ensureOrgSlug(s.org.id);
  const org = await db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { tagline: true, emailDomain: true, rosterPublic: true } });
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const rows = [...c.priorities.map((p) => ({ id: p.id, name: p.name, goal: String(p.goal) })), { id: "", name: "", goal: "" }, { id: "", name: "", goal: "" }];
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh">
          <div>
            <h1>{welcome ? "Set up your campaign" : "Campaign settings"}</h1>
            <p className="muted">
              {welcome
                ? "Your account is ready. Set your goal, dates and priorities. The gift range chart is built from your goal."
                : "Changing the goal rebuilds the gift range chart. Clear a priority's name to remove it."}
            </p>
          </div>
        </div>
        <div className="panel">
          <ActionForm action={saveCampaign} submitLabel="Save settings" footer={welcome ? <a href="/dashboard">Go to overview</a> : undefined}>
            <Field name="orgName" label="Organization name" defaultValue={s.org.name} wide required />
            <Field name="name" label="Campaign name" defaultValue={c.name} wide required />
            <Field name="goal" label="Overall goal ($)" type="number" defaultValue={c.goal} required />
            <span />
            <Field name="start" label="Start date" type="date" defaultValue={toDateInput(c.startDate)} required />
            <Field name="end" label="End date" type="date" defaultValue={toDateInput(c.endDate)} required />
            <fieldset>
              <legend>Priorities</legend>
              <p className="muted small" style={{ marginBottom: 10 }}>What the campaign funds, each with its own goal. Use the blank rows to add more.</p>
              {rows.map((r, i) => (
                <div className="prow" key={r.id || `new${i}`}>
                  <input type="hidden" name="pid" value={r.id} />
                  <input name="pname" defaultValue={r.name} placeholder="Priority name" aria-label={`Priority ${i + 1} name`} />
                  <input name="pgoal" defaultValue={r.goal} placeholder="Goal ($)" inputMode="decimal" aria-label={`Priority ${i + 1} goal`} />
                </div>
              ))}
            </fieldset>
          </ActionForm>
        </div>
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="ph"><h2>Public campaign page</h2><a href={`/c/${slug}`} target="_blank" rel="noopener">View page ↗</a></div>
          <p className="muted" style={{ marginBottom: 14 }}>
            Donors see your progress, priorities, published news, podcast episodes and public live events here. Gifts and donor names are never shown.
          </p>
          <ActionForm action={savePublicPage} submitLabel="Save public page">
            <Field name="slug" label="Web address" defaultValue={slug} wide required hint={`${base}/c/your-address`} />
            <Field name="tagline" label="One-line description" defaultValue={org.tagline} wide hint="For example: Building a learning center and scholarships for the next generation." />
          </ActionForm>
        </div>
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="ph"><h2>Team and directory</h2></div>
          <ActionForm action={saveOrgPrefs} submitLabel="Save">
            <Field name="emailDomain" label="Work email domain" defaultValue={org.emailDomain} wide hint="Staff invites must use this domain, for example riverside.org. Separate several with commas. Leave empty to allow any address." />
            <label className="check wide">
              <input type="checkbox" name="rosterPublic" defaultChecked={org.rosterPublic} />
              <span><b>Show our roster in the nonprofit directory.</b> Other organizations on The Comprehensive Campaign can see your team members&rsquo; names, titles, teams, seniority, experience and credentials. Email addresses are never shown.</span>
            </label>
          </ActionForm>
        </div>
      </div>
    </main>
  );
}
