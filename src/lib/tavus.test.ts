import { describe, expect, it } from "vitest";
import { dedupeLines } from "./tavus";
describe("call transcripts", () => {
  it("keeps one of each run of repeated turns", () => {
    const L = (role: string, text: string) => ({ role, text });
    const out = dedupeLines([L("you", "Hi"), L("you", "Hi "), L("donor", "Hello."), L("donor", "Hello."), L("donor", "Hello."), L("you", "Hi")]);
    expect(out.map((x) => x.text.trim())).toEqual(["Hi", "Hello.", "Hi"]);
  });
});
