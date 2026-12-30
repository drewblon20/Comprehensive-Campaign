import { describe, expect, it } from "vitest";
import { mapGifts, mapRows, niceAmount, parseCsv, scoreProspect } from "./crm";

describe("CRM import", () => {
  it("parses quoted CSV", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
  });
  it("maps Salesforce NPSP columns", () => {
    const t = parseCsv("Contact ID,First Name,Last Name,Mailing City,Mailing State/Province,npo02__TotalOppAmount__c,npo02__LargestAmount__c,npo02__LastCloseDate__c,npo02__NumberOfClosedOpps__c\n003A,Ana,Ruiz,Austin,TX,\"$12,500.00\",5000,3/4/2026,7\n");
    const r = mapRows(t);
    expect(r.rows[0]).toMatchObject({ externalId: "003A", name: "Ana Ruiz", location: "Austin, TX", lifetimeGiving: 12500, largestGift: 5000, giftYears: 7 });
    expect(r.rows[0].lastGiftDate?.toISOString().slice(0, 10)).toBe("2026-03-04");
  });
  it("maps Raiser's Edge columns and capacity ranges", () => {
    const r = mapRows(parseCsv("Constituent ID,Name,Estimated Capacity,Constituent Code\n9,Lee Park,\"$1,000,000 - $2,499,999\",Alumni; Trustee\n"));
    expect(r.rows[0]).toMatchObject({ capacity: 1_000_000, alumni: true, boardOrCommittee: true });
  });
});

describe("scoring", () => {
  const now = Date.UTC(2026, 11, 1);
  const base = { age: 70, capacity: 500_000, lifetimeGiving: 80_000, largestGift: 20_000, lastGiftDate: new Date(Date.UTC(2026, 5, 1)), firstGiftYear: 2005, giftYears: 15, eventsAttended: 4, alumni: true, volunteer: false, boardOrCommittee: true };
  it("puts an engaged high-capacity donor in the ask segment", () => {
    const s = scoreProspect(base, now);
    expect(s.segment).toBe("ask");
    expect(s.affinity).toBeGreaterThanOrEqual(75);
    expect(s.suggestedAsk).toBe(500_000);
    expect(s.flags).toContain("Planned giving candidate");
  });
  it("estimates capacity from giving when unscreened and flags it", () => {
    const s = scoreProspect({ ...base, capacity: null, alumni: false, boardOrCommittee: false, eventsAttended: 0, giftYears: 1, firstGiftYear: 2025, lastGiftDate: new Date(Date.UTC(2020, 0, 1)) }, now);
    expect(s.capacitySource).toBe("giving");
    expect(s.segment).toBe("cultivate");
    expect(s.flags).toEqual(expect.arrayContaining(["Lapsed", "Confirm capacity with research"]));
  });
  it("rounds asks to askable amounts", () => {
    expect(niceAmount(137_000)).toBe(150_000);
    expect(niceAmount(820)).toBe(1_000);
  });
});

describe("Raiser's Edge years-of-giving column", () => {
  it("reads 'Consecutive years given'", () => {
    const r = mapRows(parseCsv("Constituent ID,Name,Consecutive years given,Constituent codes,Class of\nX-1,Pat Example,7,Alumni; MBA,2001\n"));
    expect(r.rows[0].giftYears).toBe(7);
    expect(r.rows[0].alumni).toBe(true);
  });
});

describe("columns an import leaves out", () => {
  it("lists the headers it didn't read", () => {
    const r = mapRows(parseCsv("Constituent ID,Name,Class of,Major Gift Officer Notes,Spouse Employer\nX-1,Pat Example,2001,Met twice,Acme\n"));
    expect(r.ignored).toEqual(["Major Gift Officer Notes", "Spouse Employer"]);
    expect(r.rows[0].alumni).toBe(true);
  });
});

describe("gift details", () => {
  it("keeps fund, type, campaign and appeal", () => {
    const r = mapGifts(parseCsv('Gift ID,Constituent ID,Constituent name,Gift date,Gift amount,Gift type,Fund,Campaign,Appeal\nG-1,X-1,Pat Example,3/3/2023,"$10,000",Stock,Scholarships,Time and Change,Year-end appeal\n'));
    expect(r.rows[0]).toMatchObject({ fund: "Scholarships", type: "Stock", campaign: "Time and Change", appeal: "Year-end appeal", constituentId: "X-1", amount: 10000 });
    expect(r.ignored).toEqual([]);
  });
});

describe("pledge payments", () => {
  it("counts a pledge payment as money received, not a new pledge", () => {
    const r = mapGifts(parseCsv("Gift ID,Gift date,Gift amount,Gift type,Constituent name\nG-1,1/1/2024,500,Pledge payment,Pat\nG-2,1/1/2024,5000,Pledge,Pat\n"));
    expect(r.rows.map((g) => g.pledge)).toEqual([false, true]);
  });
});
