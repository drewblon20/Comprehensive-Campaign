import { describe, expect, it } from "vitest";
import { seniorityOf, sectorOf, stateOf } from "./job-tags";

describe("job tags", () => {
  it("reads states", () => {
    expect(stateOf("Atlanta, Georgia")).toBe("Georgia");
    expect(stateOf("Austin, TX")).toBe("Texas");
    expect(stateOf("Boston")).toBe("Massachusetts");
    expect(stateOf("Athens Area")).toBe("Georgia");
    expect(stateOf("Washington, DC")).toBe("District of Columbia");
    expect(stateOf("Seattle, Washington")).toBe("Washington");
    expect(stateOf("Remote")).toBe("Remote");
    expect(stateOf("New Britain, Connecticut")).toBe("Connecticut");
    expect(stateOf("Kansas City, Missouri")).toBe("Missouri");
  });
  it("reads seniority and sector", () => {
    expect(seniorityOf("Vice President for Advancement")).toBe("exec");
    expect(seniorityOf("Director of Development, Atlanta Chapter")).toBe("director");
    expect(seniorityOf("Assistant Director, Alumni Engagement")).toBe("mid");
    expect(seniorityOf("Development Coordinator")).toBe("entry");
    expect(sectorOf("Hospital for Special Care Director")).toBe("health");
  });
});
