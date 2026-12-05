"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Sections">
      <div className="wrap tabrow">
        {links.map((l) => {
          const on = path === l.href || path.startsWith(l.href + "/");
          return (
            <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}>
              {l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
