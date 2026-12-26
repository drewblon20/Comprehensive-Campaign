import { describe, expect, it } from "vitest";
import { average, byMonth, historyItem, MODES, type SessionRow } from "./practice-history";
import { PRESETS } from "./simulator";

const row = (o: Partial<SessionRow>): SessionRow => ({ id: "s1", mode: "meeting", seat: "pro", persona: PRESETS[0].p, feedback: null, score: 82, createdAt: new Date("2026-12-10T15:00:00Z"), endedAt: new Date("2026-12-10T15:20:00Z"), videoStart: null, userId: "me", partnerId: null, ...o });

describe("practice history", () => {
  it("shows a donor meeting with its score and link", () => {
    const i = historyItem(row({ videoStart: new Date() }), "me");
    expect(i.kind).toBe("Donor meeting");
    expect(i.href).toBe("/simulator/s1");
    expect(i.score).toBe(82);
    expect(i.video).toBe(true);
  });
  it("names the colleague in a shared meeting, from either seat", () => {
    expect(historyItem(row({ partnerId: "you", partner: { name: "Sam Ortiz" } }), "me").detail).toContain("with Sam Ortiz");
    expect(historyItem(row({ partnerId: "me", userId: "host", user: { name: "Dana Cole" } }), "me").detail).toContain("with Dana Cole");
  });
  it("has no score for an officer demo or a strategist session", () => {
    expect(historyItem(row({ seat: "donor" }), "me").score).toBeNull();
    const st = historyItem(row({ mode: "strategist", persona: { strategist: { name: "Dr. Elaine Porter", gender: "woman" }, role: "", focus: "donor", situation: "", person: { name: "Me" }, prospectName: "Eleanor Whitfield" }, feedback: { plan: { summary: "", steps: ["a", "b", "c"], line: "" } } }), "me");
    expect(st.score).toBeNull();
    expect(st.title).toContain("Eleanor Whitfield");
    expect(st.detail).toContain("3-step plan");
    expect(st.href).toBe("/strategist/s1");
  });
  it("links calls and voicemail drills to the call page", () => {
    const v = historyItem(row({ mode: "voicemail" }), "me");
    expect(v.kind).toBe("Voicemail");
    expect(v.href).toBe("/simulator/call/s1");
  });
  it("groups by month, newest first, and averages only real scores", () => {
    const a = historyItem(row({}), "me");
    const b = historyItem(row({ id: "s2", createdAt: new Date("2026-11-03T12:00:00Z") }), "me");
    expect(byMonth([a, b]).map(([m]) => m)).toEqual(["December 2026", "November 2026"]);
    expect(average([80, null, 70])).toBe(75);
    expect(average([null])).toBeNull();
    expect(MODES.call).toEqual(["call", "voicemail"]);
  });
});
