import { describe, expect, it } from "vitest";
import { callPlan, callPool, newCall, outcomeOf, poolState, scoreCall, scoreVoicemail, type Said } from "./coldcall";

const seeded = (n: number) => () => ((n = (n * 9301 + 49297) % 233280) / 233280);

describe("cold-call practice", () => {
  const { persona, call } = newCall({ answerer: "donor", situation: "upgrade", mood: "busy", difficulty: "realistic" }, "Texas Tech University", seeded(7));

  it("builds the call that was chosen", () => {
    expect(call.answerer).toBe("donor");
    expect(call.situation).toBe("upgrade");
    expect(persona.personality).toBe("busy");
    const spouse = newCall({ answerer: "spouse" }, "Texas Tech University", seeded(3));
    expect(spouse.call.helper?.role).toBe("spouse");
    expect(spouse.call.helper?.gender).not.toBe(spouse.persona.gender);
  });

  it("scores a good call highly and sees the booking", () => {
    const interest = persona.interests.split(/[,;]/)[0];
    const lines: Said[] = [
      { role: "donor", text: "Hello?", t: 0 },
      { role: "you", text: `Hi, this is Jordan from Texas Tech University. I'm calling to thank you for your support of ${interest}. Is now a good time for two minutes?`, t: 2 },
      { role: "donor", text: "I'm pretty busy, what's this about?", t: 12 },
      { role: "you", text: "I completely understand. What got you interested in giving in the first place?", t: 15 },
      { role: "donor", text: "My kids went there.", t: 22 },
      { role: "you", text: "It sounds like it matters to your family. Could we meet for coffee next Tuesday at 10 or Thursday afternoon?", t: 25 },
      { role: "donor", text: "Okay, Tuesday at 10 works.", t: 35 },
      { role: "you", text: "Great, Tuesday at 10. I'll send you a calendar invite. Thank you!", t: 38 },
    ];
    expect(outcomeOf(lines)).toBe("booked");
    const fb = scoreCall(lines, persona, call, 45);
    expect(fb.metrics.outcome).toBe("booked");
    expect(fb.metrics.reasonAt).toBeLessThanOrEqual(20);
    expect(fb.metrics.brushoffs).toHaveLength(1);
    expect(fb.metrics.brushoffs[0].handled).toBe(true);
    expect(fb.score).toBeGreaterThanOrEqual(75);
    expect(fb.categories.reduce((n, c) => n + c.max, 0)).toBe(100);
  });

  it("scores a rambling call with no ask low", () => {
    const lines: Said[] = [
      { role: "donor", text: "Hello?" },
      { role: "you", text: "Um so yeah, I'm just like reaching out, you know, kind of to touch base and um get to know you and stuff, basically." },
      { role: "donor", text: "I'm not interested, thanks." },
    ];
    const fb = scoreCall(lines, persona, call);
    expect(fb.metrics.outcome).toBe("declined");
    expect(fb.metrics.asks).toBe(0);
    expect(fb.score).toBeLessThan(40);
  });

  it("caps a call the donor hung up on, and counts stumbles", () => {
    const lines: Said[] = [
      { role: "donor", text: "Hello?", t: 0 },
      { role: "you", text: "Hi I I was the the um calling, sorry, let me start over, I was calling about about the thing.", t: 2 },
      { role: "donor", text: "I'm going to let you go. Goodbye.", t: 20 },
    ];
    const fb = scoreCall(lines, persona, call, 25, true);
    expect(fb.metrics.outcome).toBe("hungup");
    expect(fb.metrics.stumbles).toBeGreaterThanOrEqual(3);
    expect(fb.score).toBeLessThanOrEqual(45);
    expect(fb.summary).toMatch(/hung up/);
  });

  it("scores a voicemail", () => {
    const good = scoreVoicemail([{ role: "you", text: "Hi, this is Jordan from Texas Tech University, 806-555-0147. I'm calling to thank you for your support. I'll try you again Thursday morning. Again, 806-555-0147." }], persona, call, 22);
    expect(good.score).toBe(100);
    const bad = scoreVoicemail([{ role: "you", text: "Hey, call me back." }], persona, call, 3);
    expect(bad.score).toBeLessThan(40);
  });

  it("sets monthly calls by plan, pooled, with a floor", () => {
    expect(callPlan(["ESSENTIALS"])).toBe("essentials");
    expect(callPlan(["SIMULATOR"])).toBe("professional");
    expect(callPlan(["PIPELINE"])).toBe("enterprise");
    expect(callPool(["SIMULATOR"], 30)).toBe(360);
    expect(callPool(["ESSENTIALS"], 1)).toBe(20);
    expect(poolState(288, 360)).toBe("warn");
    expect(poolState(360, 360)).toBe("out");
    expect(poolState(10, 360)).toBe("ok");
  });
});

describe("light askers", () => {
  it("adds a smaller allowance for campus askers", () => {
    expect(callPool(["SIMULATOR"], 30, 10)).toBe(360 + 20);
    expect(callPool(["SIMULATOR"], 0, 5)).toBe(20);
  });
});
