// Decides whether a news story belongs in the Feed. News search feeds return
// plenty of sports scores, crime and politics, so a story is kept only when its
// headline is plainly about giving, fundraising or the nonprofit sector.

/** Publishers that only cover philanthropy and nonprofits: their stories are kept unless clearly off-topic. */
const SECTOR_PUBLISHERS = /chronicle of philanthropy|philanthropy\.com|nonprofit quarterly|nonprofit times|nonprofit pro|stanford social innovation|ssir|philanthropy news digest|candid|inside philanthropy|case\.org|giving usa|devex/i;

// Words that make a headline about giving.
const GIVING = new RegExp(
  [
    String.raw`\bphilanthrop`,
    String.raw`\bfundrais`,
    String.raw`\bdonat(e|es|ed|ing|ion|ions)\b`,
    String.raw`\bdonors?\b`,
    String.raw`\bendowment`,
    String.raw`\bbequest`,
    String.raw`\bcharit(y|ies|able)\b`,
    String.raw`\bnonprofits?\b|\bnon-profits?\b`,
    String.raw`\bcapital campaign|\bcomprehensive campaign|\bcampaign goal|\bgiving (day|tuesday|season|circle|society)|\bannual fund|\bplanned giving|\bmajor gifts?\b|\blegacy (gift|society)`,
    String.raw`\b(raises?|raised|raising)\s+(nearly |more than |over |about |almost )?[$£€]`,
    String.raw`[$£€][\d.,]+\s*(k|m|b|million|billion|thousand)?\s+(raised|pledged|gift|grant|donation)`,
    String.raw`\bpledges?\s+[$£€]`,
    String.raw`\b(gift|grant)s?\b[^.]{0,60}\b(university|college|school|hospital|museum|foundation|library|center|centre|scholarship|endow)`,
    String.raw`\b(university|college|school|hospital|museum|foundation|library|center|scholarship)\b[^.]{0,60}\b(gift|grant)s?\b`,
    String.raw`\b(record|largest|naming|transformational|estate|planned|lead|matching|million|\$[\d.,]+\s*(m|million|billion)?)\s+(gift|grant|donation)`,
    String.raw`\bgifts? of [$£€\d]`,
    String.raw`\bfoundation (awards?|announces|gives|grants?)`,
    String.raw`\bgrants? (to|for) (local )?(nonprofits?|charities|organizations|schools|teachers)`,
    String.raw`\b(matched|match) (up to )?[$£€]`,
    String.raw`\bscholarship fund|\bstudent aid fund|\bgiving\b.*\b(record|total|year-end)`,
    String.raw`\b(toy|food|coat|clothing) drive\b`,
    String.raw`\bunited way|\bgiving machine`,
  ].join("|"),
  "i",
);

// Headlines that are never Feed material, whatever else they mention.
const OFF_TOPIC = new RegExp(
  [
    // Sports
    String.raw`\b(nba|nfl|mlb|nhl|wnba|pwhl|ncaa tournament|cfp|sec championship|big bash|premier league|la liga|quarterback|touchdowns?|playoffs?|semifinals?|season opener|injured reserve|roster|draft pick|free agent|head coach|coach of the year|player ratings|bracket|box score|stakes win|hat trick)\b`,
    String.raw`\b\d{1,3}-\d{1,3}\s+(win|loss|victory|defeat|rout)|\b(beat|beats|defeat|defeats|tops|edges|rout)s?\b.*\b\d{1,3}-\d{1,3}\b`,
    // Shopping
    String.raw`\bgift (guide|ideas?|cards?|sets?|baskets?)\b|\bgifts? for (him|her|kids|mom|dad|men|women|everyone|fans)|\bbest gifts\b|\bblack friday|\bcyber monday|\bdeals?\b.*\b(off|sale)\b`,
    // Elections and political money
    String.raw`\bcampaign (donations?|contributions?|finance|donors?)\b|\bsuper ?pac\b|\bpolitical (donors?|donations?)\b|\b(gop|republican|democratic|trump|biden|harris) (megadonors?|donors?)\b|\bmegadonors?\b|\bfundraising (haul|quarter)\b.*\b(senate|house|governor|campaign|candidate)|\b(senate|house|gubernatorial|mayoral|presidential) (race|campaign)\b`,
    // Personal crowdfunding for one family, not organized philanthropy
    String.raw`\bgofundme\b|\bfundraiser (launched|set up|started|created|organized) for\b|\braised for (the )?(devastated |grieving |local )?(family|families|victims?|man|woman|boy|girl|teen|chef|officer|employee)\b`,
    // Medical "donors"
    String.raw`\b(blood|organ|plasma|kidney|liver|marrow|egg|sperm|stem cell)s? (drive|donors?|donations?|donated|transplant)\b|\bdonor (heart|kidney|liver|organ)s?\b`,
  ].join("|"),
  "i",
);

export type StoryText = { title: string; summary?: string | null; source?: string | null };

/** True when a story is about fundraising, giving or the nonprofit sector. */
export function isFundraisingStory({ title, summary, source }: StoryText): boolean {
  const t = title ?? "";
  if (!t.trim() || OFF_TOPIC.test(t)) return false;
  if (GIVING.test(t)) return true;
  // Sector publishers write about nonprofits even when the headline doesn't say so.
  if (SECTOR_PUBLISHERS.test(source ?? "")) return true;
  return false;
}
