// 30-day starting paths: four weeks, each one academy module, a few videos and one
// practice step, chosen for the person's role. Built only from what's in the library.

export type PathWeek = { title: string; module: number; videos: number[]; practice: string; practiceHref: string };
export type Path = { key: string; label: string; who: string; weeks: PathWeek[] };

export const PATHS: Path[] = [
  {
    key: "officer",
    label: "New gift officer",
    who: "Frontline fundraisers in their first months, or anyone resetting their habits.",
    weeks: [
      { title: "How fundraising works", module: 1, videos: [1, 3, 9], practice: "Have your first practice donor meeting. Any donor, any score.", practiceHref: "/simulator" },
      { title: "Discovery: questions that uncover interests", module: 4, videos: [10, 37, 46], practice: "Practice a discovery meeting. Aim for more questions than statements.", practiceHref: "/simulator" },
      { title: "Making the ask", module: 5, videos: [13, 30, 34], practice: "Practice a meeting that ends with a clear ask and a next step.", practiceHref: "/simulator" },
      { title: "Your portfolio and your week", module: 3, videos: [36, 39, 44], practice: "Score 70 or more in a practice meeting.", practiceHref: "/simulator" },
    ],
  },
  {
    key: "manager",
    label: "New manager",
    who: "Directors and managers leading gift officers for the first time.",
    weeks: [
      { title: "From fundraiser to manager", module: 22, videos: [78, 103, 81], practice: "Have a practice meeting yourself, so you know what your team faces.", practiceHref: "/simulator" },
      { title: "Coaching and culture", module: 2, videos: [80, 82, 41], practice: "Assign one module to your team with a due date.", practiceHref: "/team/readiness" },
      { title: "Pipeline, reviews and numbers", module: 23, videos: [45, 40, 95], practice: "Open Team progress and send a nudge to anyone who is behind.", practiceHref: "/team/readiness" },
      { title: "Leading with leadership", module: 10, videos: [79, 100, 83], practice: "Score 70 or more in a practice meeting.", practiceHref: "/simulator" },
    ],
  },
  {
    key: "faculty",
    label: "Dean, chair or faculty",
    who: "Academic leaders who join donor conversations alongside a gift officer.",
    weeks: [
      { title: "Your part in the ask", module: 32, videos: [106, 107, 67], practice: "Switch seats: watch an AI gift officer lead a meeting.", practiceHref: "/simulator" },
      { title: "Turning priorities into opportunities", module: 16, videos: [68, 70, 69], practice: "Have a practice meeting about your program's top priority.", practiceHref: "/simulator" },
      { title: "Why donors give", module: 26, videos: [46, 57, 13], practice: "Practice a meeting with a gift officer's ask in it.", practiceHref: "/simulator" },
      { title: "Thanks and impact", module: 7, videos: [54, 71], practice: "Score 70 or more in a practice meeting.", practiceHref: "/simulator" },
    ],
  },
  {
    key: "athletics",
    label: "Athletics",
    who: "Coaches and athletics staff who meet supporters and donors.",
    weeks: [
      { title: "Asking in athletics", module: 33, videos: [108, 106, 107], practice: "Switch seats: watch an AI gift officer lead a meeting.", practiceHref: "/simulator" },
      { title: "Listening to supporters", module: 4, videos: [76, 46, 10], practice: "Have a practice meeting with a former student-athlete.", practiceHref: "/simulator" },
      { title: "The ask and the hard moments", module: 5, videos: [13, 52, 55], practice: "Practice a meeting that ends with a clear next step.", practiceHref: "/simulator" },
      { title: "Events and recognition", module: 28, videos: [54, 24], practice: "Score 70 or more in a practice meeting.", practiceHref: "/simulator" },
    ],
  },
  {
    key: "board",
    label: "Board member or volunteer",
    who: "Trustees and volunteers who open doors and join asks.",
    weeks: [
      { title: "Asking without selling", module: 34, videos: [106, 107, 84], practice: "Switch seats: watch an AI gift officer lead a meeting.", practiceHref: "/simulator" },
      { title: "Why people give", module: 1, videos: [46, 16, 10], practice: "Have a practice meeting with a friend of the organization.", practiceHref: "/simulator" },
      { title: "Joining the ask", module: 20, videos: [13, 34, 54], practice: "Practice a meeting where you tell your own giving story.", practiceHref: "/simulator" },
      { title: "Campaigns and staying involved", module: 14, videos: [55, 72], practice: "Score 70 or more in a practice meeting.", practiceHref: "/simulator" },
    ],
  },
];

/** The path that fits a person: their audience first, then whether they manage people. */
export function defaultPath(audience: string, manages: boolean): Path {
  const k = audience === "FACULTY" ? "faculty" : audience === "ATHLETICS" ? "athletics" : audience === "BOARD" ? "board" : manages ? "manager" : "officer";
  return PATHS.find((p) => p.key === k)!;
}
