export function AuthShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="authwrap">
      <aside className="authside">
        <a href="/" className="brand" style={{ color: "inherit" }}>The Comprehensive Campaign</a>
        <div aria-hidden="true">
          {[1, 2, 4, 8, 12].map((n, i) => (
            <div key={n} className="sq" style={{ marginBottom: 8, gap: 5 }}>
              {Array.from({ length: n }, (_, k) => <i key={k} className={k < [1, 1, 3, 4, 5][i] ? "on" : ""} style={{ width: 20, height: 20 }} />)}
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
