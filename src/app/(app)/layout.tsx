import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { canEditCampaignData, canManageTeam, canSeeLeadership, seesAllProspects } from "@/lib/permissions";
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
  const links = [
    { href: "/dashboard", label: "Overview" },
    { href: "/feed", label: "Feed" },
    ...(on("COMMUNITY") ? [{ href: "/community", label: "Community" }] : []),
    ...(on("PIPELINE") ? [{ href: "/pipeline", label: seesAllProspects(s) ? "Pipeline" : "My prospects", also: ["/strategy"] }] : []),
    ...(staff && on("GIFTS") ? [{ href: "/gifts", label: "Gifts" }] : []),
    ...(on("LIVE") ? [{ href: "/live", label: "Live", also: ["/meet"] }] : []),
    ...(on("ACADEMY") || on("TRAINING") || on("SIMULATOR") ? [{ href: on("ACADEMY") ? "/learn" : on("TRAINING") ? "/training" : "/simulator", label: "Learn", also: ["/learn", "/training", "/simulator"] }] : []),
    { href: "/podcast", label: "Podcast" },
    ...(on("NEWS") ? [{ href: "/news", label: "Publications" }] : []),
    ...(on("JOBS") ? [{ href: "/jobs", label: "Jobs" }] : []),
    { href: "/team", label: "Team" },
    ...(on("LEADERSHIP") && canSeeLeadership(s) ? [{ href: "/leadership", label: "Leadership" }] : []),
    ...(canManageTeam(s.role) ? [{ href: "/settings", label: "Settings" }] : []),
  ];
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
      <NavLinks links={links} />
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
