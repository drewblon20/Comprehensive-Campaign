import { describe, expect, it } from "vitest";
import { giftMatcher } from "./crm";

const people = [
  { id: "p1", name: "Robert Smith", externalId: "RE-1" },
  { id: "p2", name: "Ana Ruiz", externalId: "RE-2" },
  { id: "p3", name: "Ana Ruiz", externalId: "RE-3" },
  { id: "p4", name: "Lee Park", externalId: null },
];
const m = giftMatcher(people);

describe("giftMatcher", () => {
  it("matches by CRM ID even when the gift's name is spelled differently", () => expect(m({ crmDonorId: "RE-1", donorName: "Bob Smith" })).toBe("p1"));
  it("tells two donors with the same name apart by ID", () => expect(m({ crmDonorId: "RE-3", donorName: "Ana Ruiz" })).toBe("p3"));
  it("falls back to an exact name, ignoring case", () => expect(m({ crmDonorId: "", donorName: " lee park " })).toBe("p4"));
  it("won't guess when two donors share the name", () => expect(m({ crmDonorId: "", donorName: "Ana Ruiz" })).toBeNull());
  it("leaves unknown donors unlinked", () => expect(m({ crmDonorId: "RE-9", donorName: "Someone Else" })).toBeNull());
});
