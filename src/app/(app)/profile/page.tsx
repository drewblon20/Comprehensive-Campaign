import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { isStaff, LEVEL_ACCESS, TEAMS } from "@/lib/permissions";
import { TIERS, tierName } from "@/lib/hierarchy";
import { ROLE_LABEL, firstName } from "@/lib/format";
import { ActionForm } from "@/components/ActionForm";
import { setDigest } from "@/app/account-actions";
import { Field } from "@/components/Field";
import { saveProfile } from "../../profile-actions";

export const metadata = { title: "Your profile" };

export default async function Profile({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const s = await requireSession();
  const { welcome } = await searchParams;
  const m = await db.membership.findUniqueOrThrow({ where: { userId_orgId: { userId: s.user.id, orgId: s.org.id } }, include: { user: true } });
  const staff = isStaff(m.role);
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh">
          <div>
            <h1>{welcome ? `Welcome, ${firstName(m.user.name)}` : "Your profile"}</h1>
            <p className="muted">{welcome ? "Set up your profile so your team, and other nonprofits if your roster is public, know who you are." : "Shown to your team, and to other organizations if your roster is public."}</p>
          </div>
        </div>
        <div className="panel">
          <ActionForm action={saveProfile} submitLabel="Save profile">
            <Field name="name" label="Full name" defaultValue={m.user.name} required autoComplete="name" />
            <Field name="title" label="Job title" defaultValue={m.title} required hint="For example: Director of Major Gifts" />
            <label className="field" htmlFor="f_team">
              <span>Team</span>
              <input id="f_team" name="team" list="teams" defaultValue={m.team} required />
              <datalist id="teams">{TEAMS.map((t) => <option key={t} value={t} />)}</datalist>
            </label>
            {staff ? (
              <Field
                name="seniority"
                label="Seniority (advancement tier)"
                type="select"
                defaultValue={m.seniorityTier ? String(m.seniorityTier) : ""}
                options={[["", "Choose one"], ...TIERS.slice().reverse().map((t): [string, string] => [String(t.n), `${t.n}. ${t.name}: ${t.titles.slice(0, 2).join(", ")}`])]}
                hint="Not sure? See the advancement roles guide below."
                required
              />
            ) : (
              <input type="hidden" name="seniority" value="" />
            )}
            <Field name="yearsExperience" label="Years of experience in fundraising" type="number" defaultValue={m.user.yearsExperience ?? ""} />
            <Field name="credentials" label="Credentials" defaultValue={m.user.credentials} hint="For example: CFRE, MBA, CAP" />
            <Field name="location" label="Where you're based" defaultValue={m.user.location} hint="City, State" />
            <Field name="education" label="Education" defaultValue={m.user.education} hint="For example: BA, Ohio State; MPA, Indiana" />
            <Field name="specialties" label="What you're known for" wide defaultValue={m.user.specialties} hint="Comma-separated: major gifts, planned giving, corporate partnerships, grateful patients" />
            <Field name="highlights" label="Career highlights" type="textarea" wide defaultValue={m.user.highlights} hint="Campaigns, gifts or programs you're proud of. No donor names." />
            <Field name="languages" label="Languages" defaultValue={m.user.languages} />
            <Field name="linkedinUrl" label="LinkedIn" defaultValue={m.user.linkedinUrl} hint="https://www.linkedin.com/in/…" />
            <Field name="bio" label="About you" type="textarea" wide defaultValue={m.user.bio} />
            <label className="check wide">
              <input type="checkbox" name="mentorAvailable" defaultChecked={m.user.mentorAvailable} />
              <span><b>Open to mentoring.</b> Newer colleagues on your team can see you&rsquo;re happy to help.</span>
            </label>
            <label className="check wide">
              <input type="checkbox" name="openToTalk" defaultChecked={m.user.openToTalk} />
              <span><b>Open to conversation requests.</b> People at other organizations can ask you for a short video conversation to learn from you.</span>
            </label>
            <fieldset className="field wide talkrange">
              <legend>Who can request a conversation with you</legend>
              <p className="small muted">Your seniority above is your own level. This is separate: it sets which levels of professionals at other organizations see you as available and can send you a request.</p>
              <div className="row2">
                <label>From tier<select name="talkMin" defaultValue={String(m.user.talkMinTier)}>{TIERS.map((t) => <option key={t.n} value={t.n}>{t.n}. {t.name}</option>)}</select></label>
                <label>To tier<select name="talkMax" defaultValue={String(m.user.talkMaxTier)}>{TIERS.map((t) => <option key={t.n} value={t.n}>{t.n}. {t.name}</option>)}</select></label>
              </div>
            </fieldset>
            <Field name="talkTopics" label="Topics you can speak to" wide defaultValue={m.user.talkTopics} hint="Comma-separated, for example: planned giving, giving days, building a campaign cabinet" />
          </ActionForm>
        </div>
        <div className="panel" style={{ marginTop: 20 }}>
          <h2 className="sech">Your access</h2>
          <p><b>{ROLE_LABEL[m.role]}</b>{staff ? <> · <b>{tierName(m.tier)}</b></> : null}</p>
          <p className="muted">{staff ? LEVEL_ACCESS[m.level] : "The prospects assigned to you, training, community and news."}</p>
          {staff && m.seniorityTier && m.seniorityTier !== m.tier && (
            <p className="small muted" style={{ marginTop: 8 }}>You entered tier {m.seniorityTier}. An admin on your team approves tiers.</p>
          )}
          <p className="small" style={{ marginTop: 8 }}><Link href="/roles">How the advancement tiers and areas work</Link></p>
        </div>
        <div className="panel" style={{ marginTop: 20 }}>
          <h2 className="sech">Email</h2>
          <form action={setDigest} className="tools">
            <div className="checks">
              <label className="check"><input type="checkbox" name="digest" defaultChecked={m.user.emailDigest} /> <span>&ldquo;Your week&rdquo; every Monday: my next moves, assigned learning and upcoming live sessions</span></label>
              <label className="check"><input type="checkbox" name="notifyFollowUp" defaultChecked={m.user.notifyFollowUp} /> <span>Donor reminders every Monday: follow-ups due this week and overdue (with each donor&rsquo;s key facts), donor events you invited people to, and last week&rsquo;s events to log who came</span></label>
              <label className="check"><input type="checkbox" name="notifyEvents" defaultChecked={m.user.notifyEvents} /> <span>Live sessions: a confirmation when I register and a reminder the day before</span></label>
              <label className="check"><input type="checkbox" name="notifyAssign" defaultChecked={m.user.notifyAssign} /> <span>When someone assigns me learning or a prospect</span></label>
              <label className="check"><input type="checkbox" name="notifyMention" defaultChecked={m.user.notifyMention} /> <span>When someone replies to or mentions me in a discussion</span></label>
              <label className="check"><input type="checkbox" name="notifyMeeting" defaultChecked={m.user.notifyMeeting} /> <span>When someone requests a conversation with me</span></label>
            </div>
            <button className="btn sm">Save</button>
          </form>
        </div>
      </div>
    </main>
  );
}
