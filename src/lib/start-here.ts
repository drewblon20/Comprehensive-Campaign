// "Start here": the first-fortnight path for a new gift officer, shown on Your week until it's done or put away.
// Each step checks itself off from what the person has actually done.

export type StartInput = {
  videos: number; lessons: number; meetings: number; scenarios: number; prospects: number; reports: number; videoChecks: number;
  academy: boolean; simulator: boolean; pipeline: boolean; officer: boolean;
  firstVideo: string | null;
};
export type Step = { key: string; title: string; detail: string; href: string; done: boolean };

export function startSteps(i: StartInput): Step[] {
  const steps: (Step | false)[] = [
    { key: "video", title: "Watch your first video", detail: "Start with The Fundamentals of Fundraising, then answer the three questions after it.", href: i.firstVideo ? `/learn/videos/${i.firstVideo}` : "/learn/videos", done: i.videos > 0 && i.videoChecks > 0 },
    i.academy && { key: "lesson", title: "Finish your first lesson", detail: "Ten minutes and a short knowledge check.", href: "/learn", done: i.lessons > 0 },
    i.academy && { key: "scenarios", title: "Answer five scenarios", detail: "Real situations: what would you do?", href: "/learn/scenarios", done: i.scenarios >= 5 },
    i.simulator && { key: "meeting", title: "Run your first practice meeting", detail: "Meet a practice donor and get a scored debrief.", href: "/simulator", done: i.meetings > 0 },
    i.pipeline && i.officer && { key: "prospects", title: "Add your top five donors", detail: "Your real portfolio, so your weekly moves are about people you know.", href: "/pipeline/new", done: i.prospects >= 5 },
    i.pipeline && i.officer && { key: "report", title: "Log a contact report", detail: "After your next visit or call: what you learned and the next step.", href: "/pipeline", done: i.reports > 0 },
  ];
  return steps.filter((x): x is Step => !!x);
}
