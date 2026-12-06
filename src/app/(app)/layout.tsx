import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { canEditCampaignData, canManageTeam, canSeeLeadership, canSeeTeamActivity, seesAllProspects } from "@/lib/permissions";
import { ensureOrgSlug } from "@/lib/slug";
import { NavLinks } from "@/components/NavLinks";
import { Logo } from "@/components/Logo";
import { Heartbeat } from "@/components/Heartbeat";
import { logout } from "../actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const slug = await ensureOrgSlug(s.org.id);
  const staff = canEditCampaignData(s.role);
  const on = (f: (typeof s.org.features)[number]) => s.org.features.includes(f);
  type Tab = { href: string; label: string };
  const tabs = (...t: (Tab | false)[]) => t.filter(Boolean) as Tab[];
  // Eight sections; each section's own tabs appear underneath when it's open.
  const sections = [
    { label: "Your week", tabs: tabs({ href: "/dashboard", label: "Your week" }) },
    { label: "Feed", tabs: tabs({ href: "/feed", label: "News and posts" }, on("COMMUNITY") && { href: "/community", label: "Community discussions" }) },
    { label: seesAllProspects(s) ? "Donors" : "My prospects", tabs: tabs(on("PIPELINE") && { href: "/pipeline", label: seesAllProspects(s) ? "Pipeline" : "My prospects" }, staff && { href: "/campaign", label: "Campaign progress" }, staff && on("GIFTS") && { href: "/gifts", label: "Gifts" }, on("STRATEGIST") && staff && { href: "/strategy", label: "AI strategist" }) },
    {
      label: "Learn and Connect",
      tabs: tabs(
        on("ACADEMY") && { href: "/learn", label: "CC Academy" },
        on("ACADEMY") && { href: "/learn/vehicles", label: "Giving vehicles" },
        on("ACADEMY") && { href: "/learn/scenarios", label: "Scenarios" },
        on("SIMULATOR") && { href: "/simulator", label: "Donor simulator" },
        { href: "/learn/videos", label: "Video trainings" },
        on("LIVE") && { href: "/live", label: "Live calendar" },
        on("LIVE") && { href: "/meet", label: "Conversations" },
        { href: "/directory", label: "Peer directory" },
      ),
    },
    { label: "Jobs", tabs: tabs(on("JOBS") && { href: "/jobs", label: "Jobs" }) },
    { label: "Team", tabs: tabs({ href: "/team", label: "Your team" }, (canManageTeam(s.role) || canSeeTeamActivity(s)) && { href: "/team/readiness", label: "Readiness" }, (canManageTeam(s.role) || canSeeTeamActivity(s)) && { href: "/team/results", label: "Results" }, on("LEADERSHIP") && canSeeLeadership(s) && { href: "/leadership", label: "Leadership view" }) },
    { label: "Campaign site", tabs: tabs({ href: "/site", label: "Public page" }, on("NEWS") && { href: "/news", label: "Stories" }, { href: "/podcast", label: "Podcast" }) },
    { label: "Settings", tabs: tabs(canManageTeam(s.role) && { href: "/settings", label: "Settings" }) },
  ].filter((x) => x.tabs.length);
  return (
    <>
      <header className="top apphead">
        <div className="wrap hrow">
          <Link href="/dashboard" className="brandlink" aria-label="The Comprehensive Campaign, overview">
            <Logo light sub={s.org.name} />
          </Link>
          <div className="who">
            {s.user.superAdmin && <Link href="/admin" className="btn sm hot">CC Admin</Link>}
            {on("NEWS") && <a href={`/c/${slug}`} target="_blank" rel="noopener" className="publink">Public page ↗</a>}
            <Link href="/profile" className="publink">{s.user.name}</Link>
            <span className="muted small">{ROLE_LABEL[s.role]}</span>
            <form action={logout}>
              <button type="submit" className="btn ghost sm">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <NavLinks sections={sections} />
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
