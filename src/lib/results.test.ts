import { describe, expect, it } from "vitest";
import { byBand, resultsBy, type Ev } from "./results";

const d = (s: string) => new Date(s + "T12:00:00Z");
const since = d("2026-09-01");

describe("results", () => {
  it("counts only forward moves in the window, asks and closes", () => {
    const ev: Ev[] = [
      { userId: "a", from: "IDENTIFIED", to: "CULTIVATING", at: d("2026-10-01"), ask: 0 },
      { userId: "a", from: "ASK_READY", to: "ASKED", at: d("2026-10-05"), ask: 50_000 },
      { userId: "a", from: "ASKED", to: "CLOSED", at: d("2026-11-01"), ask: 50_000 },
      { userId: "a", from: "CULTIVATING", to: "IDENTIFIED", at: d("2026-11-02"), ask: 0 },
      { userId: "a", from: "IDENTIFIED", to: "CULTIVATING", at: d("2026-08-01"), ask: 0 },
      { userId: "b", from: "ASK_READY", to: "CLOSED", at: d("2026-10-10"), ask: 10_000 },
      { userId: null, from: "IDENTIFIED", to: "CULTIVATING", at: d("2026-10-10"), ask: 0 },
    ];
    const r = resultsBy(ev, since);
    expect(r.get("a")).toEqual({ forward: 3, asks: 1, closed: 1, closedAmount: 50_000 });
    // Closing straight from ask-ready still counts as an ask.
    expect(r.get("b")).toEqual({ forward: 1, asks: 1, closed: 1, closedAmount: 10_000 });
  });

  it("averages per person within each band", () => {
    const zero = { forward: 0, asks: 0, closed: 0, closedAmount: 0 };
    const rows = byBand([
      { band: "Ready", score: 80, res: { forward: 4, asks: 2, closed: 1, closedAmount: 100 } },
      { band: "Ready", score: 70, res: zero },
      { band: "Building", score: 40, res: { forward: 1, asks: 0, closed: 0, closedAmount: 0 } },
    ], ["Ready", "Building", "Getting started"]);
    expect(rows[0]).toMatchObject({ people: 2, avgReadiness: 75, forward: 2, asks: 1, closed: 0.5, closedAmount: 50 });
    expect(rows[2]).toMatchObject({ people: 0, forward: 0 });
  });
});
