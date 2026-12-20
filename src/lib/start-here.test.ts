import { describe, expect, it } from "vitest";
import { startSteps } from "./start-here";

const base = { videos: 0, lessons: 0, meetings: 0, scenarios: 0, prospects: 0, reports: 0, videoChecks: 0, academy: true, simulator: true, pipeline: true, officer: true, firstVideo: "v1" };

describe("start here", () => {
  it("lists every step for a gift officer and checks them off", () => {
    expect(startSteps(base).map((x) => x.key)).toEqual(["video", "lesson", "scenarios", "meeting", "prospects", "report"]);
    const s = startSteps({ ...base, videos: 1, videoChecks: 1, scenarios: 4, prospects: 5 });
    expect(s.filter((x) => x.done).map((x) => x.key)).toEqual(["video", "prospects"]);
    expect(s[0].href).toBe("/learn/videos/v1");
  });
  it("skips donor steps for campus askers and features that are off", () => {
    expect(startSteps({ ...base, officer: false, simulator: false }).map((x) => x.key)).toEqual(["video", "lesson", "scenarios"]);
  });
});
