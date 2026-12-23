import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { loadCampaign } from "@/lib/data";
import { toDateInput } from "@/lib/dates";
import { canManageTeam } from "@/lib/permissions";
import { saveCampaign } from "../../actions";
import { saveOfficerKnowledge } from "../../content-actions";
import { saveOrgPrefs } from "../../profile-actions";
import { setOrgMfaRule } from "../../mfa-actions";
import { ensureOrgSlug } from "@/lib/slug";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";

export const metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const s = await requireSession(canManageTeam);
  const { welcome } = await searchParams;
  const c = await loadCampaign(s.org.id);
  const donors = s.org.features.includes("PIPELINE");
  const slug = await ensureOrgSlug(s.org.id);
  const org = await db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { mfaRequired: true, tagline: true, emailDomain: true, rosterPublic: true, caseStatement: true, talkingPoints: true, strategyNotes: true } });
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  const rows = [...c.priorities.map((p) => ({ id: p.id, name: p.name, goal: String(p.goal) })), { id: "", name: "", goal: "" }, { id: "", name: "", goal: "" }];
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh">
          <div>
            <h1>{!donors ? "Settings" : welcome ? "Set up your campaign" : "Campaign settings"}</h1>
            <p className="muted">
              {!donors
                ? "Your organization's name, and who can see your team."
                : welcome
                ? "Your account is ready. Set your goal, dates and priorities. The gift range chart is built from your goal."
                : "Changing the goal rebuilds the gift range chart. Clear a priority's name to remove it."}
            </p>
          </div>
        </div>
        <div className="panel">
          <ActionForm action={saveCampaign} submitLabel="Save settings" footer={welcome ? <a href="/dashboard">Go to overview</a> : undefined}>
            <Field name="orgName" label="Organization name" defaultValue={s.org.name} wide required />
            {donors ? (
              <>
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
              </>
            ) : (
              <>
                {/* Training package: no campaign to set up, so the campaign fields stay as they are. */}
                <input type="hidden" name="name" value={c.name} />
                <input type="hidden" name="goal" value={c.goal} />
                <input type="hidden" name="start" value={toDateInput(c.startDate)} />
                <input type="hidden" name="end" value={toDateInput(c.endDate)} />
              </>
            )}
          </ActionForm>
        </div>
        {s.org.features.includes("SIMULATOR") && (
          <div className="panel" style={{ marginTop: 20 }} id="officer">
            <div className="ph"><h2>What the officer and strategist know</h2></div>
            <p className="small muted">The AI development officer (&ldquo;Switch seats&rdquo;) and the video strategist use what you write here, along with your campaign, priorities, impact stories and your own courses. The strategist also brings general knowledge of the profession. This stays private to your team.</p>
            <ActionForm action={saveOfficerKnowledge} submitLabel="Save">
              <Field name="caseStatement" label="Why this campaign" type="textarea" defaultValue={org.caseStatement} wide hint="Two or three short paragraphs: the need, what the campaign will change, and why now." />
              <Field name="talkingPoints" label="Talking points" type="textarea" defaultValue={org.talkingPoints} wide hint="For example: endowed scholarships start at $50,000 and can be pledged over five years; naming a lab is $250,000; we accept stock, IRA rollovers and bequests." />
              <Field name="strategyNotes" label="Anything else the strategist should know about your institution" type="textarea" defaultValue={org.strategyNotes} wide hint="Policies, structure and goals: for example, gift acceptance rules, giving societies and their levels, this year's goals and metrics (visits, proposals, dollars), who approves proposals, how prospects are assigned, key dates, colleges and their priorities. No donor names or private details." />
            </ActionForm>
          </div>
        )}
        {(s.role === "OWNER" || s.role === "ADMIN") && (
          <div className="panel" style={{ marginTop: 20 }} id="mfa">
            <div className="ph"><h2>Two-step sign-in</h2></div>
            <p className="small muted">A code from an authenticator app as well as the password. People it applies to are asked to set it up the next time they use the app.</p>
            <ActionForm action={setOrgMfaRule} submitLabel="Save">
              <Field name="rule" label="Who must use it" type="select" defaultValue={org.mfaRequired} options={[["none", "Optional for everyone"], ["admins", "Required for owners and admins"], ["all", "Required for everyone"]]} wide />
            </ActionForm>
          </div>
        )}
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="ph"><h2>Your data</h2><Link href="/settings/data">Download it and see who accessed research →</Link></div>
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
