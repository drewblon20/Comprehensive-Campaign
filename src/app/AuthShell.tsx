import { Logo } from "@/components/Logo";

export function AuthShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="authwrap">
      <aside className="authside">
        <a href="/" className="brandlink"><Logo light size={30} /></a>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/cc-logo.jpg" alt="" className="authlogo" />
        <p style={{ color: "#c9d3e3", maxWidth: "40ch" }}>Inside the biggest gifts and campaigns. Raise yours together.</p>
      </aside>
      <main className="authmain">
        <h1>{title}</h1>
        <p className="muted" style={{ margin: "8px 0 24px", maxWidth: "48ch" }}>{intro}</p>
        {children}
        <p className="small muted" style={{ marginTop: 32 }}><a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/acceptable-use">Acceptable use</a> · <a href="/security">Security</a> · <a href="/dpa">DPA</a></p>
      </main>
    </div>
  );
}
