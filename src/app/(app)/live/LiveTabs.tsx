import Link from "next/link";

export function LiveTabs({ on }: { on: "live" | "meet" }) {
  return (
    <nav className="chips" aria-label="Live sections" style={{ marginBottom: 20 }}>
      <Link href="/live" aria-current={on === "live" ? "page" : undefined}>Calendar and events</Link>
      <Link href="/meet" aria-current={on === "meet" ? "page" : undefined}>Conversations</Link>
    </nav>
  );
}
