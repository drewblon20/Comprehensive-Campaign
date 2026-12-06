import Link from "next/link";
import { Logo } from "@/components/Logo";

export const LEGAL_UPDATED = "December 10, 2026";

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <>
      <header className="top">
        <div className="wrap hrow" style={{ alignItems: "center", padding: "16px 0" }}>
          <Link href="/" className="brandlink"><Logo light size={28} /></Link>
          <nav className="small" style={{ display: "flex", gap: 16 }}><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/security">Security</Link></nav>
        </div>
      </header>
      <main className="band">
        <div className="wrap narrow legal">
          <h1>{title}</h1>
          <p className="muted">{intro} Last updated {LEGAL_UPDATED}.</p>
          {children}
          <p className="small muted" style={{ marginTop: 32 }}>Questions? Contact us through the form on <Link href="/#pilot">our home page</Link>.</p>
        </div>
      </main>
    </>
  );
}
