import Link from "next/link";
import { canReviewSims } from "@/lib/review";
import { requireSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { canEditCampaignData, canManageTeam, canSeeLeadership, canSeeTeamActivity, seesAllProspects } from "@/lib/permissions";
import { ensureOrgSlug } from "@/lib/slug";
import { NavLinks } from "@/components/NavLinks";
import { Logo } from "@/components/Logo";
import { Heartbeat } from "@/components/Heartbeat";
import { logout } from "../actions";
import { redirect } from "next/navigation";
import { missingPolicies } from "@/lib/policies";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  // Everyone agrees to the current policies before using the platform (owners also accept the DPA).
  if ((await missingPolicies(s.user.id, s.org.id, s.role === "OWNER")).all.length) redirect("/agree");
  const slug = await ensureOrgSlug(s.org.id);
  const staff = canEditCampaignData(s.role);
  const on = (f: (typeof s.org.features)[number]) => s.org.features.includes(f);
  // Essentials: the lightest menu, for organizations that only want the core.
  const core = on("ESSENTIALS");
  type Tab = { href: string; label: string };
  const tabs = (...t: (Tab | false)[]) => t.filter(Boolean) as Tab[];
  // Sections, each with its own tabs underneath when it's open. Kept short on purpose.
  const lead = canManageTeam(s.role) || canSeeTeamActivity(s);
  const sections = [
    { label: "Your week", tabs: tabs({ href: "/dashboard", label: "Your week" }) },
    {
      label: seesAllProspects(s) ? "Donors" : "My prospects",
      tabs: tabs(
        on("PIPELINE") && { href: "/pipeline", label: seesAllProspects(s) ? "Pipeline" : "My prospects" },
        on("PIPELINE") && staff && { href: "/pipeline/asks", label: "Asks" },
        on("PIPELINE") && staff && { href: "/pipeline/stewardship", label: "Stewardship" },
        on("PIPELINE") && { href: "/evaluate", label: "Evaluate donors" },
        on("STRATEGIST") && staff && { href: "/strategy", label: "Research and strategy" },
        on("PIPELINE") && staff && { href: "/campaign", label: "Campaign progress" },
        on("PIPELINE") && staff && on("GIFTS") && { href: "/gifts", label: "Gifts" },
        on("PIPELINE") && staff && { href: "/engage", label: "Ways to engage" },
      ),
    },
    {
      label: "Learn",
      tabs: tabs(
        on("ACADEMY") && { href: "/learn", label: "CC Academy" },
        on("ACADEMY") && { href: "/learn/paths", label: "30-day paths" },
        on("ACADEMY") && { href: "/learn/scenarios", label: "Scenarios" },
        on("SIMULATOR") && { href: "/simulator", label: "Donor simulator" },
        on("SIMULATOR") && on("SIMULATOR_VIDEO") && { href: "/strategist", label: "Strategist" },
        on("ACADEMY") && s.org.content.includes("guide:vehicles") && { href: "/learn/vehicles", label: "Giving vehicles" },
        { href: "/learn/videos", label: "Videos" },
        !core && { href: "/podcast", label: "Podcast" },
        on("TRAINING") && { href: "/training", label: "Our courses" },
        { href: "/learn/guide", label: "Platform guide" },
      ),
    },
    {
      label: "Network",
      tabs: tabs({ href: "/feed", label: "News" }, on("COMMUNITY") && { href: "/community", label: "Discussions" }),
    },
    { label: core ? "Live" : "Live and meetings", tabs: tabs(on("LIVE") && { href: "/live", label: "Live calendar" }, on("LIVE") && !core && { href: "/meet", label: "Conversations" }) },
    { label: "Jobs", tabs: tabs(on("JOBS") && { href: "/jobs", label: "Jobs" }) },
    {
      // Progress: every officer's own page first; team views only for managers and leaders.
      label: "Progress",
      tabs: tabs(
        { href: "/progress", label: "My progress" },
        on("SIMULATOR") && { href: "/progress/history", label: "Practice history" },
        lead && { href: "/team/readiness", label: "Team progress" },
        lead && on("SIMULATOR") && { href: "/team/competency", label: "Skills" },
        on("SIMULATOR") && canReviewSims(s) && { href: "/team/reviews", label: "Expert checks" },
        lead && on("PIPELINE") && { href: "/team/results", label: "Results" },
        on("LEADERSHIP") && canSeeLeadership(s) && { href: "/leadership", label: "Leadership view" },
        { href: "/team", label: "Org chart" },
      ),
    },
    { label: "Settings", tabs: tabs(canManageTeam(s.role) && { href: "/settings", label: "Settings" }, { href: "/profile", label: "Your profile" }, { href: "/profile/security", label: "Sign-in and security" }) },
  ].filter((x) => x.tabs.length);
  return (
    <>
      <header className="top apphead">
        <div className="wrap hrow">
          <Link href="/dashboard" className="brandlink">
            <Logo light sub={s.org.name} />
          </Link>
          <div className="who">
            {s.user.superAdmin && <Link href="/admin" className="btn sm hot">CC Admin</Link>}
            <Link href="/profile" className="publink">{s.user.name}</Link>
            <span className="muted small">{ROLE_LABEL[s.role]}</span>
            <form action={logout}>
              <button type="submit" className="btn ghost sm">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <NavLinks sections={sections} search />
      {!s.profileDone && !s.user.superAdmin && (
        <div className="banner" role="status">
          <div className="wrap">
            <span>Finish your profile so your team knows your title, team and experience.</span>
            <Link href="/profile">Finish profile →</Link>
          </div>
        </div>
      )}
      <Heartbeat />
      {children}
    </>
  );
}
