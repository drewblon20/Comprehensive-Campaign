import Link from "next/link";
import { getSession } from "@/lib/auth";

/** Academy | Team courses | Simulator, showing only the parts this organization has turned on. */
export async function LearnTabs({ on }: { on: "academy" | "vehicles" | "scenarios" | "training" | "simulator" }) {
  const s = await getSession();
  const f = s?.org.features ?? [];
  const tabs = [
    f.includes("ACADEMY") && { key: "academy", href: "/learn", label: "CC Academy" },
    f.includes("ACADEMY") && { key: "vehicles", href: "/learn/vehicles", label: "Giving vehicles" },
    f.includes("ACADEMY") && { key: "scenarios", href: "/learn/scenarios", label: "Scenario practice" },
    f.includes("TRAINING") && { key: "training", href: "/training", label: "Team courses" },
    f.includes("SIMULATOR") && { key: "simulator", href: "/simulator", label: "Donor simulator" },
  ].filter(Boolean) as { key: string; href: string; label: string }[];
  if (tabs.length < 2) return null;
  return (
    <nav className="chips" aria-label="Learning sections" style={{ marginBottom: 20 }}>
      {tabs.map((t) => <Link key={t.key} href={t.href} aria-current={on === t.key ? "page" : undefined}>{t.label}</Link>)}
    </nav>
  );
}
