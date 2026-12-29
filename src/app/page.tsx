import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { ACADEMY_LESSONS, MODULES } from "@/lib/academy";
import { SCENARIOS, VEHICLES } from "@/lib/guides";
import { PilotForm } from "@/components/PilotForm";
import { HeroLoop } from "@/components/HeroLoop";
import { VideoLibrary, type LibVideo } from "@/components/VideoLibrary";
import { PURPOSES } from "@/lib/simulator";
import { pausedFeatures } from "@/lib/settings";

const STEPS: { k: string; t: string; d: string }[] = [
  { k: "train", t: "Learn", d: `CC Academy: ${MODULES.length} modules and ${ACADEMY_LESSONS} eight-minute lessons, from discovery visits and gift planning to leading a campaign, each ending with a knowledge check built on real situations.` },
  { k: "pod", t: "Practice", d: "Meet a realistic donor in the simulator before you meet a real one. Build the prospect, run the visit, make the ask and get a scored debrief with the line you should have said." },
  { k: "chart", t: "Measure", d: "Managers assign modules with due dates and see each person's readiness: lessons, knowledge-check accuracy and practice scores over time." },
];

const MEDIA = "https://media.thecomprehensivecampaign.com";

const VIDEOS: LibVideo[] = [
  { id: "trailer", title: "The 90-second trailer", length: "1:32", blurb: "A practice meeting, the scored debrief, cold calls, the strategist and the leader view.", src: `${MEDIA}/landing/trailer-v2.mp4`, poster: `${MEDIA}/landing/trailer-v2-poster.jpg`, captions: "/landing/trailer.vtt" },
  { id: "rehearse", title: "Rehearse a real visit", length: "0:50", blurb: "A practice donor built from the prospect you meet on Tuesday, so you rehearse on Monday.", src: `${MEDIA}/landing/ep-rehearse.mp4`, poster: `${MEDIA}/landing/ep-rehearse-poster.jpg`, captions: "/landing/ep-rehearse.vtt", square: true },
  { id: "book", title: "Book the visit", length: "0:42", blurb: "Practice calls with assistants, spouses and voicemail, scored when you hang up.", src: `${MEDIA}/landing/ep-book.mp4`, poster: `${MEDIA}/landing/ep-book-poster.jpg`, captions: "/landing/ep-book.vtt", square: true },
  { id: "ask", title: "Practice the ask", length: "0:43", blurb: "A donor pushes back, the officer makes the case, and the strategist reviews the proposal.", src: `${MEDIA}/landing/social-cut.mp4`, poster: `${MEDIA}/landing/social-cut-poster.jpg`, captions: "/landing/social-cut.vtt", square: true },
];

const USES: { who: string; t: string; d: string }[] = [
  { who: "Gift officers", t: "Rehearse a real visit", d: "Meeting a donor on Tuesday? Rehearse with them on Monday, for discovery, the ask, a planned gift or any other conversation. The practice donor has their giving, ties and your notes." },
  { who: "Gift officers", t: "Book more visits", d: "Practice the calls that get you in the door: the assistant, the spouse, the voicemail. Five minutes, scored when you hang up." },
  { who: "New hires", t: "Get ready before the first portfolio visit", d: "A starter path of lessons and dozens of practice meetings, so new officers have had the hard conversations before they have them for real." },
  { who: "Portfolio handoffs", t: "Take over a portfolio", d: "A handoff brief from every officer's history with each donor, then a rehearsal with that donor before your first call." },
  { who: "Everyone", t: "Drill the hard moments", d: "Two-minute drills on one skill: the pause after the ask, \u201cI need to think about it,\u201d or a donor who wants to give less. Or switch seats and watch an AI officer lead." },
  { who: "Deans, faculty and boards", t: "Prepare the people who join visits", d: "Short tracks and practice so the dean, the faculty member or the board chair knows their part in the room." },
];

const FAQ: { q: string; a: string }[] = [
  { q: "Does it replace our CRM?", a: "No. Your CRM stays the system of record for donors, gifts and contacts. CC is where your people get ready for the conversations. To practice with your own prospects, bring them in from a spreadsheet export; no integration is needed to start." },
  { q: "Is the donor simulator the only feature?", a: "No. Practice meetings are the center, and around them: a full academy of lessons, narrated videos and knowledge checks; cold-call and voicemail practice; the strategist for planning real visits; a Prepare page, research, contact reports and follow-up reminders for each donor; competency and readiness views and a before-and-after results report for leaders; and live sessions and a community of advancement professionals." },
  { q: "Are the donors real people?", a: "No. Every practice donor is AI. The faces on video are licensed digital presenters, and a practice donor built from one of your prospects exists only inside your organization's account." },
  { q: "How realistic are the practice donors?", a: "They have a giving history, a personality and concerns of their own, and they react to what you say. You choose the purpose of the meeting and how hard the donor is, from easy to tough." },
  { q: "Who sees my practice meetings?", a: "Only you see what was said. Your managers see your scores and the skill areas, so they can coach and assign the right lessons." },
  { q: "Where does our donor information go?", a: "Organizations never see each other's data. AI features send only what a task needs, the strategist replaces prospect names with reference codes, and our AI provider, Anthropic, does not train its models on information sent through its commercial API. Prospect research uses only public, professional and philanthropic information." },
  { q: "What will our IT and procurement teams need?", a: "We have a HECVAT Lite, written security policies and a data processing agreement ready to send. Your admins can require two-step sign-in and work email addresses on your domain, and can review the access log at any time." },
  { q: "How long does setup take?", a: "One call. We set up your organization, load your team and assign a starter path." },
  { q: "What does a founding partnership include?", a: "Your whole fundraising team on the platform, setup and onboarding, locked pricing, a direct say in what we build next, and a before-and-after readiness report. Board members and volunteers always join free." },
];

const FEATURES: { id: string; eyebrow: string; title: string; lede: string; points: string[]; img: string; alt: string }[] = [
  { id: "f-rehearse", eyebrow: "Prepare", title: "Rehearse the real meeting before you have it", lede: "Meeting a donor on Tuesday? Open their record on Monday and choose Prepare. CC builds a practice donor from it. Choose the conversation: a discovery visit, the ask, an upgrade, a planned gift conversation, stewardship and more. You also see what to say differently based on your last practice meetings.", points: ["The practice donor knows their giving history, ties, interests and your notes", "Any of eight conversations, starting on the one their stage calls for", "Your ask written in one sentence, with the amount and the priority", "The lessons for this stage, and a reminder to log the visit afterward"], img: "/landing/rehearse.jpg", alt: "The Prepare for your visit page for a sample prospect, with the practice meeting button and the ask in one sentence" },
  { id: "f-debrief", eyebrow: "Practice", title: "Every meeting ends with a scored debrief", lede: "Officers meet a realistic donor on video or in text. The donor has a history, a personality and real objections, and reacts to what they say.", points: ["A score out of 100 across seven skills, quoting what was actually said", "The better line, and the Academy lesson and drill that teach it", "Individuals, corporations and foundations, for discovery, the ask, stewardship and planned gifts", "Share your screen to walk a donor through a rendering or a pledge form, and get scored on how you used it", "Switch seats: play the donor while an AI officer shows how the meeting can go"], img: "/landing/debrief.jpg", alt: "A practice meeting debrief with a score of 79 out of 100 and notes for each skill" },
  { id: "f-calls", eyebrow: "Practice", title: "Rehearse the call that books the visit", lede: "The phone rings and the donor, their spouse, their assistant or their voicemail picks up. Five minutes, voice only, scored when you hang up.", points: ["Lapsed donors, loyal small donors, first calls and event follow-ups", "Thirty-second voicemail drills, unlimited", "Hear a model call from an AI officer who knows your school"], img: "/landing/calls.jpg", alt: "The cold-call practice page with choices for who picks up and which donor" },
  { id: "f-strategist", eyebrow: "Prepare", title: "A strategist who knows your campaign", lede: "A private video session with a senior advancement strategist before the visits that matter. It knows your priorities and policies, picks up where the last session left off, and points people to their supervisor and leadership rather than replacing them.", points: ["Share a proposal or plan ahead of time; it reads it and gives specific feedback", "Talk through one donor with their full record, including earlier officers' notes", "Leave with a plan, and save the donor strategy to their record"], img: "/landing/strategist.jpg", alt: "The strategist page with a shared proposal ready for the session" },
  { id: "f-academy", eyebrow: "Learn", title: "A complete fundraising academy", lede: `${MODULES.length} modules and ${ACADEMY_LESSONS} eight-minute lessons with narrated videos, from discovery visits and gift planning to leading a campaign.`, points: ["Each lesson ends with a knowledge check built on real situations", "Practice right after each video, on the skill it taught", "Courses written about your own campaign"], img: "/landing/academy.jpg", alt: "The CC Academy page with assigned modules and progress" },
  { id: "f-leaders", eyebrow: "Measure", title: "Leaders see readiness before the campaign depends on it", lede: "Scored practice turns into a competency view for each officer and the whole team, with the gaps that matter and what to assign next.", points: ["Discovery, solicitation, objection handling and stewardship on a 1 to 5 scale", "Team-wide gaps with the module to assign, in one click", "A before-and-after results report for your VP and board"], img: "/landing/leaders.jpg", alt: "The fundraising competency dashboard with team scores and a leadership insight" },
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
      <header className="top landhero vidhero stillhero">
        <div className="herotint" aria-hidden="true" />
        <div className="wrap">
          <div className="hrow" style={{ alignItems: "center" }}>
            <Logo light size={32} />
            <div className="who">
              <Link href="/login">Log in</Link>
              <a href="#pilot" className="btn sm hot">Become a founding partner</a>
            </div>
          </div>
          <div className="landgrid">
            <div>
              <h1 className="landtitle">The flight simulator for fundraisers.</h1>
              <p className="landlede">
                <b>Rehearse your next donor meeting before you walk in.</b> Build a practice donor from the prospect you&rsquo;re meeting on Tuesday and rehearse on Monday: a discovery visit, a major gift ask, a planned gift conversation and more. Officers also rehearse the calls that book the visit and prepare with a strategist who knows your campaign. Every meeting ends with a scored debrief.
              </p>
              <div className="who" style={{ marginTop: 28, gap: 16, flexWrap: "wrap" }}>
                <a href="#trailer" className="btn hot">Watch the videos</a>
                <a href="#pilot" className="landlink">Become a founding partner</a>
              </div>
            </div>
            <div className="landart">
              <HeroLoop src={`${MEDIA}/landing/highlight.mp4`} poster={`${MEDIA}/landing/highlight-poster.jpg`} />
            </div>
          </div>
        </div>
      </header>
      <main>
        <section className="band" id="trailer" aria-labelledby="trh">
          <div className="wrap">
            <h2 id="trh" className="sechead">See it in action</h2>
            <p className="muted landsub">Start with the 90-second trailer, or pick the part you care about most.</p>
            <VideoLibrary videos={VIDEOS} />
          </div>
        </section>
        <section className="band tint" aria-labelledby="useh">
          <div className="wrap">
            <h2 id="useh" className="sechead">How teams use it</h2>
            <p className="muted landsub">The same practice room does a different job for each person on the team.</p>
            <div className="usegrid">
              {USES.map((u) => (
                <div key={u.t} className="usecard">
                  <p className="eyebrow">{u.who}</p>
                  <h3>{u.t}</h3>
                  <p className="muted">{u.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="band proofband" aria-label="What's inside">
          <div className="wrap proof">
            <div><b>{ACADEMY_LESSONS}</b><span>lessons in {MODULES.length} modules</span></div>
            <div><b>100+</b><span>narrated training videos</span></div>
            <div><b>{SCENARIOS.length}</b><span>practice scenarios</span></div>
            <div><b>Video</b><span>donor meetings, calls and strategy sessions</span></div>
          </div>
        </section>
        <section className="band tint" aria-labelledby="howh">
          <div className="wrap">
            <h2 id="howh" className="sechead">How a practice meeting works</h2>
            <ol className="howsteps">
              <li><b>Choose a donor</b><span className="muted">The prospect you&rsquo;re about to meet, a donor you build, or a random one. Then choose the conversation you need to practice.</span></li>
              <li><b>Meet on video</b><span className="muted">Ten minutes, face to face with a donor who has a personality, a giving history and concerns of their own. Share your screen to show a rendering or a pledge form.</span></li>
              <li><b>Get the debrief</b><span className="muted">A score out of 100 across rapport, discovery, listening, impact, the ask, objections and the next step, with the line you should have said and the lesson that teaches it.</span></li>
            </ol>
            <h3 className="convhead">Practice every conversation in the cycle</h3>
            <ul className="convchips">{PURPOSES.map(([k, label]) => <li key={k}>{label}</li>)}</ul>
          </div>
        </section>
        {FEATURES.map((f, i) => (
          <section key={f.id} className={"band" + (i % 2 ? " tint" : "")} aria-labelledby={f.id}>
            <div className={"wrap featrow" + (i % 2 ? " flip" : "")}>
              <div>
                <p className="eyebrow">{f.eyebrow}</p>
                <h2 id={f.id} className="sechead">{f.title}</h2>
                <p className="muted">{f.lede}</p>
                <ul className="checks">{f.points.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
              <figure className="shot">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.img} alt={f.alt} loading="lazy" />
              </figure>
            </div>
          </section>
        ))}
        <section className="band" aria-labelledby="crmh">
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
        <section className="band tint" aria-labelledby="sech">
          <div className="wrap">
            <h2 id="sech" className="sechead">Ready for your IT and procurement review</h2>
            <p className="muted landsub">Security questions are where software purchases stall. We answer them up front.</p>
            <div className="features three">
              <div className="feature"><h3>Sign-in and access</h3><p className="muted">Two-step sign-in your organization can require, strong password rules, session time-outs and access by role. Organizations never see each other&rsquo;s data.</p></div>
              <div className="feature"><h3>Accountability</h3><p className="muted">Sign-ins, role changes, research views and every data export are logged, and your admins can review the log at any time.</p></div>
              <div className="feature"><h3>Paperwork, ready</h3><p className="muted">A HECVAT Lite, written security policies and a data processing agreement, ready to send. Practice sessions are private to the person who ran them. <Link href="/security">How we protect your data</Link></p></div>
            </div>
          </div>
        </section>
        <section className="band">
          <div className="wrap">
            <h2 className="sechead">Who it&rsquo;s for</h2>
            <div className="steps">
              <div><h3>Advancement leaders</h3><p className="muted">Onboard new gift officers in weeks instead of months, assign learning before a campaign push and see readiness across the team.</p></div>
              <div><h3>Gift officers</h3><p className="muted">Rehearse discovery visits, asks and objections with a donor who reacts the way real people do, and get a debrief after every meeting.</p></div>
              <div><h3>Deans, faculty and boards</h3><p className="muted">Short tracks for the people who join visits, so the whole team knows its part. Board members and volunteers always join free.</p></div>
            </div>
          </div>
        </section>
        <section className="band tint">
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
        <section className="band" aria-labelledby="faqh">
          <div className="wrap faqwrap">
            <h2 id="faqh" className="sechead">Questions</h2>
            <div className="faq">
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p className="muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <section className="band tint" id="pilot" aria-labelledby="pl">
          <div className="wrap pilotgrid">
            <div>
              <h2 id="pl" className="sechead">Become a founding partner</h2>
              <p className="muted">We&rsquo;re working with a small group of founding schools. Founding partners get locked pricing, a direct say in what we build next and a results report before renewal. Board members and volunteers always join free.</p>
              <ul className="checks">
                <li>Set up in one call, with your team loaded and a starter path assigned</li>
                <li>Bring your prospects from a spreadsheet export; no integration needed</li>
                <li>A before-and-after readiness report at the end of the pilot</li>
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
