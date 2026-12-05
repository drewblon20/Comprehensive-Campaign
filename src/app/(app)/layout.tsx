import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { canEditCampaignData, canManageTeam } from "@/lib/permissions";
import { ensureOrgSlug } from "@/lib/slug";
import { NavLinks } from "@/components/NavLinks";
import { Logo } from "@/components/Logo";
import { logout } from "../actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const slug = await ensureOrgSlug(s.org.id);
  const staff = canEditCampaignData(s.role);
  const links = [
    { href: "/dashboard", label: "Overview" },
    { href: "/feed", label: "Feed" },
    { href: "/community", label: "Community" },
    { href: "/pipeline", label: staff ? "Pipeline" : "My prospects" },
    ...(staff ? [{ href: "/gifts", label: "Gifts" }] : []),
    { href: "/podcast", label: "Podcast" },
    { href: "/news", label: "News" },
    { href: "/live", label: "Live" },
    { href: "/training", label: "Training" },
    ...(canManageTeam(s.role) ? [{ href: "/team", label: "Team" }, { href: "/settings", label: "Settings" }] : []),
  ];
  return (
    <>
      <header className="top apphead">
        <div className="wrap hrow">
          <Link href="/dashboard" className="brandlink" aria-label="The Comprehensive Campaign, overview">
            <Logo light sub={s.org.name} />
          </Link>
          <div className="who">
            <a href={`/c/${slug}`} target="_blank" rel="noopener" className="publink">Public page ↗</a>
            <span className="muted">{s.user.name} · {ROLE_LABEL[s.role]}</span>
            <form action={logout}>
              <button type="submit" className="btn ghost sm">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <NavLinks links={links} />
      {children}
    </>
  );
}
