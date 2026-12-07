// Donor evaluation: how strong a fit each donor is for four kinds of giving, why,
// what to ask for, and the one next step. Pure functions over CRM fields, so the
// same answer shows on the donor page, the portfolio list and the quick evaluator.
import { niceAmount, scoreProspect, type Scorable } from "./crm";

export type TrackKey = "major" | "planned" | "future" | "annual";
export type Band = "Strong" | "Possible" | "Not yet";

export type Track = {
  key: TrackKey;
  label: string;
  question: string;
  score: number;
  band: Band;
  why: string[];
  /** Suggested ask range in dollars, or null where a dollar figure would mislead (planned gifts). */
  ask: { low: number; high: number } | null;
  vehicle: string;
  next: string;
  who: string;
};

export type Evaluation = {
  tracks: Track[];
  primary: Track;
  flags: string[];
  capacity: number;
  capacitySource: "screening" | "giving";
  affinity: number;
};

export type Evaluable = Scorable & {
  stage?:
    | "IDENTIFIED"
    | "CULTIVATING"
    | "ASK_READY"
    | "ASKED"
    | "CLOSED"
    | string;
  researched?: boolean;
};

export const TRACKS: { key: TrackKey; label: string; question: string }[] = [
  {
    key: "major",
    label: "Major gift now",
    question: "Ready for a major gift in the next 12 months?",
  },
  {
    key: "planned",
    label: "Planned giving",
    question:
      "A good candidate for a bequest, gift annuity or beneficiary gift?",
  },
  {
    key: "future",
    label: "Future major gift",
    question: "Could they become a major donor in two to five years?",
  },
  {
    key: "annual",
    label: "Annual giving",
    question: "Will they give again this year, and can they give more?",
  },
];

/** The smallest gift counted as a major gift. Most shops use $25,000; some use $10,000 or $50,000. */
export const MAJOR_GIFT_MIN = 25_000;

const YEAR = 365.25 * 86_400_000;
const band = (s: number): Band =>
  s >= 70 ? "Strong" : s >= 40 ? "Possible" : "Not yet";
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

export function evaluate(p: Evaluable, now = Date.now()): Evaluation {
  const base = scoreProspect(p, now);
  const since = p.lastGiftDate ? (now - p.lastGiftDate.getTime()) / YEAR : null;
  const recentContact =
    !!p.lastContact && now - p.lastContact.getTime() < YEAR / 2;
  const cap = base.capacity;
  const age = p.age ?? null;
  const avgYear =
    p.giftYears > 0 ? p.lifetimeGiving / p.giftYears : p.lifetimeGiving;
  const lapsed = since !== null && since > 2 && p.lifetimeGiving > 0;

  // ---------- Major gift now ----------
  const major = (() => {
    const why: string[] = [];
    let s = 0;
    const capPts =
      cap >= 1_000_000
        ? 35
        : cap >= 250_000
          ? 30
          : cap >= 100_000
            ? 25
            : cap >= MAJOR_GIFT_MIN
              ? 15
              : 0;
    s += capPts;
    why.push(
      capPts
        ? `Capacity about ${usd(cap)}${base.capacitySource === "giving" ? " (estimated from giving)" : ""}`
        : `Capacity under ${usd(MAJOR_GIFT_MIN)}`,
    );
    const aff = Math.round(base.affinity * 0.45);
    s += aff;
    if (base.affinity >= 55)
      why.push(`Close to you: affinity ${base.affinity} of 100`);
    else why.push(`Not yet close: affinity ${base.affinity} of 100`);
    const st =
      p.stage === "ASK_READY"
        ? 15
        : p.stage === "CULTIVATING"
          ? 10
          : p.stage === "ASKED"
            ? 5
            : 0;
    s += st;
    if (st >= 10)
      why.push(
        p.stage === "ASK_READY"
          ? "Already marked ready for the ask"
          : "In active cultivation",
      );
    if (recentContact) {
      s += 5;
      why.push("Talked with staff in the last six months");
    }
    if (p.researched) s += 5;
    if (cap < MAJOR_GIFT_MIN) s = Math.min(s, 35);
    const score = clamp(s);
    const ask =
      cap >= MAJOR_GIFT_MIN
        ? {
            low: niceAmount(base.suggestedAsk * 0.75),
            high: niceAmount(base.suggestedAsk * 1.25),
          }
        : null;
    const next =
      score >= 70
        ? `Prepare a proposal near ${usd(base.suggestedAsk)} and ask for a meeting to present it.`
        : cap >= MAJOR_GIFT_MIN && base.affinity < 55
          ? "Capacity is there but the relationship is not. Book a discovery visit and learn what they care about."
          : cap >= MAJOR_GIFT_MIN
            ? "Qualify: confirm interest and timing in a visit, then move them to cultivation."
            : "Not a major gift prospect today. Keep them in annual giving.";
    return {
      key: "major" as const,
      label: TRACKS[0].label,
      question: TRACKS[0].question,
      score,
      band: band(score),
      why: why.slice(0, 3),
      ask,
      vehicle:
        cap >= 100_000
          ? "Outright or multi-year pledge"
          : "Leadership or multi-year gift",
      next,
      who: base.asker,
    };
  })();

  // ---------- Planned giving ----------
  const planned = (() => {
    const why: string[] = [];
    let s = 0;
    if (age === null) {
      s += 5;
      why.push("Age unknown: worth finding out");
    } else if (age >= 75) {
      s += 30;
      why.push(`Age ${age}`);
    } else if (age >= 65) {
      s += 25;
      why.push(`Age ${age}`);
    } else if (age >= 55) {
      s += 12;
      why.push(`Age ${age}: early for a planned gift, not too early to ask`);
    }
    const loyal =
      p.giftYears >= 15
        ? 30
        : p.giftYears >= 10
          ? 24
          : p.giftYears >= 5
            ? 12
            : 0;
    s += loyal;
    if (loyal)
      why.push(
        `${p.giftYears} years of giving: loyalty is the strongest planned-giving sign`,
      );
    if (p.giftYears >= 5 && p.largestGift < 10_000) {
      s += 10;
      why.push("Steady, modest gifts: often a bigger gift by estate");
    }
    if (p.boardOrCommittee || p.volunteer) {
      s += 10;
      why.push(
        p.boardOrCommittee ? "Serves on a board or committee" : "Volunteers",
      );
    }
    if (p.alumni) s += 5;
    if (since !== null && since <= 2) s += 10;
    const score = clamp(s);
    const vehicle =
      age !== null && age >= 65 && cap >= 50_000
        ? "Charitable gift annuity or a bequest"
        : age !== null && age >= 70
          ? "Bequest or IRA charitable rollover"
          : "Bequest or beneficiary designation";
    const next =
      score >= 70
        ? `Open a legacy conversation: ask whether they have thought about including you in their plans (${vehicle.toLowerCase()}).`
        : score >= 40
          ? "Mention legacy giving in your next visit and send the planned-giving guide."
          : "Not a planned-giving priority yet.";
    return {
      key: "planned" as const,
      label: TRACKS[1].label,
      question: TRACKS[1].question,
      score,
      band: band(score),
      why: why.slice(0, 3),
      ask: null,
      vehicle,
      next,
      who: "Gift planning officer, with the donor's relationship manager",
    };
  })();

  // ---------- Future major gift ----------
  const future = (() => {
    const why: string[] = [];
    let s = 0;
    const gap =
      p.largestGift > 0 ? cap / p.largestGift : cap >= MAJOR_GIFT_MIN ? 50 : 0;
    if (cap >= MAJOR_GIFT_MIN && gap >= 20) {
      s += 30;
      why.push(
        `Gives far below capacity (largest gift ${usd(p.largestGift)} vs about ${usd(cap)})`,
      );
    } else if (cap >= MAJOR_GIFT_MIN && gap >= 8) {
      s += 20;
      why.push("Room to grow between their gifts and their capacity");
    }
    if (cap >= 100_000) s += 15;
    if (age !== null && age < 60) {
      s += 10;
      why.push(`Age ${age}: time to build the relationship`);
    }
    if (p.eventsAttended >= 2) {
      s += 10;
      why.push(`Shows up: ${p.eventsAttended} events`);
    }
    if (since !== null && since <= 1) {
      s += 10;
      why.push("Gave in the last year");
    }
    if (p.alumni) s += 5;
    if (recentContact) s += 5;
    if (cap < MAJOR_GIFT_MIN) s = Math.min(s, 30);
    if (major.score >= 70) s = Math.min(s, 60); // already ready now
    const score = clamp(s);
    const next =
      score >= 70
        ? "Assign to a gift officer and plan two engagements this year: a tour, a briefing or a meeting with someone they admire."
        : score >= 40
          ? "Invite them to an event and ask one discovery question about what matters to them."
          : "Watch: no strong signal yet.";
    return {
      key: "future" as const,
      label: TRACKS[2].label,
      question: TRACKS[2].question,
      score,
      band: band(score),
      why: why.slice(0, 3),
      ask: null,
      vehicle: "Cultivation now, a major gift later",
      next,
      who: "Major gift officer or a discovery officer",
    };
  })();

  // ---------- Annual giving ----------
  const annual = (() => {
    const why: string[] = [];
    let s = 0;
    if (since === null) why.push("No gifts on record yet");
    else if (since <= 1) {
      s += 45;
      why.push("Gave in the last year");
    } else if (since <= 2) {
      s += 25;
      why.push("Gave last year, not yet this year");
    } else if (since <= 3) {
      s += 10;
      why.push(`Lapsed: last gift ${Math.floor(since)} years ago`);
    } else why.push(`Lapsed: last gift ${Math.floor(since)} years ago`);
    const cons = Math.min(p.giftYears, 8) * 4;
    s += cons;
    if (p.giftYears >= 3) why.push(`${p.giftYears} years of giving`);
    s += Math.min(p.eventsAttended, 3) * 3 + (p.volunteer ? 6 : 0);
    if (p.alumni) s += 5;
    if (recentContact) s += 5;
    const score = clamp(s);
    // Annual giving stays below the major-gift line; the year's annual gift, not lifetime totals.
    const typical = Math.min(Math.max(avgYear, 50), MAJOR_GIFT_MIN / 2);
    const majorDonor = major.band === "Strong" || p.largestGift >= MAJOR_GIFT_MIN;
    const leadership = typical * 1.5 >= 1_000;
    const ask =
      p.lifetimeGiving > 0
        ? { low: niceAmount(typical * 1.1), high: niceAmount(Math.min(Math.max(typical * 1.5, Math.min(p.largestGift, MAJOR_GIFT_MIN / 2)), MAJOR_GIFT_MIN - 1)) }
        : { low: 50, high: 100 };
    const next = lapsed
      ? "Win them back: a personal note with one story of what their past gifts did, then a renewal ask."
      : majorDonor
        ? "Keep their annual gift going alongside the major-gift conversation. Don't ask for both in the same meeting."
        : score >= 70
          ? `Thank them personally and ask for an upgrade to about ${usd(ask.high)}${leadership ? " (a leadership annual gift)" : ""}.`
          : score >= 40
            ? "Renew: include them in the next appeal with a personal line, and thank within 48 hours."
            : "Keep in the general appeal.";
    return {
      key: "annual" as const,
      label: TRACKS[3].label,
      question: TRACKS[3].question,
      score,
      band: band(score),
      why: why.slice(0, 3),
      ask,
      vehicle: majorDonor ? "Annual gift, renewed each year" : leadership ? "Leadership annual gift" : "Annual fund gift",
      next,
      who: majorDonor ? "Their major gift officer" : leadership ? "Leadership annual giving officer" : "Annual giving team or a peer volunteer",
    };
  })();

  const tracks = [major, planned, future, annual];
  const order: TrackKey[] = ["major", "planned", "future", "annual"];
  // The biggest opportunity that is Strong leads; otherwise the highest score.
  const primary =
    order.map((k) => tracks.find((t) => t.key === k)!).find((t) => t.band === "Strong") ??
    [...tracks].sort((a, b) => b.score - a.score || order.indexOf(a.key) - order.indexOf(b.key))[0];
  const flags = [...base.flags];
  if (major.score >= 70 && planned.score >= 70)
    flags.push("Blended gift: outright now plus a planned gift");
  return {
    tracks,
    primary,
    flags,
    capacity: cap,
    capacitySource: base.capacitySource,
    affinity: base.affinity,
  };
}

/** Prisma rows use Decimal; this turns a prospect row into the plain numbers evaluate() needs. */
export function toEvaluable(p: {
  age: number | null;
  capacity: unknown;
  lifetimeGiving: unknown;
  largestGift: unknown;
  lastGiftDate: Date | null;
  firstGiftYear: number | null;
  giftYears: number;
  eventsAttended: number;
  alumni: boolean;
  volunteer: boolean;
  boardOrCommittee: boolean;
  lastContact: Date | null;
  stage: string;
  research?: unknown;
}): Evaluable {
  return {
    age: p.age,
    capacity: p.capacity == null ? null : Number(p.capacity),
    lifetimeGiving: Number(p.lifetimeGiving),
    largestGift: Number(p.largestGift),
    lastGiftDate: p.lastGiftDate,
    firstGiftYear: p.firstGiftYear,
    giftYears: p.giftYears,
    eventsAttended: p.eventsAttended,
    alumni: p.alumni,
    volunteer: p.volunteer,
    boardOrCommittee: p.boardOrCommittee,
    lastContact: p.lastContact,
    stage: p.stage,
    researched: !!p.research,
  };
}
