"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/pilots", label: "Pilots and traction" },
  { href: "/admin/videos", label: "Videos" },
  { href: "/admin/orgs", label: "Organizations" },
  { href: "/admin/people", label: "People and time" },
  { href: "/admin/groups", label: "Groups" },
  { href: "/admin/trainings", label: "Free trainings" },
  { href: "/admin/content", label: "Moderation" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="adminbar" aria-label="CC admin">
      <div className="wrap">
        <span className="kicker">CC Admin</span>
        {LINKS.map((l) => {
          const on = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
          return <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}>{l.label}</Link>;
        })}
      </div>
    </nav>
  );
}
