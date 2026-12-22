// Community groups and the daily discussion prompt. Groups are fixed in code
// (not per organization): every subscriber shares the same community.

export type Group = { slug: string; name: string; blurb: string; keywords: RegExp };

export const GROUPS: Group[] = [
  { slug: "campaigns", name: "Capital and comprehensive campaigns", blurb: "Feasibility, quiet phase, public launch, buildings and finishing strong.", keywords: /\bcapital campaign|comprehensive campaign|campaign goal|feasibility|groundbreaking|quiet phase/i },
  { slug: "higher-ed", name: "Higher education", blurb: "Advancement at colleges and universities.", keywords: /\buniversit|college|campus|alumni|scholarship/i },
  { slug: "health", name: "Hospitals and health", blurb: "Grateful patients, physician partners and health system foundations.", keywords: /\bhospital|health system|medical center|health foundation|grateful patient|cancer center|children's hospital|healthcare philanthropy|clinic\b|hospice/i },
  { slug: "k12", name: "Independent and K-12 schools", blurb: "Parents, heads of school, annual funds and school campaigns.", keywords: /\bindependent school|private school|day school|prep school|preparatory|school district|education foundation|head of school|k-12|charter school/i },
  { slug: "arts", name: "Arts and culture", blurb: "Museums, performing arts, libraries, public media and members.", keywords: /\bmuseum|symphony|orchestra|opera|theat(er|re)|ballet|arts (center|council|organization)|public radio|public media|library foundation|zoo\b|aquarium|botanical/i },
  { slug: "human-services", name: "Human services", blurb: "Food, housing, youth, families and community organizations.", keywords: /\bfood bank|food pantry|shelter|homeless|united way|ymca|ywca|boys & girls|big brothers|habitat for humanity|youth|refugee|affordable housing|social services/i },
  { slug: "faith", name: "Faith-based", blurb: "Congregations, dioceses, ministries and faith-rooted charities.", keywords: /\bchurch|congregation|diocese|parish|ministr|synagogue|mosque|jewish federation|catholic charities|faith-based|salvation army/i },
  { slug: "environment", name: "Environment and conservation", blurb: "Land trusts, conservancies, parks and climate groups.", keywords: /\bconservancy|conservation|land trust|wildlife|national park|state park|climate|environmental|audubon|watershed/i },
  { slug: "large-npo", name: "Large nonprofits", blurb: "Big shops: teams, systems, regions and boards at scale.", keywords: /\bred cross|national nonprofit|foundation announces|\$\d+(\.\d+)? (million|billion)/i },
  { slug: "small-shops", name: "Small shops", blurb: "One- and two-person development offices doing it all.", keywords: /\bsmall nonprofit|local nonprofit|community group|volunteer-run|one-person shop/i },
  { slug: "marketing", name: "Nonprofit marketing", blurb: "Storytelling, email, social, video and the podcast.", keywords: /\bnonprofit marketing|fundraising (email|appeal|video)|social media|storytelling|donor communications|email appeal|year-end appeal|awareness campaign|podcast/i },
  { slug: "planned-giving", name: "Planned giving", blurb: "Bequests, gift annuities, IRA rollovers and legacy societies.", keywords: /\bplanned giving|bequest|estate|legacy|will\b|endowment|charitable remainder|gift annuit|ira rollover|qualified charitable/i },
  { slug: "major-gifts", name: "Major gifts", blurb: "Discovery, cultivation, the ask and stewardship.", keywords: /\bmajor gift|major donor|philanthropist|donates \$|gift of \$|pledge|largest gift|record gift/i },
  { slug: "annual-giving", name: "Annual and digital giving", blurb: "Giving days, monthly donors, online and direct mail.", keywords: /\bgiving tuesday|giving day|annual fund|monthly donor|recurring|online giving|direct mail|year-end|matching gift/i },
  { slug: "boards", name: "Boards and volunteers", blurb: "Getting board members to open doors and make asks.", keywords: /\bboard member|board of directors|trustee|volunteer|governance/i },
  { slug: "grants", name: "Grants and foundations", blurb: "Proposals, funder relationships and reporting.", keywords: /\bgrant|foundation|funder|macarthur|gates foundation|ford foundation|rfp/i },
];

export const GROUP_BY_SLUG = Object.fromEntries(GROUPS.map((g) => [g.slug, g])) as Record<string, Group>;

/** Picks the most fitting group for a headline, or "general". */
export function classify(text: string): string {
  // Order matters: the more specific topics are checked before broad ones.
  const order = ["planned-giving", "campaigns", "health", "k12", "higher-ed", "arts", "faith", "environment", "human-services", "annual-giving", "boards", "marketing", "major-gifts", "grants", "small-shops", "large-npo"];
  for (const slug of order) if (GROUP_BY_SLUG[slug].keywords.test(text)) return slug;
  return "general";
}

export const TOPIC_LABEL: Record<string, string> = { general: "Nonprofit news", policy: "Policy, tax and research", ...Object.fromEntries(GROUPS.map((g) => [g.slug, g.name])) };

/** Tax law, regulation and sector research: shown under "Policy, tax and research". */
export const isPolicy = (t: string) => /\b(tax(es|ation)?|irs|deductions?|congress|senate|legislat\w*|regulat\w*|policy|treasury|giving usa)\b/i.test(t) || /\bCASE\b/.test(t);

type Prompt = { group: string; title: string; body: string };

// One prompt is posted each day, in this order, then the list repeats.
// Groups alternate so each one gets a fresh question every week or two.
export const PROMPTS: Prompt[] = [
  { group: "campaigns", title: "What made your donors believe the campaign goal was reachable?", body: "Was it the lead gift, the case, a feasibility study, or something else? Share what tipped it." },
  { group: "marketing", title: "Which single story has raised the most money for you, and why did it work?", body: "Tell us who it was about, where you told it, and what made people act." },
  { group: "planned-giving", title: "How do you bring up bequests without it feeling morbid?", body: "Share the exact words or the moment in a conversation that works for you." },
  { group: "higher-ed", title: "How are you reaching young alumni who have never given?", body: "What has actually moved the needle: class challenges, affinity groups, texting, something else?" },
  { group: "boards", title: "What finally got a reluctant board member to make an introduction?", body: "Describe what you asked for, how you asked, and what you prepared for them." },
  { group: "large-npo", title: "How do you keep regional teams telling the same campaign story?", body: "Shared case statements, talking points, training, approvals? What works at scale?" },
  { group: "major-gifts", title: "What is your best discovery question for a new prospect?", body: "The one question that tells you the most about what someone cares about." },
  { group: "small-shops", title: "If you only had five hours a week for fundraising, what would you keep?", body: "Small shops: what earns its place on your calendar, and what did you drop?" },
  { group: "annual-giving", title: "What changed your giving day results the most?", body: "Matching gifts, ambassadors, a livestream, timing? Share your before and after." },
  { group: "grants", title: "How do you decide which foundation opportunities to skip?", body: "Your go/no-go test for a grant that looks tempting but may not fit." },
  { group: "campaigns", title: "When did you go public, and would you do it at the same point again?", body: "What percent of the goal was committed at launch, and how did it shape the rest of the campaign?" },
  { group: "marketing", title: "What is working for you in email right now?", body: "Subject lines, plain-text vs designed, frequency, segments. Real numbers welcome." },
  { group: "planned-giving", title: "Has anyone had success with IRA charitable rollover messaging?", body: "Who did you send it to, when in the year, and what response did you see?" },
  { group: "higher-ed", title: "How do you involve faculty in major gift conversations?", body: "Prep, visits, follow-up: what makes a faculty member a great partner on an ask?" },
  { group: "boards", title: "What do you put in front of the board at every meeting?", body: "Dashboards, a donor story, one ask each? Share your standing agenda item." },
  { group: "major-gifts", title: "How long do you wait after a 'not right now' before asking again?", body: "And what do you do in the meantime to keep the relationship warm?" },
  { group: "large-npo", title: "What system or report do you wish every fundraiser in your organization used?", body: "The one tool or habit that would make the biggest difference if it were universal." },
  { group: "annual-giving", title: "How do you turn one-time donors into monthly donors?", body: "The ask, the timing, the page, the welcome series. What converts?" },
  { group: "small-shops", title: "What free or cheap tool saves you the most time?", body: "Share the tool and the exact job it does for you." },
  { group: "grants", title: "What do you include in a report that makes funders renew?", body: "Beyond the numbers: what do program officers tell you they value?" },
  { group: "marketing", title: "Has a podcast or video series ever led directly to a gift?", body: "Tell the story. What did the donor say about the episode or video?" },
  { group: "campaigns", title: "How do you keep momentum in the middle years of a campaign?", body: "When the lead gifts are in and the finish line is far away, what keeps people moving?" },
  { group: "planned-giving", title: "What does your legacy society actually do for its members?", body: "Events, recognition, communications. What do members tell you they appreciate?" },
  { group: "higher-ed", title: "What is your best reunion-giving idea?", body: "Class goals, challenges, recognition, timing. What raised participation?" },
  { group: "major-gifts", title: "What is the best thank-you you have ever seen a donor receive?", body: "And did it lead to another gift?" },
  { group: "boards", title: "Do you ask board members for a give-or-get, and how is it working?", body: "Share the policy, how you track it and what you would change." },
  { group: "annual-giving", title: "Is direct mail still earning its keep for you?", body: "Share response rates, average gifts or why you stopped." },
  { group: "large-npo", title: "How do you split credit when two teams worked on the same gift?", body: "Soft credit rules, shared goals, or a simple handshake?" },
  { group: "small-shops", title: "How do you get your executive director to make more asks?", body: "Scripts, calendars, ride-alongs, or a frank conversation?" },
  { group: "grants", title: "Have you turned a foundation grant into a major gift from a trustee?", body: "How did the relationship move from the program officer to the people on the board?" },
  { group: "campaigns", title: "What belongs in a campaign case for support, and what should be cut?", body: "Share the section donors actually read, and the one nobody misses." },
  { group: "marketing", title: "How do you report campaign progress publicly without sounding like you're begging?", body: "Thermometers, impact updates, donor spotlights: what tone works for you?" },
  { group: "planned-giving", title: "How do you find planned giving prospects in your database?", body: "Loyalty, age, giving patterns, a survey? Share the criteria you trust." },
  { group: "higher-ed", title: "How do you approach parents of current students?", body: "Parent funds, councils, family weekends: what is working?" },
  { group: "major-gifts", title: "Share a time a donor said no, and what you learned.", body: "The best lessons usually come from the asks that didn't land." },
  { group: "annual-giving", title: "What is your year-end plan in three lines?", body: "Keep it short: audience, message, channels." },
  { group: "boards", title: "How do you onboard a new board member into fundraising?", body: "First 90 days: what do you give them and what do you ask of them?" },
  { group: "large-npo", title: "What have you automated in stewardship that donors still find personal?", body: "Receipts, impact updates, anniversaries, video thank-yous?" },
  { group: "small-shops", title: "What is the one event you would never give up, and why?", body: "Or the one you were glad to retire." },
  { group: "grants", title: "How do you budget time for grant writing versus donor work?", body: "Share your split and how you decided it." },
];

const DAY = 86_400_000;

/** "YYYY-MM-DD" in UTC. */
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Days a new discussion question goes up (UTC weekday: 1 Monday, 2 Tuesday, 4 Thursday). Never on weekends. */
export const QUESTION_DAYS = [1, 2, 4];
export const isQuestionDay = (d: Date) => QUESTION_DAYS.includes(d.getUTCDay());

/** The prompt for a question day: the same day always gets the same prompt, and the list runs in order with none skipped. */
export function promptFor(d: Date): Prompt {
  const days = Math.floor(d.getTime() / DAY);
  const week = Math.floor((days + 4) / 7); // weeks starting Sunday (1 Jan 1970 was a Thursday)
  const slot = Math.max(0, QUESTION_DAYS.filter((w) => w < d.getUTCDay()).length + (isQuestionDay(d) ? 0 : -1));
  const n = week * QUESTION_DAYS.length + slot;
  return PROMPTS[((n % PROMPTS.length) + PROMPTS.length) % PROMPTS.length];
}

/** The day key of the question that is current on `now`: the latest question day up to today. */
export function currentQuestionDay(now: Date): string {
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getTime() - i * DAY);
    if (isQuestionDay(d)) return dayKey(d);
  }
  return dayKey(now);
}

/** Whether the home page should show the discussion question today (weekdays only). */
export const questionShownOn = (now: Date) => now.getUTCDay() >= 1 && now.getUTCDay() <= 5;
