// Posts and quick tips written by The Comprehensive Campaign. One is placed
// after every six outside stories in Sector news.

export type DeskItem = { slug: string; kind: "Tip" | "Article"; title: string; body: string };

export const DESK: DeskItem[] = [
  { slug: "rule-of-thirds", kind: "Tip", title: "Check your gift chart against the rule of thirds", body: "In most campaigns the top 10 gifts bring in about a third of the goal, the next 100 another third, and everyone else the rest. Open your Overview: if the top rows of the gift range chart are empty, your next month belongs to lead-gift prospects, not events." },
  { slug: "ask-in-the-episode", kind: "Tip", title: "End every podcast episode with one clear ask", body: "Listeners who hear a specific, small ask at the end of an episode act on it far more than listeners told to \"visit our website.\" Name the priority, the amount and the link, then stop talking." },
  { slug: "seventy-two-hours", kind: "Tip", title: "Thank within 72 hours", body: "The speed of a thank-you predicts the second gift better than its polish. A short phone call from a board member within three days beats a beautiful letter three weeks later." },
  { slug: "quiet-phase", kind: "Article", title: "How much should be raised before you go public?", body: "Most campaigns announce once 50 to 70 percent of the goal is committed. Going public earlier makes the remaining gap look large and invites smaller gifts than donors could make.\n\nUse the quiet phase to secure the lead gift, which is often 10 to 20 percent of the goal, and to test the case with your top prospects. Their questions tell you what the public case needs to answer.\n\nWhen you do launch, launch with momentum: a public event or livestream, the total so far, and a clear way for everyone to take part." },
  { slug: "board-door-openers", kind: "Tip", title: "Ask board members for doors, not dollars, first", body: "Many board members freeze at the word \"ask.\" Start with something they can say yes to: three names, one introduction, one thank-you call. Track it on the Pipeline so they see their own progress." },
  { slug: "stale-prospects", kind: "Tip", title: "Any prospect untouched for 90 days is slipping", body: "Your Pipeline flags relationships with no contact in 90 days. Pick two each Monday and make a no-ask touch: an article, a photo, a short note. Relationships rarely end; they fade." },
  { slug: "case-in-one-sentence", kind: "Article", title: "Write your case for support in one sentence first", body: "Before the brochure, write the sentence a board member could say at dinner: \"We are raising $5 million so that every Riverside student can get tutoring close to home.\"\n\nIf you can't get it to one sentence, the priorities aren't settled yet. Every page of the full case should support that sentence.\n\nTest it on five donors. If they repeat it back in their own words, you're ready." },
  { slug: "monthly-donors", kind: "Tip", title: "Offer monthly giving on the thank-you page", body: "A donor who just gave is the warmest prospect you have. Add one line to your thank-you page or email: \"Want to make this a monthly gift?\" Monthly donors typically give more per year and stay longer." },
  { slug: "planned-giving-language", kind: "Tip", title: "Say \"in your will\" instead of \"planned gift\"", body: "Donors understand \"remember us in your will\" or \"name us as a beneficiary\"; \"planned giving\" sounds like jargon. Use plain words in every letter, page and conversation." },
  { slug: "livestream-goal", kind: "Tip", title: "Give every livestream its own goal", body: "A live event with a visible giving bar raises more than one without. On the Live page, set a goal small enough to hit during the stream, and update the raised amount while you're on air." },
  { slug: "young-alumni", kind: "Article", title: "Young alumni don't want to be asked for $25 forever", body: "Many programs ask recent graduates for token amounts year after year, then wonder why they lapse. Instead, invite them into something: a class challenge, a mentoring program, a cause they choose.\n\nParticipation matters more than amount early on. Celebrate the number of donors in a class, not the dollars.\n\nAfter three consecutive years, treat them like the loyal donors they are: a personal note, an upgrade ask, a seat at an event." },
  { slug: "feasibility", kind: "Tip", title: "A feasibility study is also a cultivation visit", body: "When consultants or staff interview top prospects about a proposed campaign, those donors are being asked for their opinion before their money. Follow up on every interview with what you heard and what changed." },
  { slug: "stories-over-stats", kind: "Tip", title: "Lead with one person, then the number", body: "\"Maya studied full time for the first time\" moves people; \"we awarded 140 scholarships\" proves scale. Use both, in that order, in news posts, episodes and asks." },
  { slug: "grant-to-gift", kind: "Article", title: "Turn foundation grants into relationships", body: "A grant is often the start of a relationship with a family, not just a program officer. Invite trustees to see the work they funded, and send a short update between reports.\n\nAsk the program officer what the board cares about this year; it often changes faster than published guidelines.\n\nAnd log foundation contacts on your Pipeline like any other prospect, so the relationship survives staff turnover." },
  { slug: "giving-day-ambassadors", kind: "Tip", title: "Recruit giving day ambassadors two weeks out", body: "Ambassadors who each ask ten friends usually beat any single email blast. Give them a link, a sample message and a goal, and thank them publicly in the Feed when the day is done." },
  { slug: "endowment-language", kind: "Tip", title: "Explain endowment as \"forever\"", body: "Many donors don't know that endowed gifts are invested and only a small share is spent each year. \"Your gift will fund a scholarship every year, forever\" says it plainly." },
  { slug: "stewardship-calendar", kind: "Article", title: "A simple stewardship calendar for top donors", body: "For your top 25 donors, plan at least seven meaningful touches a year that are not asks: a thank-you call, an impact update, an invitation to see the work, a holiday note, a report, a birthday or gift anniversary note, and a personal visit.\n\nPut them on your calendar now, not when you remember.\n\nTraining tip: create a short course in Training so every staff member and board member knows who does what." },
  { slug: "email-plain-text", kind: "Tip", title: "Try a plain-text appeal from a real person", body: "Short emails that look like they came from a person, signed by your executive director, often outperform designed newsletters for direct asks. Test it on your next appeal." },
  { slug: "data-hygiene", kind: "Tip", title: "Fifteen minutes of data cleanup each Friday", body: "Update stages, log last contacts and close dead prospects. A pipeline you trust is one you'll actually use when you plan asks." },
  { slug: "volunteer-thank", kind: "Tip", title: "Volunteers give more when you ask them", body: "People who give their time are often among your most likely donors, yet many organizations never ask them. Invite volunteers to the campaign with a personal note that thanks them first." },
];

/**
 * Interleaves outside stories with Desk items: after every `every` stories,
 * one Desk item. The starting item rotates by day so the mix changes daily.
 */
export function mixWithDesk<T>(stories: T[], day: number, every = 6): ({ kind: "story"; story: T } | { kind: "desk"; item: DeskItem })[] {
  const out: ({ kind: "story"; story: T } | { kind: "desk"; item: DeskItem })[] = [];
  let k = 0;
  stories.forEach((story, i) => {
    out.push({ kind: "story", story });
    if ((i + 1) % every === 0) {
      out.push({ kind: "desk", item: DESK[(((day * 3 + k) % DESK.length) + DESK.length) % DESK.length] });
      k++;
    }
  });
  return out;
}

export const DESK_BY_SLUG = Object.fromEntries(DESK.map((d) => [d.slug, d])) as Record<string, DeskItem>;
