import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { ACADEMY_LESSONS, MODULES } from "@/lib/academy";
import { SCENARIOS, VEHICLES } from "@/lib/guides";
import { PilotForm } from "@/components/PilotForm";
import { pausedFeatures } from "@/lib/settings";
import { PHOTOS } from "@/lib/photos";

const STEPS: { k: string; t: string; d: string }[] = [
  { k: "train", t: "Learn", d: `CC Academy: ${MODULES.length} modules and ${ACADEMY_LESSONS} eight-minute lessons, from discovery visits and gift planning to leading a campaign, each ending with a knowledge check built on real situations.` },
  { k: "pod", t: "Practice", d: "Meet a realistic donor in the simulator before you meet a real one. Build the prospect, run the visit, make the ask and get a scored debrief with the line you should have said." },
  { k: "chart", t: "Measure", d: "Managers assign modules with due dates and see each person's readiness: lessons, knowledge-check accuracy and practice scores over time." },
];

const ALSO: { k: string; f?: string; t: string; d: string }[] = [
  { k: "pipe", t: "Donors", d: "Bring prospects in from your CRM's spreadsheet export to practice on, plan the next move with an AI strategist and set follow-up reminders. Your CRM stays the system of record." },
  { k: "feed", t: "Feed and community", d: "Philanthropy news from across the sector and discussions with advancement professionals at other organizations." },
  { k: "live", t: "Live sessions", d: "Live trainings and conversations with experienced leaders, on a shared calendar." },
  { k: "news", f: "JOBS", t: "Jobs", d: "Hundreds of current fundraising openings, filtered by area, level, sector and state." },
  { k: "chart2", t: "Gift range chart", d: "Built from your goal and filled in as gifts arrive, so everyone sees which gifts the campaign still needs." },
];

function Icon({ k }: { k: string }) {
  const c = { fill: "none", stroke: "currentColor", strokeWidth: 1.8 } as const;
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      {(k === "chart" || k === "chart2") && <><rect x="3" y="17" width="5" height="8" fill="currentColor" /><rect x="11" y="11" width="5" height="14" fill="currentColor" /><rect x="19" y="4" width="5" height="21" {...c} /></>}
      {k === "pipe" && <><rect x="3" y="5" width="22" height="4" {...c} /><rect x="3" y="12" width="15" height="4" {...c} /><rect x="3" y="19" width="8" height="4" fill="currentColor" /></>}
      {k === "feed" && <><circle cx="7" cy="7" r="3" fill="currentColor" /><path d="M13 6h12M13 9h8M3 15h22M3 19h18M3 23h12" {...c} /></>}
      {k === "pod" && <><path d="M4 6h14v10H9l-5 4z" {...c} /><path d="M12 19h7l5 4V11h-3" {...c} /></>}
      {k === "news" && <><rect x="3" y="8" width="22" height="16" {...c} /><path d="M10 8V5h8v3M3 14h22" {...c} /></>}
      {k === "live" && <><rect x="3" y="6" width="22" height="16" {...c} /><path d="M12 10l6 4-6 4z" fill="currentColor" /></>}
      {k === "train" && <><path d="M3 9l11-5 11 5-11 5z" {...c} /><path d="M8 12v6c3 3 9 3 12 0v-6" {...c} /></>}
      {k === "page" && <><rect x="3" y="4" width="22" height="20" {...c} /><path d="M3 9h22" {...c} /><rect x="7" y="13" width="14" height="3" fill="currentColor" /></>}
    </svg>
  );
}

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  const paused: string[] = await pausedFeatures();
  return (
    <>
      <header className="top landhero vidhero">
        <video className="herovid" autoPlay muted loop playsInline preload="metadata" poster="/video/hero-poster.jpg" aria-hidden="true">
          <source src="/video/hero.mp4" type="video/mp4" />
        </video>
        <div className="herotint" aria-hidden="true" />
        <div className="wrap">
          <div className="hrow" style={{ alignItems: "center" }}>
            <Logo light size={32} />
            <div className="who">
              <Link href="/login">Log in</Link>
              <a href="#pilot" className="btn sm hot">Request a pilot</a>
            </div>
          </div>
          <div className="landgrid">
            <div>
              <h1 className="landtitle">The flight simulator for fundraisers.</h1>
              <p className="landlede">
                Gift officers rehearse real donor conversations, learn the craft and get scored feedback before the meetings that matter. Leaders see who is campaign-ready. CC works beside the CRM you already use: your CRM keeps the record, CC builds the skill.
              </p>
              <div className="who" style={{ marginTop: 28, gap: 16, flexWrap: "wrap" }}>
                <a href="#pilot" className="btn hot">Request a free 60-day pilot</a>
                <Link href="/signup" className="landlink">or start on your own</Link>
              </div>
            </div>
            <div className="landart">
              <a href="#tour" className="tourcard">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/video/tour-poster.jpg" alt="" />
                <span className="play" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 26 26"><path d="M8 5l14 8-14 8z" fill="currentColor" /></svg></span>
                <span className="tourlabel">Watch the 1-minute tour</span>
              </a>
            </div>
          </div>
        </div>
      </header>
      <main>
        <section className="band proofband" aria-label="What's inside">
          <div className="wrap proof">
            <div><b>{ACADEMY_LESSONS}</b><span>lessons in {MODULES.length} modules</span></div>
            <div><b>{SCENARIOS.length}</b><span>practice scenarios</span></div>
            <div><b>{VEHICLES.length}</b><span>giving vehicles explained</span></div>
            <div><b>1:1</b><span>donor simulator with scored debriefs</span></div>
          </div>
        </section>
        <section className="band tint" aria-labelledby="crmh">
          <div className="wrap">
            <h2 id="crmh" className="sechead">Beside your CRM, not instead of it</h2>
            <p className="muted landsub">Salesforce, Raiser&rsquo;s Edge and other CRMs record what happened. CC prepares your people for what happens next. There&rsquo;s nothing to replace and no integration needed to start.</p>
            <div className="steps">
              <div><h3>Your CRM</h3><p className="muted">Stays the system of record for donors, gifts, contacts and moves.</p></div>
              <div><h3>CC</h3><p className="muted">The readiness layer: training, practice meetings with a realistic donor and a scored debrief, built around your own prospects from a spreadsheet export.</p></div>
              <div><h3>What leaders get</h3><p className="muted">A readiness score for each person and team, and a before-and-after report on visits, asks and practice, so you can show what the training changed.</p></div>
            </div>
          </div>
        </section>
        <section className="band" id="tour" aria-labelledby="tourh">
          <div className="wrap">
            <h2 id="tourh" className="sechead">See it in action</h2>
            <p className="muted landsub">Want the full picture? <Link href="/guide">Watch the complete guide</Link>, chapter by chapter. Or take the one-minute version here: one minute through a gift officer&rsquo;s week: what to do next, a donor&rsquo;s whole story on one timeline, the connections hidden in other donors&rsquo; contact reports, and practice before the ask.</p>
            <div className="tourframe">
              <video controls preload="none" poster="/video/tour-poster.jpg" playsInline>
                <source src="/video/tour.mp4" type="video/mp4" />
                <track kind="captions" src="/video/tour.vtt" srcLang="en" label="English" />
              </video>
            </div>
          </div>
        </section>
        <section className="band photostrip" aria-label="The people campaigns serve">
          <div className="strip">
            {PHOTOS.map((ph) => (
              <figure key={ph.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ph.src} alt={ph.alt} loading="lazy" />
              </figure>
            ))}
          </div>
          <p className="small muted wrap">Photos: {PHOTOS.map((ph, i) => <span key={ph.id}>{i ? "; " : ""}<a href={ph.link} rel="noopener">{ph.credit}</a> ({ph.license})</span>)}. Used under open licenses.</p>
        </section>
        <section className="band">
          <div className="wrap">
            <h2 className="sechead">Learn. Practice. Measure.</h2>
            <p className="muted landsub">Gift officers usually learn by watching a colleague and practicing on real donors. CC gives them a curriculum, a safe place to rehearse and a way for their manager to see progress.</p>
            <div className="features three">
              {STEPS.map((f) => (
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
          <div className="wrap">
            <h2 className="sechead">Who it&rsquo;s for</h2>
            <div className="steps">
              <div><h3>Advancement leaders</h3><p className="muted">Onboard new gift officers in weeks instead of months, assign learning before a campaign push and see readiness across the team.</p></div>
              <div><h3>Gift officers</h3><p className="muted">Rehearse discovery visits, asks and objections with a donor who reacts the way real people do, and get a debrief after every meeting.</p></div>
              <div><h3>Small shops and boards</h3><p className="muted">A complete fundraising education for the one-person office, with board members and volunteers always free.</p></div>
            </div>
          </div>
        </section>
        <section className="band">
          <div className="wrap">
            <h2 className="sechead">Also included</h2>
            <div className="features">
              {ALSO.filter((f) => !f.f || !paused.includes(f.f)).map((f) => (
                <div key={f.k} className="feature">
                  <span className="ficon"><Icon k={f.k} /></span>
                  <h3>{f.t}</h3>
                  <p className="muted">{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="band" id="pilot" aria-labelledby="pl">
          <div className="wrap pilotgrid">
            <div>
              <h2 id="pl" className="sechead">Request a pilot</h2>
              <p className="muted">Sixty days, free, for your whole team. Board members and volunteers always join free. We set up your organization, load your team and assign a starter path. At the end you&rsquo;ll see readiness before and after.</p>
              <ul className="checks">
                <li>Set up in one call</li>
                <li>Bring your prospects from a spreadsheet export</li>
                <li>No card needed</li>
              </ul>
            </div>
            <PilotForm />
          </div>
        </section>
      </main>
      <footer className="foot"><div className="wrap hrow"><Logo size={20} /><span>© {new Date().getFullYear()} The Comprehensive Campaign · <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link> · <Link href="/acceptable-use">Acceptable use</Link> · <Link href="/security">Security</Link> · <Link href="/dpa">DPA</Link></span></div></footer>
    </>
  );
}
