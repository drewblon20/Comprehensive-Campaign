import Link from "next/link";

export function LiveTabs({ on, hidden }: { on: "live" | "meet"; hidden?: boolean }) {
  if (hidden) return null;
  return (
    <nav className="chips" aria-label="Live sections" style={{ marginBottom: 20 }}>
      <Link href="/live" aria-current={on === "live" ? "page" : undefined}>Calendar and events</Link>
      <Link href="/meet" aria-current={on === "meet" ? "page" : undefined}>Conversations</Link>
    </nav>
  );
}
