import { requireSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { canEditCampaignData, canManageBilling, canManageTeam } from "@/lib/permissions";
import { NavLinks } from "@/components/NavLinks";
import { logout } from "../actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const links = [
    { href: "/dashboard", label: "Overview" },
    { href: "/pipeline", label: canEditCampaignData(s.role) ? "Donor pipeline" : "My prospects" },
    ...(canEditCampaignData(s.role) ? [{ href: "/gifts", label: "Gifts" }] : []),
    ...(canManageTeam(s.role) ? [{ href: "/team", label: "Team" }, { href: "/settings", label: "Settings" }] : []),
    ...(canManageBilling(s.role) ? [{ href: "/billing", label: "Plan" }] : []),
  ];
  return (
    <>
      <header className="top" style={{ padding: "14px max(4vw,16px)" }}>
        <div className="wrap hrow" style={{ alignItems: "center" }}>
          <a href="/dashboard" className="brand">{s.org.name}</a>
          <div className="who">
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
