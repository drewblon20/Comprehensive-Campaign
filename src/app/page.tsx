import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PLANS } from "@/lib/plans";

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  const filled = [1, 2, 4, 8].map((n, i) => ({ n, on: [1, 1, 3, 3][i] }));
  return (
    <>
      <header className="band top">
        <div className="wrap">
          <div className="hrow">
            <span className="brand">The Comprehensive Campaign</span>
            <div className="who">
              <Link href="/login">Log in</Link>
              <Link href="/signup" className="btn sm">Start free</Link>
            </div>
          </div>
          <div className="grid2" style={{ marginTop: 40, alignItems: "center" }}>
            <div>
              <h1 style={{ fontSize: "clamp(36px,5.5vw,60px)" }}>Run your whole campaign from one place.</h1>
              <p style={{ marginTop: 16, fontSize: 18, maxWidth: "52ch", color: "#d6cec4" }}>
                See your gift range chart fill in as gifts arrive, keep every major-gift prospect moving, and bring your board and volunteers in for free.
              </p>
              <div className="who" style={{ marginTop: 24 }}>
                <Link href="/signup" className="btn">Start free</Link>
                <span className="muted">No card needed. Board members and volunteers are always free.</span>
              </div>
            </div>
            <div aria-hidden="true">
              {filled.map((r) => (
                <div key={r.n} className="sq" style={{ marginBottom: 10, gap: 6 }}>
                  {Array.from({ length: r.n }, (_, k) => (
                    <i key={k} className={k < r.on ? "on" : ""} style={{ width: 28, height: 28, borderColor: "#efebe6", background: k < r.on ? "#f0603f" : undefined }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </header>
      <main className="band">
        <div className="wrap stackgap">
          <div className="tiers">
            {[
              ["Gift range chart", "The chart every campaign is planned around, built from your goal and filled in automatically as gifts are recorded."],
              ["Donor pipeline", "Every prospect, their stage, ask amount and owner. Quiet relationships are flagged before they go cold."],
              ["Gifts and pledges", "Cash and pledges tracked separately, by priority and by where the gift came from."],
              ["Your whole team", "Staff, board members and volunteers, each seeing what they need. Volunteers see only their own prospects."],
            ].map(([t, d]) => (
              <div className="tier" key={t}>
                <h3>{t}</h3>
                <p className="muted">{d}</p>
              </div>
            ))}
          </div>
          <div>
            <h2 style={{ fontSize: 30, marginBottom: 16 }}>Simple pricing</h2>
            <div className="tiers">
              {Object.values(PLANS).map((p) => (
                <div className={"tier" + (p.id === "PRO" ? " pick" : "")} key={p.id}>
                  <h3>{p.name}</h3>
                  <div className="price">${p.base} <small>/ month</small></div>
                  <p className="muted">
                    {p.included} staff seats{p.extraSeat ? `, then $${p.extraSeat} per extra staff seat` : ""}. Board and volunteers free.
                  </p>
                  <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                </div>
              ))}
            </div>
            <p className="muted small" style={{ marginTop: 10 }}>Podcast, AI, live streaming and memberships are on the roadmap for paid plans.</p>
          </div>
        </div>
      </main>
    </>
  );
}
