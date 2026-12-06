"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Tab = { href: string; label: string };
type Section = { label: string; tabs: Tab[] };

const matches = (path: string, href: string) => path === href || path.startsWith(href + "/");

/** The main sections, and the open section's tabs underneath (the longest matching link wins). */
export function NavLinks({ sections }: { sections: Section[] }) {
  const path = usePathname();
  let best: { s: number; t: number; len: number } | null = null;
  sections.forEach((s, i) => s.tabs.forEach((t, j) => {
    if (matches(path, t.href) && (!best || t.href.length > best.len)) best = { s: i, t: j, len: t.href.length };
  }));
  const cur = best as { s: number; t: number } | null;
  const open = cur ? sections[cur.s] : null;
  return (
    <nav className="tabs" aria-label="Sections">
      <div className="wrap tabrow">
        {sections.map((s, i) => (
          <Link key={s.label} href={s.tabs[0].href} aria-current={cur?.s === i ? "page" : undefined}>{s.label}</Link>
        ))}
      </div>
      {open && open.tabs.length > 1 && (
        <div className="wrap tabrow subtabs" aria-label={open.label}>
          {open.tabs.map((t, j) => (
            <Link key={t.href} href={t.href} aria-current={cur?.t === j ? "page" : undefined}>{t.label}</Link>
          ))}
        </div>
      )}
    </nav>
  );
}
