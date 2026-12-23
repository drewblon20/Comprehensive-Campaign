import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hotp, newRecoveryCodes, verifyTotp } from "./totp";
import { passwordProblem } from "./password-rules";

describe("authenticator codes", () => {
  // RFC 4226 test vectors for the ASCII secret "12345678901234567890".
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC test vectors", () => {
    expect(["755224", "287082", "359152", "969429", "338314"]).toEqual([0, 1, 2, 3, 4].map((c) => hotp(secret, c)));
  });
  it("round-trips base32", () => { expect(base32Decode(secret).toString()).toBe("12345678901234567890"); });
  it("accepts the current code, one step of drift, and refuses a reused one", () => {
    const now = 1_700_000_000_000; const step = Math.floor(now / 30_000);
    expect(verifyTotp(secret, hotp(secret, step), null, now)).toBe(step);
    expect(verifyTotp(secret, hotp(secret, step - 1), null, now)).toBe(step - 1);
    expect(verifyTotp(secret, hotp(secret, step - 2), null, now)).toBeNull();
    expect(verifyTotp(secret, hotp(secret, step), step, now)).toBeNull();
    expect(verifyTotp(secret, "12345", null, now)).toBeNull();
  });
  it("makes ten distinct recovery codes", () => { const c = newRecoveryCodes(); expect(new Set(c).size).toBe(10); expect(c[0]).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}$/); });
});

describe("password rules", () => {
  it("refuses short, common and personal passwords", () => {
    expect(passwordProblem("short1!")).toMatch(/12 characters/);
    expect(passwordProblem("P@ssword2024!")).toMatch(/common/);
    expect(passwordProblem("Fundraising123")).toMatch(/common/);
    expect(passwordProblem("aaaaaaaaaaaaaa")).toMatch(/repeats/);
    expect(passwordProblem("danawhitfield99", { email: "danawhitfield@x.org" })).toMatch(/email/);
  });
  it("accepts a passphrase", () => { expect(passwordProblem("copper kettle river 42")).toBeNull(); });
});
