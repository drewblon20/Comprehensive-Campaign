// Random practice donors. Every detail is picked to fit the others: a planned-gift
// conversation gets an older, loyal donor; a lapsed donor has a giving record that stopped;
// the ask fits the donor's capacity. The professional can lock any choice (gender, age,
// personality, stage, difficulty) and leave the rest to chance.
import { PERSONALITIES, PURPOSES, type Persona, type Personality, type Purpose } from "./simulator";

export type Gender = "woman" | "man";
export type AgeBand = "young" | "middle" | "older";
export const AGE_BANDS: [AgeBand, string, number, number][] = [
  ["young", "Under 45", 29, 44],
  ["middle", "45 to 64", 45, 64],
  ["older", "65 and over", 65, 86],
];
export type Locks = { gender?: Gender; age?: AgeBand; personality?: Personality; purpose?: Purpose; difficulty?: Persona["difficulty"] };

type Rand = () => number;
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
const between = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const round = (n: number, to: number) => Math.max(to, Math.round(n / to) * to);
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const FIRST: Record<Gender, string[]> = {
  woman: ["Dana", "Eleanor", "Teresa", "Grace", "Priya", "Monique", "Hannah", "Linda", "Mei", "Rosa", "Claire", "Aisha", "Margaret", "Sofia", "Joanne", "Keiko", "Brenda", "Natalie", "Fatima", "Carol"],
  man: ["Marcus", "Raj", "Thomas", "David", "Luis", "Andre", "Michael", "Samuel", "Kenji", "Robert", "Omar", "James", "Daniel", "Victor", "Gregory", "Hector", "Paul", "Darnell", "Wei", "Charles"],
};
const LAST = ["Whitfield", "Okafor", "Price", "Mehta", "Alvarez", "Bennett", "Nguyen", "Coleman", "Hoffman", "Castillo", "Sullivan", "Park", "Brooks", "Rahman", "Fischer", "Delgado", "Washington", "Kowalski", "Tanaka", "Russo", "Ellison", "Haddad", "Morrison", "Ortiz"];
const CITIES = ["Dallas, TX", "Oklahoma City, OK", "Kansas City, MO", "Denver, CO", "Phoenix, AZ", "Houston, TX", "Tulsa, OK", "Wichita, KS", "Salt Lake City, UT", "Austin, TX", "Omaha, NE", "Chicago, IL", "Atlanta, GA", "Nashville, TN", "Charlotte, NC", "Minneapolis, MN", "Seattle, WA", "Boston, MA"];
const WORK: Record<AgeBand, string[]> = {
  young: ["Software engineer at a fintech startup", "Founder of a digital marketing agency", "Orthopedic surgery resident", "Associate at a corporate law firm", "Product manager at a large tech company", "Owner of two franchise restaurants", "Energy trader", "Real estate developer, second generation in the family business"],
  middle: ["Partner at a regional accounting firm", "Physician in private practice", "Chief financial officer of a manufacturing company", "Owner of a commercial construction company", "Senior vice president at a national bank", "Oil and gas executive", "Founder of a logistics company that was recently acquired", "Superintendent of a large school district", "Attorney and managing partner"],
  older: ["Retired schoolteacher", "Retired family physician", "Retired farmer and rancher who still owns the land", "Retired engineer from an aerospace company", "Retired small-business owner (sold a chain of hardware stores)", "Retired nurse", "Retired judge", "Retired oil company executive", "Widow of a longtime faculty member; retired librarian"],
};
const MAJORS = ["business", "engineering", "nursing", "agriculture", "education", "journalism", "architecture", "biology", "accounting", "music"];
const INTERESTS = ["first-generation students", "scholarships for rural students", "veterinary medicine", "athletics and the student-athlete experience", "student mental health", "the honors college", "entrepreneurship and startups", "agricultural research", "nursing education", "the arts and the performing arts center", "cancer research", "financial literacy", "study abroad", "students who work while in school", "the band program", "veterans on campus", "water and environmental research", "faculty research in engineering"];
const DESIGNATIONS: Record<string, string> = {
  "first-generation students": "An endowed scholarship for first-generation students",
  "scholarships for rural students": "Scholarships for students from rural counties",
  "veterinary medicine": "Equipment for the veterinary teaching hospital",
  "athletics and the student-athlete experience": "The student-athlete academic center",
  "student mental health": "Expanding student counseling services",
  "the honors college": "Honors college research grants",
  "entrepreneurship and startups": "A student startup fund",
  "agricultural research": "An endowed professorship in agricultural research",
  "nursing education": "The nursing simulation lab",
  "the arts and the performing arts center": "The performing arts center renovation",
  "cancer research": "A cancer research fund",
  "financial literacy": "A financial literacy program for students",
  "study abroad": "Study abroad scholarships",
  "students who work while in school": "Emergency grants for working students",
  "the band program": "The marching band travel fund",
  "veterans on campus": "The veterans student center",
  "water and environmental research": "The water research institute",
  "faculty research in engineering": "Engineering faculty research fund",
};
const OBJECTIONS: Record<Personality, string[]> = {
  warm: ["Wants to be sure the gift will actually reach students", "Gives to many causes and doesn't want to play favorites"],
  analytical: ["Wants outcome data and a clear budget before committing", "Asks what happens when the money runs out"],
  skeptical: ["Thinks the university is wealthy and wasteful", "Was put off by a past fundraising phone call"],
  busy: ["Has little time and dislikes long meetings", "Wants the point quickly"],
  reserved: ["Uncomfortable talking about money", "Prefers to think things over privately"],
  sentimental: ["Wants the gift to honor a family member", "Cares more about the story than the numbers"],
  legacy: ["Needs to provide for children and grandchildren first", "Wants to talk it over with the family"],
  negotiator: ["Wants naming rights or recognition in return", "Will try to set conditions on how the gift is used"],
  cautious: ["Worried about the economy and outliving savings", "Prefers smaller commitments spread over time"],
};

/** Capacity in dollars over five years, by age band, before the stage adjusts it. */
const CAPACITY: Record<AgeBand, [number, number]> = { young: [25_000, 1_500_000], middle: [50_000, 3_000_000], older: [25_000, 2_000_000] };

export function randomPersona(locks: Locks = {}, r: Rand = Math.random): Persona {
  const purpose: Purpose = locks.purpose ?? pick(r, PURPOSES.map((p) => p[0]));
  // Planned-gift conversations are usually with older donors; reengagement and discovery skew younger.
  const age: AgeBand = locks.age ?? (purpose === "planned" ? (r() < 0.8 ? "older" : "middle") : pick(r, ["young", "middle", "middle", "older"] as AgeBand[]));
  const gender: Gender = locks.gender ?? (r() < 0.5 ? "woman" : "man");
  const personality: Personality = locks.personality ?? pick(r, PERSONALITIES.map((p) => p[0]));
  const difficulty = locks.difficulty ?? pick(r, ["easy", "realistic", "realistic", "tough"] as const);
  const [, , lo, hi] = AGE_BANDS.find((b) => b[0] === age)!;
  const years = between(r, lo, hi);
  const name = `${pick(r, FIRST[gender])} ${pick(r, LAST)}`;
  const thisYear = new Date().getFullYear();
  const classOf = thisYear - (years - 22);
  const interests = [pick(r, INTERESTS), pick(r, INTERESTS)].filter((x, i, a) => a.indexOf(x) === i);
  const cause = interests[0];

  const connection = pick(r, [
    `Class of ${classOf}, ${pick(r, MAJORS)}`,
    `Class of ${classOf}, ${pick(r, MAJORS)}; was in the honors college`,
    age === "young" ? `Class of ${classOf}, ${pick(r, MAJORS)}; former student-athlete` : `Parent of a recent graduate`,
    age === "older" ? `Season ticket holder for 30 years; not an alumnus` : `Class of ${classOf}, ${pick(r, MAJORS)}; serves on a college advisory board`,
  ]);

  const [cLo, cHi] = CAPACITY[age];
  const capacityTop = round(cLo + r() ** 2 * (cHi - cLo), 5_000);
  const annual = round(Math.max(100, capacityTop / between(r, 150, 600)), 50);
  const giftYears = between(r, 3, age === "young" ? 10 : 30);

  let givingHistory: string, largestGift: number, askAmount = 0, interactions: string;
  switch (purpose) {
    case "discovery":
      largestGift = r() < 0.5 ? 0 : round(annual / 2, 25);
      givingHistory = largestGift ? `Small, occasional gifts; largest ${usd(largestGift)}` : "No gifts on record";
      interactions = pick(r, ["Flagged by a wealth screening; never visited", "Accepted a coffee after a faculty member reached out", "Attended one regional event last year and filled out an interest card"]);
      break;
    case "cultivation":
      largestGift = round(annual * 1.5, 50);
      givingHistory = `${usd(annual)} a year for ${giftYears} years`;
      interactions = "Had a good discovery visit three months ago and toured campus since";
      break;
    case "ask":
      largestGift = round(annual * 2, 50);
      givingHistory = `${usd(annual)} a year for ${giftYears} consecutive years`;
      askAmount = round(capacityTop * (0.4 + r() * 0.4), 5_000);
      interactions = "Three visits this year, including a meeting with the dean; has hinted at wanting to do something bigger";
      break;
    case "stewardship": {
      const gift = round(capacityTop * 0.4, 5_000);
      largestGift = gift;
      givingHistory = `Made a ${usd(gift)} gift eight months ago; gave ${usd(annual)} a year before that`;
      interactions = "Received a thank-you letter from the president; no report on the gift's impact yet";
      break;
    }
    case "upgrade":
      largestGift = round(capacityTop * 0.15, 1_000);
      givingHistory = `Gives ${usd(largestGift)} a year and has for ${Math.min(giftYears, 6)} years`;
      askAmount = round(largestGift * (2 + r() * 2), 1_000);
      interactions = "Comes to the annual donor dinner; has a good relationship with the director of development";
      break;
    case "planned":
      largestGift = round(annual * 2, 50);
      givingHistory = `${usd(annual)} a year for ${Math.max(giftYears, 15)} years`;
      interactions = "Mentioned at a recent event that they 'want to remember the university someday'";
      break;
    default: // reengage
      largestGift = round(annual * 1.5, 50);
      givingHistory = `${usd(annual)} a year from ${thisYear - giftYears - 4} to ${thisYear - 4}, nothing since`;
      interactions = pick(r, ["Had a bad experience with a billing or housing issue for a family member", "Their favorite professor retired and no one reached out after", "Stopped giving after a coaching change they disagreed with"]);
  }

  const family = age === "young"
    ? pick(r, ["Married, two young children", "Single", "Engaged; planning a wedding"])
    : age === "middle"
      ? pick(r, ["Married, two children in college", "Divorced, one teenage child", "Married, no children"])
      : pick(r, ["Widowed; three adult children and six grandchildren", "Married 50 years; two adult children", "Never married; close to nieces and nephews"]);

  return {
    name,
    gender,
    age: years,
    location: pick(r, CITIES),
    occupation: pick(r, WORK[age]),
    connection,
    givingHistory,
    largestGift,
    capacity: `About ${usd(capacityTop)} over five years`,
    interactions,
    interests: interests.join(", "),
    family,
    objections: pick(r, OBJECTIONS[personality]),
    purpose,
    askAmount,
    designation: purpose === "planned" ? `A planned gift (bequest or beneficiary designation) for ${cause}` : askAmount ? DESIGNATIONS[cause] ?? `Support for ${cause}` : "",
    personality,
    difficulty,
  };
}
