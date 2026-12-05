import { Logo } from "@/components/Logo";

export function AuthShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="authwrap">
      <aside className="authside">
        <a href="/" className="brandlink"><Logo light size={30} /></a>
        <div className="landart" aria-hidden="true">
          {[1, 2, 4, 8].map((n, r) => (
            <div key={n} className="landrow">
              {Array.from({ length: n }, (_, k) => <i key={k} className={k < [1, 2, 3, 3][r] ? (r === 3 && k === 2 ? "hot" : "on") : ""} />)}
            </div>
          ))}
        </div>
        <p style={{ color: "#d6cec4", maxWidth: "40ch" }}>Every square is a gift your campaign needs. Fill them in together.</p>
      </aside>
      <main className="authmain">
        <h1>{title}</h1>
        <p className="muted" style={{ margin: "8px 0 24px", maxWidth: "48ch" }}>{intro}</p>
        {children}
      </main>
    </div>
  );
}
