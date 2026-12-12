import { describe, expect, it } from "vitest";
import { AGE_BANDS, randomPersona } from "./random-donor";
import { donorSystemPrompt, PERSONALITIES, PURPOSES } from "./simulator";
import { greeting, pickReplica, REPLICAS, toLines } from "./tavus";

/** A repeatable random sequence, so failures can be reproduced. */
function seeded(seed: number) {
  let x = seed;
  return () => ((x = (x * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

describe("randomPersona", () => {
  it("keeps every choice the professional locked", () => {
    for (let i = 0; i < 50; i++) {
      const p = randomPersona({ gender: "woman", age: "older", personality: "cautious", purpose: "ask", difficulty: "tough" }, seeded(i));
      expect(p.gender).toBe("woman");
      expect(p.age).toBeGreaterThanOrEqual(65);
      expect(p.personality).toBe("cautious");
      expect(p.purpose).toBe("ask");
      expect(p.difficulty).toBe("tough");
    }
  });

  it("builds donors whose details fit together", () => {
    for (let i = 0; i < 400; i++) {
      const p = randomPersona({}, seeded(i));
      expect(p.name).toMatch(/^\S+ \S+$/);
      expect(["woman", "man"]).toContain(p.gender);
      expect(PURPOSES.map((x) => x[0])).toContain(p.purpose);
      expect(PERSONALITIES.map((x) => x[0])).toContain(p.personality);
      const band = AGE_BANDS.find((b) => p.age! >= b[2] && p.age! <= b[3]);
      expect(band).toBeTruthy();
      const cap = Number(p.capacity.replace(/[^0-9]/g, ""));
      // An ask stays within what the donor could give, and only asks and upgrades carry one.
      if (p.askAmount) {
        expect(["ask", "upgrade"]).toContain(p.purpose);
        expect(p.askAmount).toBeLessThanOrEqual(cap);
        expect(p.designation).not.toBe("");
      }
      if (p.purpose === "reengage") expect(p.givingHistory).toMatch(/nothing since/);
      if (p.purpose === "planned") expect(p.designation).toMatch(/planned gift/i);
      if (p.purpose === "discovery") expect(p.askAmount).toBe(0);
    }
  });

  it("gives planned-gift conversations mostly older donors", () => {
    const ages = Array.from({ length: 200 }, (_, i) => randomPersona({ purpose: "planned" }, seeded(i)).age!);
    expect(ages.filter((a) => a >= 65).length / ages.length).toBeGreaterThan(0.6);
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(45);
  });

  it("tells the donor model who they are, gender included", () => {
    const p = randomPersona({ gender: "man", age: "young" }, seeded(3));
    expect(donorSystemPrompt(p)).toContain(`${p.name}, a man, age ${p.age}`);
  });
});

describe("video donor", () => {
  it("uses only real-person faces, and an office setting for the officer", () => {
    const generated = ["r042bf0ddb46", "ra60269d91d3", "rff4f230c435", "refaf3628ea7", "r79996137c01", "r8495a788aa1", "r21a52c53fa4", "rc6fedbe63ea"];
    expect(REPLICAS.some((r) => generated.includes(r.id))).toBe(false);
    for (let i = 0; i < 30; i++) {
      for (const gender of ["woman", "man"] as const) expect(REPLICAS.find((x) => x.id === pickReplica({ gender, age: 50 }, seeded(i), { office: true }))!.office).toBe(true);
    }
  });

  it("matches the on-screen donor to gender and age", () => {
    for (let i = 0; i < 50; i++) {
      const r = seeded(i);
      const oldId = pickReplica({ gender: "woman", age: 72 }, r);
      const older = REPLICAS.find((x) => x.id === oldId)!;
      expect(older.gender).toBe("woman");
      expect(older.older).toBe(true);
      const youngId = pickReplica({ gender: "man", age: 33 }, r);
      const young = REPLICAS.find((x) => x.id === youngId)!;
      expect(young.gender).toBe("man");
      expect(young.older).toBe(false);
    }
  });

  it("opens in character for the personality", () => {
    const p = randomPersona({ personality: "busy" }, seeded(1));
    expect(greeting(p)).toMatch(/ten minutes/);
  });

  it("turns a Tavus transcript into meeting lines", () => {
    const lines = toLines([{ role: "system", content: "prompt" }, { role: "user", content: " Hi Dana " }, { role: "assistant", content: "Hello." }, { role: "user", content: "" }]);
    expect(lines).toEqual([{ role: "you", text: "Hi Dana" }, { role: "donor", text: "Hello." }]);
  });
});
