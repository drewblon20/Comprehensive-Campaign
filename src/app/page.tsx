import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Logo } from "@/components/Logo";

const FEATURES: { t: string; d: string; k: string }[] = [
  { k: "chart", t: "Gift range chart", d: "Built from your goal and filled in automatically as gifts arrive, so everyone can see which gifts the campaign still needs." },
  { k: "pipe", t: "Donor pipeline", d: "Every major-gift prospect, their stage, ask and relationship owner. Quiet relationships are flagged before they go cold." },
  { k: "feed", t: "Team feed", d: "News, episodes, live events, new gifts and quick updates from staff, board and volunteers in one timeline." },
  { k: "pod", t: "Podcast studio", d: "Record episodes in the browser, publish them to your campaign page, and send them to Apple Podcasts and Spotify." },
  { k: "news", t: "News and publications", d: "Campaign news, donor stories, reports, insights and strategy notes, published to your public page with one click." },
  { k: "live", t: "Live events", d: "Stream a giving-day kickoff or a site tour from YouTube or Vimeo, with a live giving bar beside the video." },
  { k: "train", t: "Board and volunteer training", d: "Short courses with video and checklists that get your people ready to tell the story and make the ask." },
  { k: "page", t: "Public campaign page", d: "A page for donors with your progress, priorities, stories, episodes and events. Donor names are never shown." },
];

function Icon({ k }: { k: string }) {
  const c = { fill: "none", stroke: "currentColor", strokeWidth: 1.8 } as const;
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      {k === "chart" && <><rect x="11" y="3" width="6" height="6" fill="currentColor" /><rect x="7" y="11" width="6" height="6" fill="currentColor" /><rect x="15" y="11" width="6" height="6" {...c} /><rect x="3" y="19" width="6" height="6" fill="currentColor" /><rect x="11" y="19" width="6" height="6" {...c} /><rect x="19" y="19" width="6" height="6" {...c} /></>}
      {k === "pipe" && <><rect x="3" y="5" width="22" height="4" {...c} /><rect x="3" y="12" width="15" height="4" {...c} /><rect x="3" y="19" width="8" height="4" fill="currentColor" /></>}
      {k === "feed" && <><circle cx="7" cy="7" r="3" fill="currentColor" /><path d="M13 6h12M13 9h8M3 15h22M3 19h18M3 23h12" {...c} /></>}
      {k === "pod" && <><rect x="10" y="3" width="8" height="13" rx="4" {...c} /><path d="M6 13a8 8 0 0 0 16 0M14 21v4M10 25h8" {...c} /></>}
      {k === "news" && <><rect x="3" y="4" width="22" height="20" {...c} /><rect x="7" y="8" width="8" height="6" fill="currentColor" /><path d="M18 9h3M18 13h3M7 18h14" {...c} /></>}
      {k === "live" && <><rect x="3" y="6" width="22" height="16" {...c} /><path d="M12 10l6 4-6 4z" fill="currentColor" /></>}
      {k === "train" && <><path d="M3 9l11-5 11 5-11 5z" {...c} /><path d="M8 12v6c3 3 9 3 12 0v-6" {...c} /></>}
      {k === "page" && <><rect x="3" y="4" width="22" height="20" {...c} /><path d="M3 9h22" {...c} /><rect x="7" y="13" width="14" height="3" fill="currentColor" /></>}
    </svg>
  );
}

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  const rows = [1, 2, 4, 8];
  const on = [1, 2, 3, 3];
  return (
    <>
      <header className="top landhero">
        <div className="wrap">
          <div className="hrow" style={{ alignItems: "center" }}>
            <Logo light size={32} />
            <div className="who">
              <Link href="/login">Log in</Link>
              <Link href="/signup" className="btn sm hot">Get started</Link>
            </div>
          </div>
          <div className="landgrid">
            <div>
              <h1 className="landtitle">Raise the whole campaign together.</h1>
              <p className="landlede">
                One home for your goal, your donors, your stories and your people: the gift chart, the pipeline, a podcast studio, news, live events and training for your board.
              </p>
              <div className="who" style={{ marginTop: 28, gap: 16 }}>
                <Link href="/signup" className="btn hot">Get started</Link>
                <span className="muted">Board members and volunteers always join free.</span>
              </div>
            </div>
            <div className="landart" aria-hidden="true">
              {rows.map((n, r) => (
                <div key={n} className="landrow">
                  {Array.from({ length: n }, (_, k) => <i key={k} className={k < on[r] ? (r === 3 && k === 2 ? "hot" : "on") : ""} />)}
                </div>
              ))}
              <p className="landcap">Every square is a gift the campaign needs.</p>
            </div>
          </div>
        </div>
      </header>
      <main>
        <section className="band">
          <div className="wrap">
            <h2 className="sechead">Everything a comprehensive campaign runs on</h2>
            <div className="features">
              {FEATURES.map((f) => (
                <div key={f.k} className="feature">
                  <span className="ficon"><Icon k={f.k} /></span>
                  <h3>{f.t}</h3>
                  <p className="muted">{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="band tint">
          <div className="wrap steps">
            <div><b className="stepno">1</b><h3>Set your goal</h3><p className="muted">Your gift range chart and priorities are ready in a minute.</p></div>
            <div><b className="stepno">2</b><h3>Bring in your people</h3><p className="muted">Invite staff, board members and volunteers. Each sees what they need.</p></div>
            <div><b className="stepno">3</b><h3>Tell the story</h3><p className="muted">Publish news, episodes and live events to your public campaign page.</p></div>
          </div>
        </section>
        <section className="band ctaband">
          <div className="wrap hrow" style={{ alignItems: "center" }}>
            <h2 style={{ fontSize: "clamp(26px,3.4vw,38px)", maxWidth: "20ch" }}>Start your campaign today.</h2>
            <Link href="/signup" className="btn hot">Get started</Link>
          </div>
        </section>
      </main>
      <footer className="foot"><div className="wrap hrow"><Logo size={20} /><span>© {new Date().getFullYear()} The Comprehensive Campaign</span></div></footer>
    </>
  );
}
