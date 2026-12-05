import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff, LEVEL_ACCESS, LEVEL_EXAMPLES, LEVEL_LABEL, LEVELS, TEAMS } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/format";
import { ActionForm } from "@/components/ActionForm";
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
            <h1>{welcome ? `Welcome, ${m.user.name.split(" ")[0]}` : "Your profile"}</h1>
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
                label="Seniority"
                type="select"
                defaultValue={m.seniority ?? ""}
                options={[["", "Choose one"], ...LEVELS.map((l): [string, string] => [l, `${LEVEL_LABEL[l]}: ${LEVEL_EXAMPLES[l]}`])]}
                required
              />
            ) : (
              <input type="hidden" name="seniority" value="" />
            )}
            <Field name="yearsExperience" label="Years of experience in fundraising" type="number" defaultValue={m.user.yearsExperience ?? ""} />
            <Field name="credentials" label="Credentials" defaultValue={m.user.credentials} hint="For example: CFRE, MBA, CAP" />
            <Field name="bio" label="About you" type="textarea" wide defaultValue={m.user.bio} />
          </ActionForm>
        </div>
        <div className="panel" style={{ marginTop: 20 }}>
          <h2 className="sech">Your access</h2>
          <p><b>{ROLE_LABEL[m.role]}</b>{staff ? <> · <b>{LEVEL_LABEL[m.level]}</b> access</> : null}</p>
          <p className="muted">{staff ? LEVEL_ACCESS[m.level] : "The prospects assigned to you, training, community and news."}</p>
          {staff && m.seniority && m.seniority !== m.level && (
            <p className="small muted" style={{ marginTop: 8 }}>You entered {LEVEL_LABEL[m.seniority].toLowerCase()}. An admin on your team approves access levels.</p>
          )}
        </div>
      </div>
    </main>
  );
}
