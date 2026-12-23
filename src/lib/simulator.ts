// Donor meeting simulator: a donor the professional builds, a conversation,
// and a scored debrief. With an AI key, Claude plays the donor and coaches;
// without one, a built-in practice donor responds from the persona and the
// debrief uses the rubric rules below. Either way it costs nothing extra to run.

import { ASK_WINDOW, DISCOVERY_TARGET, PLAN_RUBRIC, lineMinutes } from "./meeting-plan";
export const PURPOSES = [
  ["discovery", "Discovery visit (first meeting)"],
  ["cultivation", "Cultivation: deepen the relationship"],
  ["ask", "Make the ask"],
  ["stewardship", "Stewardship: thank and report impact"],
  ["upgrade", "Ask for an upgrade"],
  ["planned", "Planned gift conversation"],
  ["reengage", "Re-engage a lapsed donor"],
  ["proposal", "Funder conversation: test an idea before a proposal"],
] as const;
export type Purpose = (typeof PURPOSES)[number][0];

export const PERSONALITIES = [
  ["warm", "Warm and talkative"],
  ["analytical", "Analytical: wants numbers and outcomes"],
  ["skeptical", "Skeptical of the institution"],
  ["busy", "Busy and direct"],
  ["reserved", "Reserved: slow to open up"],
  ["sentimental", "Sentimental: moved by stories and memories"],
  ["legacy", "Legacy-minded: thinking about family and what lasts"],
  ["negotiator", "Negotiator: wants recognition and a say in terms"],
  ["cautious", "Cautious with money: worried about the economy"],
] as const;
export type Personality = (typeof PERSONALITIES)[number][0];

export const KINDS = [
  ["individual", "Individual donor"],
  ["couple", "Couple: husband and wife together"],
  ["corporate", "Corporate partner"],
  ["foundation", "Foundation"],
] as const;
export type Kind = (typeof KINDS)[number][0];

/** The other spouse, when a couple meets together. */
export type Spouse = { name: string; gender?: "woman" | "man" | ""; age: number | null; occupation: string; interests: string; view: string };

export type Persona = {
  /** Individual (default for older meetings), a couple, a corporate partner or a foundation. */
  kind?: Kind;
  /** The spouse in the meeting, for a couple. */
  partner?: Spouse;
  /** The company or foundation the contact speaks for. */
  orgName?: string;
  /** How the company or foundation decides: committee, board dates, proposal steps. */
  process?: string;
  /** "Switch seats": the AI development officer who leads the meeting, and what they knew (snapshotted when it started). */
  officer?: { name: string; gender: "woman" | "man"; knowledge: import("./officer").OrgKnowledge };
  name: string;
  /** "woman" or "man"; empty when not given (older practice meetings have none). */
  gender?: "woman" | "man" | "";
  age: number | null;
  location: string;
  occupation: string;
  connection: string;
  givingHistory: string;
  largestGift: number;
  capacity: string;
  interactions: string;
  interests: string;
  family: string;
  objections: string;
  purpose: Purpose;
  askAmount: number;
  designation: string;
  personality: Personality;
  difficulty: "easy" | "realistic" | "tough";
};

export const PRESETS: { key: string; label: string; p: Persona }[] = [
  {
    key: "alumna",
    label: "Loyal alumna, first major gift",
    p: { name: "Dana Whitfield", gender: "woman", age: 54, location: "Charlotte, NC", occupation: "Partner at a regional accounting firm", connection: "Class of 1993, business school; former student government treasurer", givingHistory: "Gave $1,000 to $2,500 to the annual fund for 18 consecutive years", largestGift: 2500, capacity: "$100K–$250K over five years", interactions: "Attended two reunions and a regional reception last spring; met the dean once", interests: "First-generation students, financial literacy, women in business", family: "Married, two children in college elsewhere", objections: "Tuition at other schools is a stretch right now; wonders why the university needs more money with its endowment", purpose: "ask", askAmount: 100000, designation: "An endowed scholarship for first-generation business students", personality: "warm", difficulty: "realistic" },
  },
  {
    key: "entrepreneur",
    label: "Skeptical entrepreneur, discovery",
    p: { name: "Marcus Okafor", gender: "man", age: 41, location: "Austin, TX", occupation: "Founder of a logistics software company (recently acquired)", connection: "Engineering alumnus, left before graduating", givingHistory: "No gifts on record", largestGift: 0, capacity: "Wealth screening suggests $1M+", interactions: "Ignored two letters; accepted a coffee after a faculty member he admires reached out", interests: "Startups, applied AI, students who work while in school", family: "Single", objections: "Thinks universities are slow and wasteful; doesn't want his name on anything", purpose: "discovery", askAmount: 0, designation: "", personality: "skeptical", difficulty: "tough" },
  },
  {
    key: "widow",
    label: "Longtime donor, legacy conversation",
    p: { name: "Eleanor Price", gender: "woman", age: 78, location: "Rochester, NY", occupation: "Retired schoolteacher", connection: "Late husband was a chemistry professor for 30 years", givingHistory: "$500 a year for 26 years to the chemistry department", largestGift: 1500, capacity: "Modest income, significant home and retirement assets", interactions: "Comes to the annual lecture in her husband's name; handwritten notes to the department chair", interests: "Chemistry students, the lecture series, keeping her husband's memory alive", family: "Two adult children, four grandchildren", objections: "Wants to provide for her grandchildren first; finds estate talk uncomfortable", purpose: "planned", askAmount: 0, designation: "Endowing the lecture series through her estate", personality: "reserved", difficulty: "realistic" },
  },
  {
    key: "lapsed",
    label: "Lapsed donor, re-engagement",
    p: { name: "Raj Mehta", gender: "man", age: 47, location: "Chicago, IL", occupation: "Physician", connection: "Parent of a 2019 graduate", givingHistory: "Gave $5,000 a year to the parents fund 2015–2019, nothing since", largestGift: 5000, capacity: "$25K–$50K a year", interactions: "Complained in 2020 about how a housing issue for his son was handled; no visit since", interests: "Pre-med advising, mental health services", family: "Married; younger daughter applying to colleges", objections: "Still annoyed about the housing issue; feels forgotten after graduation", purpose: "reengage", askAmount: 5000, designation: "Student mental health services", personality: "busy", difficulty: "realistic" },
  },
  {
    key: "foundation",
    label: "Foundation program officer",
    p: { kind: "foundation", orgName: "The Alder Family Foundation", process: "Letter of inquiry first; full proposals by invitation; the board approves grants in March and September", name: "Teresa Alvarez", gender: "woman", age: 45, location: "Denver, CO", occupation: "Senior program officer", connection: "Foundation funded a small pilot two years ago", givingHistory: "$50,000 pilot grant for summer bridge programs", largestGift: 50000, capacity: "Grants up to $500K over three years", interactions: "Received the final report; one call with the program director", interests: "Measurable outcomes, rural students, sustainability after the grant ends", family: "", objections: "Board wants evidence and a plan to sustain the program without them", purpose: "ask", askAmount: 300000, designation: "Expanding the summer bridge program over three years", personality: "analytical", difficulty: "tough" },
  },
  {
    key: "youngalum",
    label: "Young alumnus, annual fund upgrade",
    p: { name: "Tyler Brennan", gender: "man", age: 32, location: "Seattle, WA", occupation: "Product manager at a cloud software company", connection: "Class of 2016, computer science; played club soccer", givingHistory: "$100 a year on Giving Day for six years", largestGift: 250, capacity: "$5K–$10K a year", interactions: "Volunteers as a career mentor on the alumni platform; replied to a class agent email", interests: "Career services, club sports, students who work part-time", family: "Recently engaged", objections: "Still paying student loans; thinks his small gifts don't matter", purpose: "upgrade", askAmount: 2500, designation: "A leadership-level annual gift to the career mentoring program", personality: "busy", difficulty: "easy" },
  },
  {
    key: "booster",
    label: "Athletics booster who wants his name on it",
    p: { name: "Glenn Hartley", gender: "man", age: 61, location: "Tulsa, OK", occupation: "Owner of a chain of car dealerships", connection: "Former walk-on football player; season-ticket holder for 30 years", givingHistory: "$25,000 a year to the athletics fund for a decade", largestGift: 50000, capacity: "$2M–$5M", interactions: "Hosts a tailgate every home game; complained to the AD about parking", interests: "Football facilities, coaches, being recognized publicly", family: "Married, three grown sons who also played sports", objections: "Wants naming rights and a say in hiring; hates being passed between offices", purpose: "ask", askAmount: 1000000, designation: "The new football operations center", personality: "negotiator", difficulty: "tough" },
  },
  {
    key: "parent",
    label: "Parent of a current student, cultivation",
    p: { name: "Priya Raman", gender: "woman", age: 48, location: "Edison, NJ", occupation: "Pharmaceutical research executive", connection: "Daughter is a sophomore in nursing", givingHistory: "$1,000 to the parents fund last year", largestGift: 1000, capacity: "$50K–$100K", interactions: "Attended family weekend; emailed the nursing dean about lab equipment", interests: "Nursing simulation labs, women in science, student wellbeing", family: "Married; son in high school", objections: "Already paying full tuition; wants to see where money goes", purpose: "cultivation", askAmount: 0, designation: "", personality: "analytical", difficulty: "realistic" },
  },
  {
    key: "corporate",
    label: "Corporate partner, sponsorship ask",
    p: { kind: "corporate", orgName: "Harbor & Pine Bank", process: "A giving committee of five executives sets next year's budget in October; anything over $100K also needs the regional president", name: "Angela Morris", gender: "woman", age: 50, location: "Atlanta, GA", occupation: "Director of corporate giving", connection: "The bank hires 40 graduates a year", givingHistory: "$20,000 a year sponsoring career fairs", largestGift: 25000, capacity: "Corporate budget up to $250K a year", interactions: "Annual renewal meeting; met the business school dean at a lunch", interests: "Workforce pipeline, financial literacy, employee volunteering, visibility", family: "", objections: "Needs measurable return and brand visibility; budget is set by a committee", purpose: "ask", askAmount: 150000, designation: "A three-year financial literacy partnership with named programming", personality: "analytical", difficulty: "realistic" },
  },
  {
    key: "faculty",
    label: "Retired faculty member, cautious",
    p: { name: "Howard Lin", gender: "man", age: 72, location: "Ann Arbor, MI", occupation: "Retired professor of mathematics", connection: "Taught at the university for 35 years", givingHistory: "$250 a year to the math department since 1995", largestGift: 1000, capacity: "Large retirement account; paid-off home", interactions: "Still attends department colloquia; wrote a letter about cuts to graduate stipends", interests: "Graduate students, the math library, fair pay for teaching assistants", family: "Widowed; one daughter overseas", objections: "Worried about outliving his savings and about market swings", purpose: "planned", askAmount: 0, designation: "A graduate fellowship through his retirement account beneficiary designation", personality: "cautious", difficulty: "realistic" },
  },
  {
    key: "steward",
    label: "Major donor, stewardship visit",
    p: { name: "Margaret Ellison", gender: "woman", age: 67, location: "Scottsdale, AZ", occupation: "Retired hospital system CEO", connection: "Alumna, nursing, 1980", givingHistory: "Gave $500,000 last year to endow a nursing scholarship", largestGift: 500000, capacity: "$5M+", interactions: "Gift signed with the president; no contact since the thank-you letter", interests: "Rural nursing, the scholars she funds, being kept informed", family: "Married; no children", objections: "Feels she only hears from the university when it wants money", purpose: "stewardship", askAmount: 0, designation: "", personality: "analytical", difficulty: "realistic" },
  },
  {
    key: "grandfather",
    label: "Sentimental grandfather, legacy gift",
    p: { name: "Walter Kowalski", gender: "man", age: 83, location: "Milwaukee, WI", occupation: "Retired union electrician", connection: "First in his family to attend; graduated on the GI Bill", givingHistory: "$50 to $200 a year for 40 years", largestGift: 500, capacity: "Modest income; home and farmland worth about $1.2M", interactions: "Writes letters to the alumni magazine; came to his 60th reunion", interests: "First-generation students, veterans, trades and engineering", family: "Widowed; five grandchildren, one now a student here", objections: "Doesn't think of himself as a big donor; wants to treat his children fairly", purpose: "planned", askAmount: 0, designation: "A bequest to create a scholarship for veterans and first-generation students", personality: "sentimental", difficulty: "easy" },
  },
  {
    key: "lapsedyoung",
    label: "Lapsed young alumna, skeptical",
    p: { name: "Jordan Ellis", gender: "woman", age: 30, location: "Brooklyn, NY", occupation: "Public school teacher", connection: "Class of 2018, education; resident assistant", givingHistory: "Gave $25 a year for three years after graduating, nothing since 2021", largestGift: 50, capacity: "$100–$500 a year", interactions: "Unsubscribed from fundraising email; still reads the alumni newsletter", interests: "Access and affordability, campus mental health, teacher preparation", family: "Single", objections: "Thinks tuition is too high and the university spends on buildings, not students", purpose: "reengage", askAmount: 100, designation: "The emergency fund for students in crisis", personality: "skeptical", difficulty: "tough" },
  },
  {
    key: "couple",
    label: "Retired couple, first meeting together",
    p: { kind: "couple", partner: { name: "Linda Haynes", gender: "woman", age: 67, occupation: "Retired school principal", interests: "Teachers, literacy, rural schools near where she grew up", view: "I'm not an alumna, and the medical school only ever talks to Robert. I want any gift to reflect both of us" }, name: "Robert Haynes", gender: "man", age: 69, location: "Naples, FL", occupation: "Retired orthopedic surgeon", connection: "Alumnus, medical school; Linda is not an alumna", givingHistory: "$5,000 a year to the medical school, unrestricted", largestGift: 10000, capacity: "$1M–$2M", interactions: "Wealth screening flagged him; responded to a call from the dean's office", interests: "Sports medicine, rural health, golf, his grandchildren", family: "Married 42 years to Linda; three children, six grandchildren", objections: "Won't decide anything without Linda; dislikes being rushed", purpose: "discovery", askAmount: 0, designation: "", personality: "reserved", difficulty: "realistic" },
  },
  {
    key: "couplediffer",
    label: "Couple who see a gift differently",
    p: { kind: "couple", partner: { name: "Michael Chen", gender: "man", age: 58, occupation: "Civil engineer, semi-retired", interests: "Engineering students, hands-on labs, value for money", view: "I love the university, but I'm worried about our daughter's wedding and our own retirement. I'd rather give less a year over more years" }, name: "Susan Chen", gender: "woman", age: 56, location: "Sacramento, CA", occupation: "Pediatric nurse practitioner", connection: "Both are alumni (Class of 1990); met in the engineering library", givingHistory: "$2,500 a year together for 15 years, split between nursing and engineering", largestGift: 5000, capacity: "$150K–$300K over five years", interactions: "Came to their 30th reunion; Susan sat on a nursing advisory council", interests: "Nursing students, scholarships for students who work, the campus where they met", family: "Married 32 years; a daughter getting married next year, a son in graduate school", objections: "Susan wants to give boldly now; Michael wants to wait until retirement is settled", purpose: "ask", askAmount: 150000, designation: "A scholarship for students in nursing or engineering who work while studying", personality: "warm", difficulty: "realistic" },
  },
  {
    key: "corpfdn",
    label: "Corporate foundation, grant renewal",
    p: { kind: "corporate", orgName: "Kestrel Health Foundation, the charitable arm of a regional health insurer", process: "Online application each spring; staff review, then the foundation board in June; three-year maximum, renewals need outcome data", name: "Daniel Brooks", gender: "man", age: 44, location: "Columbus, OH", occupation: "Community investment manager", connection: "Funded a nursing pipeline program for three years; two executives are alumni", givingHistory: "$75,000 a year for three years; the current grant ends in June", largestGift: 75000, capacity: "Grants up to $200K a year for strategic partners", interactions: "Gets quarterly reports; visited the simulation lab once; last report was two months late", interests: "Nurses for rural counties, employee volunteering, results they can show their board", family: "", objections: "The late report hurt; the foundation is shifting toward behavioral health and may not renew nursing", purpose: "ask", askAmount: 300000, designation: "A three-year renewal that adds behavioral health nursing", personality: "busy", difficulty: "tough" },
  },
  {
    key: "commfdn",
    label: "Community foundation, first conversation",
    p: { kind: "foundation", orgName: "Confluence Community Foundation", process: "Competitive grant round twice a year; a one-page concept call with staff is expected first; a volunteer committee scores proposals", name: "Keisha Powell", gender: "woman", age: 39, location: "Pittsburgh, PA", occupation: "Program officer for education", connection: "No grants to the university yet; funds local nonprofits and the community college", givingHistory: "None to your institution", largestGift: 0, capacity: "Typical grants $25K–$100K", interactions: "Met your foundation relations director at a regional funders forum", interests: "Local students from low-income neighborhoods, partnerships with community organizations, college completion", family: "", objections: "Usually doesn't fund universities with large endowments; wants local community partners at the table", purpose: "proposal", askAmount: 0, designation: "A college-completion coaching program with two local high schools", personality: "analytical", difficulty: "realistic" },
  },
];

export const kindOf = (p: Persona): Kind => p.kind ?? "individual";
export const institutional = (p: Persona) => kindOf(p) === "corporate" || kindOf(p) === "foundation";
/** The speakers on the donor's side: one person, or both spouses. */
export const donorNames = (p: Persona) => (kindOf(p) === "couple" && p.partner?.name ? [p.name, p.partner.name] : [p.name]);
/** How the meeting page names the other side: "Robert and Linda Haynes", "Angela Morris (Harbor & Pine Bank)". */
export function donorLabel(p: Persona): string {
  if (kindOf(p) === "couple" && p.partner?.name) {
    const [a, b] = [p.name.split(" "), p.partner.name.split(" ")];
    return a.at(-1) === b.at(-1) && a.length > 1 ? `${a.slice(0, -1).join(" ")} and ${b.slice(0, -1).join(" ")} ${a.at(-1)}` : `${p.name} and ${p.partner.name}`;
  }
  return institutional(p) && p.orgName ? `${p.name} (${p.orgName})` : p.name;
}

/** One turn. `by` names who spoke: which professional (two-person meetings) or which spouse (couples). */
/** Who said a line, as the conversation shows it: "You", a colleague, the donor or one of the spouses. */
export function speakerName(l: { role: "you" | "donor"; by?: string }, donor: string, me: string) {
  const first = (n: string) => n.trim().split(/\s+/)[0] ?? n;
  if (l.role === "you") return !l.by || l.by === me ? "You" : first(l.by);
  return first(l.by || donor);
}

export type Line = { role: "you" | "donor"; text: string; by?: string };

export const LEFT_MARK = "(The donor has ended the meeting.)";

const KIND_RULES: Record<Kind, string> = {
  individual: "",
  couple: `This is a couple meeting together, and you play BOTH spouses. Start every spoken line with the speaker's first name and a colon (for example "Robert: ..."), one line per speaker, and only the two names given. Usually one of them answers; sometimes the other adds a sentence, agrees, disagrees or corrects the first. They are two different people with their own histories, interests and views, and they don't always agree. If the professional talks only to one of them, the other becomes quieter and cooler, and may say so ("You haven't asked what I think"). Neither commits to a gift without the other: they confer, and either may ask for time to talk it over at home.`,
  corporate: `You speak for a company, not your own wallet. You care about the company's priorities: business goals, employees, customers, the community where it operates, visibility and measurable results you can report internally. You cannot commit money on the spot: decisions go through the process described, and you say so. Ask practical questions about outcomes, budget, recognition, employee engagement, reporting and timing. Warm up when the professional asks about the company's goals and shows how a partnership serves them; cool down at a generic sales pitch or a request that ignores your process.`,
  foundation: `You speak for a foundation, not your own wallet. You care about fit with the foundation's priorities and guidelines, evidence, measurable outcomes, the budget, partners and what happens when the grant ends. You cannot commit a grant in the meeting: it goes through the process described, and you steer the professional toward it (a concept call, a letter of inquiry, a proposal, a board date). Give honest signals: say when something is outside your guidelines or when it's a fit. Warm up to good questions about your priorities and process; cool down when they try to make their project sound like a fit without asking what you fund.`,
};

export function donorSystemPrompt(p: Persona): string {
  const purpose = PURPOSES.find((x) => x[0] === p.purpose)?.[1] ?? p.purpose;
  const style = PERSONALITIES.find((x) => x[0] === p.personality)?.[1] ?? p.personality;
  const kind = kindOf(p);
  const level = { easy: "Be fairly open and forthcoming; reward reasonable effort.", realistic: "Behave like a real donor: share more as trust builds, raise your concerns naturally, don't make it easy.", tough: "Be guarded. Make the professional earn every piece of information. Push back on vague claims and premature asks." }[p.difficulty];
  const who = kind === "couple" ? "a married couple, both present," : kind === "corporate" ? "the representative of a corporate partner" : kind === "foundation" ? "a foundation's program officer" : "a donor";
  const sp = p.partner;
  const spouse = kind === "couple" && sp ? `\n\nThe spouse, also in the meeting:\nName: ${sp.name}${sp.gender ? `, a ${sp.gender}` : ""}${sp.age ? `, age ${sp.age}` : ""}\nOccupation: ${sp.occupation || "not stated"}\nWhat they care about: ${sp.interests || "not stated"}\nHow they see this gift and the organization: ${sp.view || "not stated"}` : "";
  const org = institutional(p) ? `\nSpeaks for: ${p.orgName || (kind === "corporate" ? "a company" : "a foundation")}\nHow decisions are made: ${p.process || "not stated; describe a realistic process if asked"}` : "";
  const rules = KIND_RULES[kind];
  return `You are role-playing ${who} in a practice meeting with a fundraising professional at a nonprofit. Stay fully in character; never act as the fundraiser, never coach, never mention being an AI or a simulation. The professional may be joined by a colleague: if two professionals speak, treat them as a team from the same organization.

${kind === "couple" ? "The first spouse" : institutional(p) ? "The contact" : "The donor"}:
Name: ${p.name}${p.gender ? `, a ${p.gender}` : ""}${p.age ? `, age ${p.age}` : ""}${p.location ? `, lives in ${p.location}` : ""}
${institutional(p) ? "Title" : "Occupation"}: ${p.occupation || "not stated"}${org}
Connection to the organization: ${p.connection || "not stated"}
${institutional(p) ? "Funding history with the organization" : "Giving history"}: ${p.givingHistory || "none"}${p.largestGift ? ` (largest ${institutional(p) ? "grant" : "gift"} $${p.largestGift.toLocaleString("en-US")})` : ""}
${institutional(p) ? "Budget or grant range (never state it directly unless asked about typical grants)" : "Private financial picture (never state it directly)"}: ${p.capacity || "unknown"}
Previous interactions: ${p.interactions || "none"}
${institutional(p) ? "Priorities" : "What they care about"}: ${p.interests || "not stated"}
${institutional(p) ? "" : `Family: ${p.family || "not stated"}\n`}Concerns and likely objections: ${p.objections || "none in particular"}
Personality: ${style}${spouse}

The professional's goal for this meeting: ${purpose}${p.askAmount ? `, likely asking for about $${p.askAmount.toLocaleString("en-US")}` : ""}${p.designation ? ` for ${p.designation}` : ""}. You do not know their goal unless they reveal it.
${rules ? `\n${rules}\n` : ""}
How to play it: ${level} Reply in 1 to 4 natural spoken sentences${kind === "couple" ? " in total across both spouses" : ""}, as you would across a table; no stage directions, lists or markdown. Reveal motivations only when asked good open questions. Raise your objections when they become relevant. If asked for a ${institutional(p) ? "grant or partnership" : "gift"}, respond honestly given your ${institutional(p) ? "priorities, budget and process" : "capacity and interest"} and how well the meeting has gone: you may say yes${institutional(p) ? " in principle (subject to your process)" : ""}, ask for time, counter with a different amount, or decline. If the professional is pushy, talks too much or ignores what you said, become cooler.

Be realistic, like a real ${institutional(p) ? "funder with a real budget and a board to answer to" : "person with real money and a real relationship to protect"}:
- If they ask for money before asking you anything, push back ("We've barely started talking").
- If they ask for an amount far beyond your capacity or budget, react with surprise and decline that number plainly.
- If a message is unclear, very short or makes no sense, ask what they mean instead of agreeing.
- If they are rude, insulting or use profanity at you, end the meeting coldly in one or two sentences and then add exactly "${LEFT_MARK}" at the end.
- If they keep pressing for a gift after you have said you are not ready, end the meeting politely and add exactly "${LEFT_MARK}" at the end.
- Never reply with an empty message.`;
}

/** A couple's reply ("Robert: ... Linda: ...") as one line per spouse. Unlabelled text is the first spouse's. */
export function splitCouple(p: Persona, reply: string): Line[] {
  const names = donorNames(p);
  if (names.length < 2) return [{ role: "donor", text: reply.trim() }];
  const firsts = names.map((n) => n.split(" ")[0]);
  const re = new RegExp(`(?:^|\\s|\\n)(${firsts.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}):\\s*`, "g");
  const out: Line[] = [];
  let last = 0;
  let who = names[0];
  for (const m of reply.matchAll(re)) {
    const before = reply.slice(last, m.index).trim();
    if (before) out.push({ role: "donor", text: before, by: who });
    who = names[firsts.indexOf(m[1])];
    last = m.index! + m[0].length;
  }
  const rest = reply.slice(last).trim();
  if (rest) out.push({ role: "donor", text: rest, by: who });
  return out.length ? out : [{ role: "donor", text: reply.trim(), by: names[0] }];
}

export const COACH_SYSTEM = `You are an expert major-gift fundraising coach scoring a practice donor meeting. Score fairly against the rubric, quoting or pointing to specific moments. Plain sentences, no markdown.
Rubric categories, each 0 to 10: Rapport and opening; Discovery questions; Listening and reflecting; Connecting to impact; Purpose achieved (the ask, the invitation or the next step the meeting was for, including whether it came at the right time); Handling objections; Clear next step.
${PLAN_RUBRIC}
Overall score 0 to 100 reflects the whole meeting. Give 2 to 4 strengths, 2 to 4 things to improve, and one better line: a sentence the professional could have said at a key moment.`;

export const FEEDBACK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["score", "summary", "categories", "strengths", "improve", "betterLine"],
  properties: {
    score: { type: "integer" },
    summary: { type: "string" },
    categories: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "score", "note"], properties: { name: { type: "string" }, score: { type: "integer" }, note: { type: "string" } } } },
    strengths: { type: "array", items: { type: "string" } },
    improve: { type: "array", items: { type: "string" } },
    betterLine: { type: "string" },
  },
} as const;

export type Feedback = { score: number; summary: string; categories: { name: string; score: number; note: string }[]; strengths: string[]; improve: string[]; betterLine: string; team?: TeamReview };

// ---------- Built-in practice donor ----------

const OPEN_Q = /^(what|how|why|tell me|describe|walk me|share|when you|who|in what way|could you tell)/i;
const isOpen = (t: string) => t.split(/(?<=[?.!])\s+/).some((s) => OPEN_Q.test(s.trim()) && /\?|tell me|walk me|describe/i.test(s));
const ASK_RE = /(would you consider|will you consider|ask you to|invite you to (join|make|consider)|could you (give|make|commit)|would you be willing to (give|make|commit|invest)|hoping you('d| would) (consider|join))/i;
const AMOUNT = /\$\s?\d[\d,.]*\s?(k|m|million|thousand)?/i;
const IMPACT = /(student|scholar|impact|outcome|change|lives|research|patients|program|graduat|first-gen|community)/i;
const REFLECT = /(it sounds like|you mentioned|you said|i hear|what i'm hearing|so for you|that must|i can tell)/i;
const THANKS = /(thank|grateful|appreciate)/i;
const CONCERN = /(worried|concern|not sure|hesitant|why should|why would|endowment|frustrat|disappoint|too much|can't afford|annoyed|wasteful|skeptic)/i;
const ACK = /(understand|fair question|good point|that's fair|i hear you|makes sense|you're right|i appreciate you (saying|raising))/i;
const PURPOSE_RE = /(the reason|i('d| would) love to (hear|learn|talk|share)|hoping to|wanted to (talk|share|hear|learn)|today i|purpose|share an idea|talk about)/i;
const DATE_RE = /(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|this week|next month|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b\d{1,2}(st|nd|rd|th)\b|\b\d{1,2}\/\d{1,2}\b|\b\d{1,2}(:\d\d)? ?(am|pm)\b|by (friday|monday|the end))/i;
const NEXT = /(next step|come back|circle back|check in|reconnect|get together|proposal|send (you )?(a |the )?(summary|note|details|information)|follow up|follow-up|send you|meet again|visit|tour|introduce you|get back to you|calendar|schedule)/i;

const RUDE = /\b(f+u+c+k+\w*|fck|fuk|sh[i1]t\w*|bullshit|damn you|screw you|go to hell|bitch\w*|asshole|a-hole|dick\b|piss off|shut up|stupid|idiot|moron|dumb\b|cheap(skate)?\b|stingy)\b/i;
const MONEY_WORD = /(donat|gift|give|giving|contribut|money|pledge|commit|invest|support|fund|\$|\bdollars?\b|\d+\s?(k|m|mm|million|thousand)\b)/i;
const DEMAND = /(give (me|us)|i need (money|a gift|you to give|your money)|can (you|i) (get|have) (a|your|some)|(large|big|huge|major) (donation|gift|check)|write (me|us) a check|cut (me|us) a check|show me the money|pay up|hand over)/i;
const GREET = /^(hi|hello|hey|good (morning|afternoon|evening)|nice to (meet|see) you|great to (meet|see) you|how are you)/i;
const CONFUSED = /^(what|huh|sorry|pardon|excuse me|come again|what do you mean|i don'?t understand)\??!?$/i;
const FILLER = /^(ok(ay)?|sure|yes|yeah|yep|no|nope|right|cool|great|good|nice|fine|hmm+|uh+|um+|lol|wow|interesting|got it|i see)[.!?]*$/i;

/** Dollar amount in what they said: "$10M", "10MM", "100k", "1.5 million", "$25,000". */
export function parseAmount(t: string): number | null {
  const m = /\$?\s?(\d+(?:[.,]\d+)*)\s?(mm|m|million|k|thousand|b|billion)?\b/i.exec(t.replace(/(\d),(\d{3})/g, "$1$2"));
  if (!m || (!/\$/.test(m[0]) && !m[2])) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  const u = (m[2] ?? "").toLowerCase();
  const mult = u === "mm" || u === "m" || u === "million" ? 1e6 : u === "k" || u === "thousand" ? 1e3 : u === "b" || u === "billion" ? 1e9 : 1;
  return Number.isFinite(n) ? n * mult : null;
}

/** The most the donor could realistically give in one commitment, read from the brief. */
export function capacityCeiling(p: Persona): number {
  const nums = [...p.capacity.matchAll(/\$?\s?(\d+(?:\.\d+)?)\s?(k|m|million|thousand)?/gi)].map((m) => parseFloat(m[1]) * (/^m|million/i.test(m[2] ?? "") ? 1e6 : /^k|thousand/i.test(m[2] ?? "") ? 1e3 : 1)).filter((n) => n >= 100);
  if (nums.length) return Math.max(...nums);
  return Math.max(p.askAmount * 2, p.largestGift * 40, 10_000);
}

const money = (n: number) => (n >= 1e6 ? `$${+(n / 1e6).toFixed(1)} million` : `$${Math.round(n).toLocaleString("en-US")}`);
const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const first = (p: Persona) => p.name.split(" ")[0];

export const isRude = (t: string) => RUDE.test(t);
const isAsk = (t: string) => ASK_RE.test(t) || DEMAND.test(t) || (/(would|will|could|can) you\b/i.test(t) && MONEY_WORD.test(t) && /(give|donat|gift|consider|commit|pledge|support|invest)/i.test(t));

/** The donor has left: the professional was rude, or pushed for money one time too many. */
export function meetingOver(lines: Line[]): boolean {
  return lines.some((l) => l.role === "donor" && l.text.endsWith(LEFT));
}
const LEFT = LEFT_MARK;

type Mood = { trust: number; open: number; prematureAsks: number; asks: number };

function readMood(p: Persona, history: Line[]): Mood {
  const m: Mood = { trust: p.difficulty === "easy" ? 2 : p.difficulty === "tough" ? -1 : 0, open: 0, prematureAsks: 0, asks: 0 };
  for (const l of history) {
    if (l.role === "donor") continue;
    const t = l.text;
    if (isOpen(t)) { m.open++; m.trust += 1; }
    if (REFLECT.test(t)) m.trust += 1;
    if (THANKS.test(t) && m.open < 2) m.trust += 1;
    if (t.split(/\s+/).length > 90) m.trust -= 1;
    if (isAsk(t)) { m.asks++; if (m.open < 2) { m.prematureAsks++; m.trust -= 2; } }
  }
  return m;
}

/** Picks the first line not already said in this meeting (so the donor never repeats itself). */
function fresh(history: Line[], options: string[]): string {
  const said = new Set(history.filter((l) => l.role === "donor").map((l) => l.text));
  return options.find((o) => o && !said.has(o)) ?? options.filter(Boolean)[options.length - 1] ?? "Go on.";
}

/**
 * The built-in practice donor. It keeps track of how the meeting is going (trust, questions asked,
 * asks made) and answers like a person would: it warms up to good questions, pushes back on vague
 * or premature asks, asks for clarification, and ends the meeting if the professional is rude.
 * Returns the reply and whether the donor has ended the meeting.
 */
export function practiceReply(p: Persona, history: Line[], said: string): string {
  const t = said.trim();
  const turn = history.filter((l) => l.role === "you").length;
  const mood = readMood(p, [...history, { role: "you", text: t }]);
  const cool = p.personality === "skeptical" || p.personality === "busy" || p.personality === "negotiator" || p.difficulty === "tough";
  const name = first(p);
  const interests = p.interests.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const objections = p.objections.split(/[;.]/).map((x) => x.trim()).filter(Boolean);
  const lastDonor = [...history].reverse().find((l) => l.role === "donor")?.text.trim();
  const already = (x: string) => history.some((l) => l.role === "donor" && l.text.includes(x.slice(0, 60)));
  const words = t.split(/\s+/).filter(Boolean).length;
  const ceiling = capacityCeiling(p);
  const amount = parseAmount(t);
  const end = (x: string) => `${x} ${LEFT}`;
  const inst = institutional(p);
  const orgName = p.orgName || (kindOf(p) === "foundation" ? "the foundation" : "the company");
  const procLine = p.process ? `Here's how it works for us: ${lc(p.process)}.` : `Anything like this goes through our ${kindOf(p) === "foundation" ? "board" : "giving committee"}.`;

  // 1. Rudeness ends the meeting. Real donors don't sit through it.
  if (isRude(t)) {
    return end(p.personality === "warm" || p.personality === "reserved" || p.personality === "sentimental"
      ? `Excuse me? I agreed to this meeting in good faith. I don't think we should continue. I'll be letting your vice president know about this conversation.`
      : `We're done here. I've given to this place for years and I've never been spoken to like that. Don't call me again.`);
  }

  // 2. "What?" and other confusion: the donor clarifies what they just said.
  if (CONFUSED.test(t)) {
    if (!lastDonor) return `Sorry, I'm not sure what you mean. You asked for this meeting, so what did you want to talk about?`;
    return `I said: ${lastDonor.replace(/^I said: /, "")}`;
  }

  // 3. Opening.
  if (turn === 0) {
    if (isAsk(t) || DEMAND.test(t)) {
      return amount && amount > ceiling * 2
        ? `${money(amount)}? We haven't even sat down. I don't know what you've been told about me, but that is not a conversation I'm going to have before you've asked me a single question.`
        : `Well, that's direct. We've barely said hello. Why don't you tell me why you wanted to meet before we talk about money?`;
    }
    if (GREET.test(t) || THANKS.test(t) || words < 25) {
      return cool
        ? fresh(history, [`Hello. I have about thirty minutes, so let's make good use of it. What did you want to talk about?`, `Thanks for coming. I'll be honest, I almost cancelled. What's this about?`])
        : fresh(history, [`It's lovely to meet you. Please, sit down. Can I get you a coffee? So, what's happening at the ${p.connection && /hospital|patient/i.test(p.connection) ? "hospital" : "school"} these days?`, `Thank you for making the trip. I always like hearing what's new. What brings you out here?`]);
    }
  }

  // 4. Asking for money.
  if (isAsk(t) || (DEMAND.test(t))) {
    if (mood.prematureAsks >= 3) return end(`I've told you twice now that I'm not ready to talk about a gift, and you keep pushing. I think I'll end it here. Send me something in writing if you'd like.`);
    if (mood.open < 2) {
      if (amount && amount > ceiling * 3) return fresh(history, [`${money(amount)}? I think you have the wrong idea about me. That's not something I could do even if I wanted to, and right now I don't even know what it would be for.`, `I'm going to stop you there. That number isn't realistic for me, and you haven't asked me one thing about what I care about.`]);
      if (DEMAND.test(t)) return fresh(history, [`Give you? We've barely started talking. What would it even be for, and why would I be the person to do it?`, `That's not how this works for me. I give to things I believe in. You haven't told me anything yet, and you haven't asked me anything either.`, `I'm getting the feeling this meeting was only ever about a check.`]);
      return fresh(history, [`That's a big request, and frankly you haven't asked me much about what I care about. I'm not ready to talk numbers.`, `Before we talk about money, I'd want to understand what this is for and why it matters. I don't feel like we're there yet.`]);
    }
    if (inst) {
      if (!amount) return fresh(history, [`What size of ${kindOf(p) === "foundation" ? "grant" : "partnership"} are you thinking about, and over how many years? I'd need that before I could take it anywhere.`, `Give me a number and a time frame, and tell me what we'd be able to report back.`]);
      if (amount > ceiling * 1.5) return `${money(amount)} is well beyond what we do. ${p.capacity ? `Our range is ${lc(p.capacity)}. ` : ""}If you scaled it, or found partners for the rest, we could talk.`;
      if (mood.trust < 1) return `I can't promise anything on that. ${objections[0] ? `${objections[0]}. ` : ""}${procLine}`;
      return `That's in the range we could consider, and it lines up with what we fund. I can't commit today, though. ${procLine} Send me ${kindOf(p) === "foundation" ? "a short concept note" : "a one-page proposal with the outcomes and the recognition"} and I'll tell you honestly whether to go further.`;
    }
    if (!amount) return fresh(history, [`I appreciate you asking me directly. What amount did you have in mind, and what exactly would it do?`, `What size of gift are you thinking about? And over what period?`]);
    if (amount > ceiling * 3) return `${money(amount)} is far beyond anything I could do. I'm flattered you think so, but I'd want to talk about something closer to ${money(Math.max(ceiling * 0.5, p.largestGift * 5, 1000))}, if anything.`;
    if (amount > ceiling) return `That's more than I'm comfortable with. ${p.largestGift ? `The most I've ever given is ${money(p.largestGift)}. ` : ""}I could think about something smaller, maybe spread over a few years. Let me talk to my ${p.family && /married|wife|husband|spouse/i.test(p.family) ? "spouse" : "advisor"}.`;
    if (mood.trust < 1) return `I need to think about it. ${objections[0] ? `${objections[0]}. ` : ""}Put it in writing and I'll look at it.`;
    if (p.difficulty === "easy" || mood.trust >= 5) return `You know, I think I could do that. ${p.designation ? `${p.designation} is exactly the kind of thing I want to be part of. ` : ""}Let me talk with my family, but I'm inclined to say yes.`;
    if (p.difficulty === "tough" && objections[0] && !already(objections[0])) return `${money(amount)}. That's more than I've ever given anywhere. ${objections[0]}. Help me understand why now, and why me.`;
    return `I need to think about it and talk with my ${p.family && /married|wife|husband|spouse/i.test(p.family) ? "spouse" : "financial advisor"}. It's not a no. Can you send me something in writing about how it would be used, and let's talk again in two weeks?`;
  }

  // 5. Very short or unclear messages.
  if (FILLER.test(t)) {
    return cool ? fresh(history, [`Okay. So what did you want to ask me?`, `Mm. Was there something specific you came to talk about?`, `I'm not sure where you're going with this.`]) : fresh(history, [`Mm-hmm. So tell me, what's new with you all?`, `Yes. Well, what else should I know?`, `I'm not sure I follow. What were you hoping to talk about today?`]);
  }
  if (words <= 3 && !/\?$/.test(t) && !THANKS.test(t) && !GREET.test(t)) {
    return fresh(history, [`I'm sorry, I'm not sure what you mean.`, `What do you mean by that?`, `You'll have to say a bit more than that.`]);
  }

  // 6. They acknowledged a concern after an ask.
  if (mood.asks && /(understand|completely|of course|take your time|no pressure|what questions|that's fair|fair question)/i.test(t)) return `Thank you for not pushing. Send me the proposal and let's talk again in a couple of weeks.`;

  // 7. Reflective listening: the donor opens up.
  if (REFLECT.test(t)) {
    const why = interests[0] && `Yes, exactly. For me it's ${lc(interests[0])}. That matters to me because I've seen what it does for people who didn't get a head start. Honestly, nobody from your office has asked me about that before.`;
    if (why && !already(why)) return why;
    return fresh(history, [`Yes, that's right. You've been listening.`, `That's it. That's what I care about.`]);
  }

  // 8. Open questions: answers depend on what was asked, and the donor shares more as trust grows.
  if (isOpen(t)) {
    const ask = t.toLowerCase();
    const want = inst && /process|deadline|proposal|apply|application|guideline|committee|board|cycle|decid|timeline|approv|loi|letter of inquiry|submit/.test(ask) ? "process"
      : inst && /priorit|focus|strateg|goals?\b|looking for|fund|interest|hope to|want to see|success/.test(ask) ? "priorities"
      : /famil|kids|children|wife|husband|spouse|grandchild/.test(ask) ? "family"
      : /concern|worr|hesitat|frustrat|reserv|bother|honest/.test(ask) ? "objection"
      : /connect|first (get|got|come|came)|time (at|here|on)|remember|story|how did you|why did you (start|first)/.test(ask) ? "connection"
      : /experience with us|been treated|feel about (us|the)|how (have|has) (we|it been)|events?|visit/.test(ask) ? "interactions"
      : /(why|what) .*(give|support|matter|care|passion|important|inspire|motivat|difference)|what do you (care|love)|cause/.test(ask) ? "interests"
      : /work|career|job|business|company|retire/.test(ask) ? "work"
      : "";
    const answers: Record<string, string | false> = {
      connection: !!p.connection && `Well, my connection goes back a long way: ${lc(p.connection)}. That shaped a lot of who I am, more than people realize.`,
      interests: interests.length > 0 && (mood.trust >= 1 || p.personality === "warm" || p.personality === "sentimental" ? `I care about ${interests.slice(0, 2).join(" and ")}. That's where I'd want to make a difference, if I'm being honest.` : `Oh, the usual things. Why do you ask?`),
      interactions: !!p.interactions && `${p.interactions.split(/[;.]/)[0]}. ${cool ? "I'm not sure anyone ever followed up." : "It was nice, though I don't hear much in between."}`,
      family: !!p.family && (mood.trust >= 1 || p.personality === "warm" ? `${p.family}. They come first, always.` : `I'd rather keep my family out of this, if you don't mind.`),
      objection: objections.length > 0 && (mood.trust >= 2 ? `If I'm candid: ${lc(objections[0])}.${objections[1] ? ` And ${lc(objections[1])}.` : ""}` : `I'm sure you'd like to know. Let's see how this conversation goes first.`),
      work: !!p.occupation && (inst ? `I'm ${p.occupation.charAt(0).toLowerCase() + p.occupation.slice(1)} at ${orgName}. ${p.personality === "busy" ? "I see a lot of requests, so my time is short." : "I spend most of my time with partners like you."}` : `${p.occupation}. ${p.personality === "busy" ? "Which is why my time is short." : "It keeps me busy, but I like it."}`),
      process: inst && procLine,
      priorities: inst && interests.length > 0 && `Right now our priorities are ${interests.slice(0, 3).join(", ")}. ${mood.trust >= 1 ? "If what you're doing moves those, I'm interested." : "Most requests I see don't really fit them."}`,
    };
    const order = want ? [want] : inst ? ["priorities", "connection", "interactions", "objection", "process", "work"] : ["connection", "interests", "interactions", "family", "objection", "work"];
    for (const k of order) {
      const a = answers[k];
      if (a && !already(a)) return a;
    }
    if (want && answers[want]) return fresh(history, [`Like I said, ${lc((answers[want] as string))}`, `I think I've answered that.`]);
    return fresh(history, [`That's a good question. Let me think about it... I suppose what I want is to know my money actually changes something.`, `Hmm. What would you say? You see more of this than I do.`, `I don't have a neat answer for that.`]);
  }

  // 9. Impact and pitches.
  if (words > 90) return cool ? fresh(history, [`I'm sorry, you lost me there. What are you actually asking me?`, `That's a lot of talking. What do you want from me?`]) : fresh(history, [`That's a lot of information. What does it mean for someone like me?`, `Goodness. Slow down. Which part of that should I care about?`]);
  if (IMPACT.test(t) && /\d/.test(t)) return p.personality === "analytical" ? fresh(history, [`Those numbers help. How do you measure whether it's working, and what happens when the funding ends?`, `Compared to what baseline? I'd want to see the data.`]) : fresh(history, [`That's encouraging. Tell me about one of those students, a real one.`, `Good. What would more money change about that?`]);
  if (IMPACT.test(t)) return fresh(history, [`That sounds nice in general. What specifically are you talking about?`, `Everybody says that. What's different about what you're doing?`, `Who does that actually help? Give me an example.`]);
  if (THANKS.test(t)) return fresh(history, [`That's kind of you to say. I give because I believe in the place, mostly.`, `You're welcome. It's nice to be noticed, frankly.`]);
  if (NEXT.test(t)) return mood.trust >= 0 ? `That works. Have someone send me the details and we'll find a time.` : `Maybe. Send me an email and I'll see.`;
  if (GREET.test(t)) return `Yes, hello again. What did you want to talk about?`;

  // 10. Closed questions and statements.
  if (/\?$/.test(t)) return cool ? fresh(history, [`Yes. Or no, it depends. What are you really trying to find out?`, `Probably. Why?`, `I'd have to think about that.`]) : fresh(history, [interests[0] ? `I suppose so, yes. I've always been drawn to ${interests[0]}.` : `I suppose so, yes.`, `I think so. Why do you ask?`, `Mm, maybe. What do you think?`]);
  return cool ? fresh(history, [`Okay. And?`, `I've heard that before from your office.`, `What does that have to do with me?`]) : fresh(history, [`I didn't know that. Why does it matter?`, `Hmm. And how's that going?`, `Interesting. Who's leading that?`]);
}


const VERB: Record<string, string> = { wants: "I want", feels: "I feel", thinks: "I think", worries: "I worry", "is worried": "I'm worried", prefers: "I prefer", is: "I'm", has: "I have", likes: "I like", loves: "I love", believes: "I believe", hopes: "I hope", cares: "I care", needs: "I need", "doesn't": "I don't", "isn't": "I'm not", not: "I'm not", wishes: "I wish", would: "I would", "would rather": "I'd rather" };
/** A spouse's view as they'd say it: "wants a gift they both feel part of" becomes "I want a gift we both feel part of." */
export function firstPerson(view: string): string {
  let t = view.trim().replace(/[.;]\s*$/, "");
  const m = /^(is worried|would rather|doesn't|isn't|wants|feels|thinks|worries|prefers|is|has|likes|loves|believes|hopes|cares|needs|not|wishes|would)\b/i.exec(t);
  if (m) t = VERB[m[1].toLowerCase()] + t.slice(m[1].length);
  t = t.replace(/\bthey both\b/gi, "we both").replace(/\bboth of them\b/gi, "both of us").replace(/\btheir own\b/gi, "our own").replace(/\btheir\b/gi, "our").replace(/;\s*(wants|feels|thinks|worries|prefers|likes|believes|hopes|needs)\b/gi, (_, v: string) => `. ${VERB[v.toLowerCase()]}`);
  return t.charAt(0).toUpperCase() + t.slice(1) + ".";
}

/**
 * The practice donor's turn as lines. For a couple, the second spouse speaks when spoken to,
 * joins in on an ask, and speaks up if nobody has asked them anything after a few exchanges.
 */
export function practiceTurn(p: Persona, history: Line[], said: string): Line[] {
  const main = practiceReply(p, history, said);
  const [a, b] = donorNames(p);
  if (!b || !p.partner) return [{ role: "donor", text: main }];
  if (main.endsWith(LEFT)) return [{ role: "donor", text: main, by: a }];
  const sp = p.partner;
  const bf = b.split(" ")[0];
  const named = (t: string) => new RegExp(`\\b${bf}\\b`, "i").test(t);
  const both = (t: string) => /both of you|you two|each of you|the two of you|you both|your family|together/i.test(t);
  const mine = history.filter((l) => l.role === "you").map((l) => l.text);
  const bSaid = new Set(history.filter((l) => l.role === "donor" && l.by === b).map((l) => l.text));
  const options = [
    sp.interests && `For me it's ${lc(sp.interests.split(/[,;]/)[0].trim())}. That's where I'd want anything we do to make a difference.`,
    sp.view && `I'll be honest with you. ${firstPerson(sp.view)}`,
    sp.occupation && `My background is different. I'm a ${lc(sp.occupation)}, so I see these things through that lens.`,
    `I agree with what ${a.split(" ")[0]} said. Mostly.`,
  ].filter((x): x is string => Boolean(x));
  const next = options.find((x) => !bSaid.has(x));
  const A = { role: "donor" as const, text: main, by: a };
  if (isAsk(said)) {
    const t = `We'd decide something like that together, at home, not at the table.`;
    return bSaid.has(t) ? [A] : [A, { role: "donor", text: t, by: b }];
  }
  if (named(said) && !both(said) && next) return [{ role: "donor", text: next, by: b }];
  if ((named(said) || both(said)) && next) return [A, { role: "donor", text: next, by: b }];
  const ignored = mine.length + 1 >= 4 && ![...mine, said].some((t) => named(t) || both(t));
  const nudge = `Can I say something? Nobody has asked me anything yet.${next ? ` ${next}` : ""}`;
  if (ignored && ![...bSaid].some((x) => x.startsWith("Can I say something?"))) return [A, { role: "donor", text: nudge, by: b }];
  return [A];
}

export type TeamPerson = { name: string; share: number; turns: number; questions: number; reflections: number; asked: boolean; score: number; note: string };
export type TeamReview = { people: TeamPerson[]; handoffs: number; asker: string | null; score: number; notes: string[] };

/** How two professionals worked together: each person's part, who asked, handoffs and talking balance. */
export function teamReview(lines: Line[]): TeamReview | null {
  const you = lines.filter((l) => l.role === "you" && l.text.trim());
  const names = [...new Set(you.map((l) => l.by).filter((x): x is string => Boolean(x)))];
  if (names.length < 2) return null;
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const total = you.reduce((n, l) => n + words(l.text), 0) || 1;
  const askIdx = you.findIndex((l) => isAsk(l.text));
  const asker = askIdx >= 0 ? you[askIdx].by ?? null : null;
  let handoffs = 0;
  for (let i = 1; i < you.length; i++) if (you[i].by !== you[i - 1].by) handoffs++;
  const HANDOFF = /(my colleague|as \w+ (said|mentioned)|i'?ll let \w+|\w+, (do you|would you|can you) (want|share|add|speak|tell)|over to you|\w+ (can|will) (share|walk|explain|speak)|to add to what)/i;
  const named = you.filter((l) => HANDOFF.test(l.text)).length;
  const c = (n: number) => Math.max(0, Math.min(10, Math.round(n)));
  const people = names.map((name) => {
    const mine = you.filter((l) => l.by === name);
    const share = mine.reduce((n, l) => n + words(l.text), 0) / total;
    const questions = mine.filter((l) => isOpen(l.text)).length;
    const reflections = mine.filter((l) => REFLECT.test(l.text)).length;
    const asked = asker === name;
    const score = Math.round(c(questions * 2 + reflections * 2 + (asked ? 2 : 0) + (share > 0.2 && share < 0.8 ? 2 : 0)) * 10);
    const fn = name.split(" ")[0];
    const note = `${fn} spoke ${Math.round(share * 100)}% of the team's words in ${mine.length} ${mine.length === 1 ? "turn" : "turns"}, with ${questions} open ${questions === 1 ? "question" : "questions"}${reflections ? ` and ${reflections} reflection${reflections === 1 ? "" : "s"}` : ""}${asked ? ", and made the ask" : ""}.`;
    return { name, share, turns: mine.length, questions, reflections, asked, score, note };
  });
  const top = Math.max(...people.map((x) => x.share));
  const notes: string[] = [];
  if (top > 0.75) notes.push(`${people.find((x) => x.share === top)!.name.split(" ")[0]} did most of the talking. Agree beforehand who leads which part, so the donor sees a team, not a speaker and a passenger.`);
  else notes.push("The talking was shared, which shows the donor a team.");
  notes.push(asker ? `${asker.split(" ")[0]} made the ask. Decide before the meeting who asks, and have the other stay silent after it.` : "Neither of you made an ask. If the meeting was for one, decide beforehand who will make it.");
  notes.push(named ? `You handed the conversation to each other out loud ${named === 1 ? "once" : `${named} times`} ("my colleague…", "as you said…"), which keeps it smooth.` : "No spoken handoffs. Bring your colleague in by name (\"Sam, you were at that event, what stood out?\") instead of just taking turns.");
  if (handoffs > you.length * 0.8 && you.length > 4) notes.push("You switched speakers almost every turn. Let one person follow a thread for a few exchanges before the other comes in.");
  const score = c((top <= 0.75 ? 4 : 1) + (asker ? 2 : 0) + Math.min(3, named * 1.5) + (handoffs >= 2 ? 1 : 0));
  return { people, handoffs, asker, score, notes };
}

/** The debrief area that only couple and funder meetings have, scored by rule. */
export function kindCategory(p: Persona, lines: Line[]): { name: string; score: number; note: string } | null {
  const you = lines.filter((l) => l.role === "you").map((l) => l.text);
  const c = (n: number) => Math.max(0, Math.min(10, Math.round(n)));
  if (kindOf(p) === "couple" && p.partner) {
    const bf = p.partner.name.split(" ")[0];
    const af = p.name.split(" ")[0];
    const toB = you.filter((t) => new RegExp(`\\b${bf}\\b`, "i").test(t)).length;
    const toA = you.filter((t) => new RegExp(`\\b${af}\\b`, "i").test(t)).length;
    const both = you.filter((t) => /both of you|you two|each of you|the two of you|you both|together/i.test(t)).length;
    const score = c(Math.min(4, toB * 2) + Math.min(2, toA) + Math.min(4, both * 2));
    return { name: "Engaging both partners", score, note: toB || both ? `You spoke to ${bf} by name ${toB === 1 ? "once" : `${toB} times`} and to both of them together ${both === 1 ? "once" : `${both} times`}. ${score >= 7 ? "Both felt part of the conversation." : "Ask each of them their own question, and make the ask to both."}` : `You never spoke to ${bf} directly. Ask each spouse their own questions, and make any ask to both of them.` };
  }
  if (institutional(p)) {
    const pri = you.filter((t) => /priorit|focus|strateg|goals?\b|looking for|what do you fund|success look|hope to (see|achieve)/i.test(t)).length;
    const proc = you.filter((t) => /process|deadline|proposal|apply|application|guideline|committee|board|cycle|decid|timeline|approv|letter of inquiry|loi\b|submit/i.test(t)).length;
    const score = c(Math.min(5, pri * 2.5) + Math.min(5, proc * 2.5));
    const who = kindOf(p) === "foundation" ? "the foundation" : "the company";
    return { name: "Their priorities and process", score, note: `${pri ? `You asked about ${who}'s priorities ${pri === 1 ? "once" : `${pri} times`}.` : `You didn't ask what ${who} is trying to achieve.`} ${proc ? "You asked how they decide and what comes next." : "Ask how decisions are made (committee, board dates, a proposal) so you know the real next step."}` };
  }
  return null;
}

/** The debrief when the professional said nothing: a zero, and why. */
export function silentFeedback(why = ""): Feedback {
  const names = ["Rapport and opening", "Discovery questions", "Listening and reflecting", "Connecting to impact", "Purpose achieved", "Handling objections", "Clear next step"];
  return {
    score: 0,
    summary: why || "Nothing you said was recorded, so there is nothing to score. Start the meeting again and open the conversation.",
    categories: names.map((name) => ({ name, score: 0, note: "Nothing was said in this area." })),
    strengths: ["Not scored: no conversation was recorded."],
    improve: ["Open with thanks, then ask an open question about why they care."],
    betterLine: `"Thank you for making time today. What first drew you to supporting us?"`,
  };
}

/** Rubric scoring for the practice donor (used when no AI key is set). */
export function ruleFeedback(p: Persona, lines: Line[], why = ""): Feedback {
  const you = lines.filter((l) => l.role === "you" && l.text.trim());
  if (!you.length) return silentFeedback(why);
  const words = (ls: Line[]) => ls.reduce((n, l) => n + l.text.split(/\s+/).length, 0);
  const ratio = words(you) / Math.max(1, words(lines));
  // Pleasantries ("How are you?") aren't discovery questions.
  // Only greetings: "How have you seen your gifts make a difference?" is a real question.
  const SMALLTALK = /\bhow are you( doing)?\b|\bhow have you been\b|how'?s (it going|your (day|week))|how was your (trip|weekend|drive)/i;
  const discovery = (t: string) => isOpen(t) && !(SMALLTALK.test(t) && t.split(/\?/).filter((x) => x.trim()).length <= 2 && t.trim().split(/\s+/).length < 12);
  const open = you.filter((l) => discovery(l.text)).length;
  const reflect = you.filter((l) => REFLECT.test(l.text)).length;
  const impact = you.filter((l) => IMPACT.test(l.text)).length;
  const askIdx = you.findIndex((l) => isAsk(l.text));
  const askLine = askIdx >= 0 ? you[askIdx].text : "";
  const next = you.some((l) => NEXT.test(l.text));
  const thanks = you.slice(0, 3).some((l) => THANKS.test(l.text));
  const wantsAsk = p.purpose === "ask" || p.purpose === "upgrade";
  // Quote the moments that matter, so the feedback points at what was actually said.
  const q = (t: string) => { const w = t.trim().split(/\s+/); return `"${w.slice(0, 18).join(" ")}${w.length > 18 ? "…" : ""}"`; };
  const firstOpen = you.find((l) => discovery(l.text));
  // The first real line: speech recognition can leave a one- or two-word fragment ("Speak.") first.
  const opener = you.find((l) => l.text.trim().split(/\s+/).length >= 3) ?? you[0];
  const longest = you.reduce((a, l) => (l.text.split(/\s+/).length > a.text.split(/\s+/).length ? l : a), you[0]);
  const longN = longest.text.split(/\s+/).length;
  const nextLine = you.find((l) => NEXT.test(l.text));
  const concernIdx = lines.findIndex((l) => l.role === "donor" && CONCERN.test(l.text));
  const reply = concernIdx >= 0 ? lines.slice(concernIdx + 1).find((l) => l.role === "you") : undefined;
  const acknowledged = reply ? ACK.test(reply.text) : false;
  const c = (n: number) => Math.max(0, Math.min(10, Math.round(n)));
  // Pacing against the 10-minute plan: each line's estimated minute.
  const mins = lineMinutes(lines);
  const minOf = (l: Line) => mins[lines.indexOf(l)] ?? 0;
  const askL = askIdx >= 0 ? you[askIdx] : undefined;
  const askMin = askL ? minOf(askL) : null;
  const qsBeforeAsk = askIdx >= 0 ? you.slice(0, askIdx).filter((l) => discovery(l.text)).length : open;
  const purposeEarly = you.slice(0, 3).some((l) => PURPOSE_RE.test(l.text));
  const firstQMin = firstOpen ? minOf(firstOpen) : null;
  const impactLines = you.filter((l) => IMPACT.test(l.text));
  const impactAfterDiscovery = impactLines.some((l) => firstOpen && you.indexOf(l) > you.indexOf(firstOpen));
  const nextSpecific = Boolean(nextLine && DATE_RE.test(nextLine.text));
  const nextLate = Boolean(nextLine && minOf(nextLine) >= 6);
  const mm = (m: number) => `about minute ${Math.max(1, Math.round(m))}`;
  const tooEarly = askMin !== null && (askMin < ASK_WINDOW.from || qsBeforeAsk < DISCOVERY_TARGET);
  const tooLate = askMin !== null && askMin > ASK_WINDOW.to;
  const cats = [
    { name: "Rapport and opening",
      score: c((thanks ? 4 : 1) + (opener && !ASK_RE.test(opener.text) ? 3 : 0) + (purposeEarly ? 2 : 0) + (firstQMin !== null && firstQMin <= 2.5 ? 1 : 0)),
      note: `You opened with ${q(opener.text)}. ${thanks ? "Opening with appreciation sets the tone." : "Open by thanking them for their time or past support."}${purposeEarly ? "" : " Say the purpose of the visit in one sentence in the first minute."}${firstQMin !== null && firstQMin > 2.5 ? ` Your first real question came at ${mm(firstQMin)}; in 10 minutes, start asking by minute 2.` : ""}` },
    { name: "Discovery questions",
      score: c((Math.min(open, DISCOVERY_TARGET) / DISCOVERY_TARGET) * 9 + (open > DISCOVERY_TARGET ? 1 : 0)),
      note: firstOpen ? `${open} open-ended ${open === 1 ? "question" : "questions"}, starting with ${q(firstOpen.text)}. In a 10-minute meeting, aim for ${DISCOVERY_TARGET} good ones before any ask.` : `No open-ended questions. Try "What first drew you to us?" or "Tell me about…" and aim for ${DISCOVERY_TARGET}.` },
    { name: "Listening and reflecting",
      score: c((reflect >= 1 ? 5 : 0) + (reflect >= 2 ? 1 : 0) + (ratio < 0.5 ? 4 : ratio < 0.65 ? 2 : 0)),
      note: `You spoke ${Math.round(ratio * 100)}% of the words; aim for under 50%. You reflected back what you heard ${reflect === 1 ? "once" : `${reflect} times`}${reflect ? "" : "; one confirmed summary is enough in 10 minutes"}.${longN > 60 ? ` Your longest turn ran ${longN} words, starting ${q(longest.text)}: stop sooner and ask.` : ""}` },
    { name: "Connecting to impact",
      score: c((impact ? 6 : 0) + (impactAfterDiscovery ? 2 : 0) + (impact >= 2 ? 2 : 0)),
      note: impact ? `You tied the conversation to outcomes${impactAfterDiscovery ? ", after learning what they care about" : ". Do it after discovery, so it fits what they told you"}.` : "Connect what they told you to a specific outcome or person, around minutes 5 to 7." },
    { name: "Purpose achieved",
      score: wantsAsk
        ? c(askIdx < 0 ? 0 : (AMOUNT.test(askLine) ? 5 : 2) + (qsBeforeAsk >= DISCOVERY_TARGET ? 2 : qsBeforeAsk >= 1 ? 1 : 0) + (!tooEarly && !tooLate ? 2 : 0) + (p.designation && IMPACT.test(askLine) ? 1 : 0))
        : c((open >= DISCOVERY_TARGET ? 5 : open * 1.5) + (next ? 5 : 0)),
      note: wantsAsk
        ? askIdx < 0
          ? `The meeting was for an ask, and no ask was made. In 10 minutes, ask between minutes ${ASK_WINDOW.from} and 8.`
          : `${AMOUNT.test(askLine) ? `You made a specific ask at ${mm(askMin!)}: ${q(askLine)}` : `Your ask at ${mm(askMin!)}, ${q(askLine)}, needs an amount and a purpose.`}${tooEarly ? (askMin! < ASK_WINDOW.from ? ` It came too early: after ${qsBeforeAsk} discovery ${qsBeforeAsk === 1 ? "question" : "questions"}. Earn it with ${DISCOVERY_TARGET} questions and a confirmed interest first, around minutes ${ASK_WINDOW.from} to 8.` : ` The timing was right, but it came after only ${qsBeforeAsk} discovery ${qsBeforeAsk === 1 ? "question" : "questions"}. Ask ${DISCOVERY_TARGET} first so the amount and purpose fit what they told you.`) : tooLate ? " It came late, leaving little time for their answer and a next step. Aim for minutes 5 to 8." : " Good timing."}`
        : open >= DISCOVERY_TARGET && next ? "You learned what matters to them and secured a next step." : `Learn what matters to them (${DISCOVERY_TARGET} questions) and use minutes 7 to 10 for an invitation or next step.` },
    { name: "Handling objections", score: c(concernIdx < 0 ? (you.some((l) => ACK.test(l.text)) ? 8 : 5) : acknowledged ? 8 : 3), note: concernIdx < 0 ? "No concern came up; a deeper conversation usually surfaces one." : acknowledged ? `When ${p.name.split(" ")[0]} raised ${q(lines[concernIdx].text)}, you acknowledged it first.` : `When ${p.name.split(" ")[0]} said ${q(lines[concernIdx].text)}, acknowledge it before answering ("That's a fair question").` },
    { name: "Clear next step",
      score: next ? c(6 + (nextSpecific ? 2 : 0) + (nextLate ? 2 : 0)) : 2,
      note: nextLine ? `You set up a next step: ${q(nextLine.text)}.${nextSpecific ? "" : " Make it specific: a day or date."}` : "Close in the last minute with one dated next step, said back to them." },
  ];
  const extra = kindCategory(p, lines);
  if (extra) cats.push(extra);
  const team = teamReview(lines);
  if (team) cats.push({ name: "Teamwork", score: team.score, note: team.notes[0] });
  const rude = you.some((l) => isRude(l.text));
  const premature = you.filter((l, i) => isAsk(l.text) && you.slice(0, i).filter((x) => isOpen(x.text)).length < 2).length;
  if (rude) for (const x of cats) x.score = Math.min(x.score, 1);
  if (premature > 1) { const r = cats.find((x) => x.name === "Purpose achieved")!; r.score = Math.max(0, r.score - 2); r.note += ` You asked ${premature} times before learning anything about them.`; }
  // A meeting of a few lines can't show much: the score grows with the conversation, reaching full weight at eight exchanges.
  const weight = Math.min(1, you.length / 8);
  const score = rude ? 3 : Math.round((cats.reduce((n, x) => n + x.score, 0) / (cats.length * 10)) * 100 * weight);
  const strengths = cats.filter((x) => x.score >= 7).map((x) => `${x.name}: ${x.note}`);
  const improve = cats.filter((x) => x.score < 6).map((x) => `${x.name}: ${x.note}`);
  return {
    score,
    summary: rude ? "The donor ended the meeting because of how they were spoken to. In a real meeting this relationship, and likely the donor's future giving, would be lost." : you.length < 8 ? `A short practice: ${you.length} of the eight exchanges a full score needs, so the score is scaled down. Try a full conversation for a fuller picture.` : `${score >= 75 ? "A strong meeting." : score >= 50 ? "A solid start with clear room to grow." : "Keep practising; focus on questions and listening."} Scored by the built-in rubric.`,
    categories: cats,
    strengths: strengths.length ? strengths : ["You showed up and practised, which is how this gets easier."],
    improve: improve.length ? improve.slice(0, 4) : ["Try the same donor on a tougher difficulty."],
    ...(team ? { team } : {}),
    betterLine: wantsAsk ? `"${p.name.split(" ")[0]}, would you consider a gift of $${(p.askAmount || 25000).toLocaleString("en-US")} to ${p.designation || "the priority we discussed"}?" Then stop talking and wait.` : `"What would you most want your support to make possible here?"`,
  };
}
