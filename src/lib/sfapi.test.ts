import { capacityFrom, eventTypesDefault, parseFieldMap, purposeOf, setupFrom } from "./sfapi";
import { describe, expect, it } from "vitest";
import { askFromOpportunity, fromContact, stagesFor, toOpportunity, soqlTime, syncPlan, fromOpportunity, fromSfRelationship, fromTask, isSfId, soqlIds, toTask } from "./sfapi";

const C1 = "0035g00000AbCdEAAV", C2 = "0035g00000AbCdFAAV";

describe("Salesforce records coming in", () => {
  it("only lets real record IDs into a query", () => {
    expect(isSfId(C1)).toBe(true);
    expect(isSfId("0035g00000AbCdE")).toBe(true);
    expect(isSfId("x' OR Name != '")).toBe(false);
    expect(soqlIds([C1, "bad'id", C2])).toBe(`'${C1}','${C2}'`);
  });
  it("turns a contact into a donor, and skips the deceased", () => {
    expect(fromContact({ Id: C1, Name: "Priya Okafor", MailingCity: "Pittsburgh", MailingState: "PA", Birthdate: "1962-06-01" }, new Date("2026-12-30"))).toMatchObject({ recordId: C1, externalId: C1, name: "Priya Okafor", location: "Pittsburgh, PA", age: 64 });
    expect(fromContact({ Id: C1, FirstName: "Ann", LastName: "Lee" })?.name).toBe("Ann Lee");
    expect(fromContact({ Id: C1, Name: "Sam Roe", npsp__Deceased__c: true })).toBeNull();
  });
  it("reads a closed-won opportunity as a gift, by NPSP's primary contact or the contact field", () => {
    const donor = new Map([[C1, "Priya Okafor"]]);
    const g = fromOpportunity({ Id: "0065g00000XyZaBAAV", Amount: 10000, CloseDate: "2026-11-25", RecordType: { Name: "Major Gift" }, Campaign: { Name: "Fisher Forward" }, npsp__Primary_Contact__c: C1 }, donor);
    expect(g).toMatchObject({ externalId: "0065g00000XyZaBAAV", constituentId: C1, donorName: "Priya Okafor", amount: 10000, type: "Major Gift", campaign: "Fisher Forward", pledge: false });
    expect(fromOpportunity({ Id: "o2", Amount: 50, CloseDate: "2026-01-02", ContactId: C1 }, donor)?.constituentId).toBe(C1);
    expect(fromOpportunity({ Id: "o3", Amount: 50, CloseDate: "2026-01-02", ContactId: C2 }, donor)).toBeNull();
    expect(fromOpportunity({ Id: "o5", Amount: 250, CloseDate: "2026-03-02", OpportunityContactRoles: { records: [{ ContactId: C2, IsPrimary: false }, { ContactId: C1, IsPrimary: true }] } }, donor)?.constituentId).toBe(C1);
    expect(fromOpportunity({ Id: "o4", Amount: 0, CloseDate: "2026-01-02", ContactId: C1 }, donor)).toBeNull();
  });
  it("turns a completed task into a contact report", () => {
    expect(fromTask({ Id: "00T1", WhoId: C1, Subject: "Lunch visit", Description: "Talked about the lab.", ActivityDate: "2026-08-26", Type: "Meeting" })).toMatchObject({ externalId: "00T1", constituentId: C1, kind: "VISIT", summary: "Lunch visit\n\nTalked about the lab." });
    expect(fromTask({ Id: "00T2", WhoId: C1, Subject: "Call", CreatedDate: "2026-08-26T15:00:00.000+0000", Type: "Call" })?.kind).toBe("CALL");
    expect(fromTask({ Id: "00T3", WhoId: C1, Subject: "Call", ActivityDate: "2026-08-26", Owner: { Name: "Dana Ortiz" } })?.solicitor).toBe("Dana Ortiz");
    expect(fromTask({ Id: "00T4", WhoId: C1, Subject: "Call", ActivityDate: "2026-08-26", Owner: { Name: "Integration User" } })?.solicitor).toBe("");
    expect(fromTask({ Id: "00T5", WhoId: C1, Subject: "Call", ActivityDate: "2026-08-26" })?.solicitor).toBe("");
    expect(fromTask({ Id: "00T4", WhoId: C1, Subject: "Call: follow-up on student visit", ActivityDate: "2026-12-30" })?.kind).toBe("CALL");
    expect(fromTask({ Id: "00T5", WhoId: C1, Subject: "Visit: coffee downtown", ActivityDate: "2026-12-30", Type: "Call" })?.kind).toBe("CALL");
    expect(fromTask({ Id: "00T6", WhoId: C1, Subject: "Note: attended the scholarship dinner", ActivityDate: "2026-12-30" })?.kind).toBe("NOTE");
    expect(fromTask({ Id: "00T3", WhoId: "001-account", Subject: "x", ActivityDate: "2026-08-26" })).toBeNull();
  });
  it("keeps NPSP relationships between donors we hold", () => {
    const held = new Set([C1, C2]);
    expect(fromSfRelationship({ npe4__Contact__c: C1, npe4__RelatedContact__c: C2, npe4__Type__c: "Spouse" }, held)).toEqual({ fromId: C1, toId: C2, label: "Spouse" });
    expect(fromSfRelationship({ npe4__Contact__c: C1, npe4__RelatedContact__c: "0035g00000ZZZZZAAV", npe4__Type__c: "Friend" }, held)).toBeNull();
  });
});

describe("contact reports going to Salesforce", () => {
  it("becomes a completed task with a readable subject", () => {
    const t = toTask({ date: new Date("2026-12-29"), kind: "VISIT", summary: "Lunch near her office.", nextStep: "Send the fund overview", authorName: "Casey Tester" }, C1);
    expect(t).toMatchObject({ WhoId: C1, Subject: "Visit: Lunch near her office.", ActivityDate: "2026-12-29", Status: "Completed", Type: "Meeting" });
    expect(t.Description).toContain("Next step: Send the fund overview");
    expect(toTask({ date: new Date("2026-12-29"), kind: "CALL", summary: "word ".repeat(80), nextStep: "", authorName: "" }, C1).Subject.length).toBeLessThanOrEqual(255);
  });
});

describe("opportunities as asks", () => {
  const C = "003000000000001AAA", donor = new Map([[C, "Ann"]]);
  it("turns an open opportunity into an ask with its stage, close date and owner", () => {
    expect(askFromOpportunity({ Id: "006000000000001AAA", Name: "Library naming", Amount: 1e6, CloseDate: "2027-09-30", StageName: "Proposal Submitted", IsClosed: false, IsWon: false, Owner: { Name: "Dana Ortiz" }, npsp__Primary_Contact__c: C }, donor))
      .toMatchObject({ purpose: "Library naming", amount: 1e6, status: "PRESENTED", solicitor: "Dana Ortiz", closed: false });
  });
  it("treats a won opportunity as closed even without IsClosed", () => {
    expect(askFromOpportunity({ Id: "006000000000002AAA", Amount: 50, CloseDate: "2020-01-01", IsWon: true, npsp__Primary_Contact__c: C }, donor)).toMatchObject({ closed: true, status: "ACCEPTED" });
  });
  it("skips opportunities with no donor here or no amount", () => {
    expect(askFromOpportunity({ Id: "006000000000003AAA", Amount: 50, npsp__Primary_Contact__c: "003000000000009AAA" }, donor)).toBeNull();
    expect(askFromOpportunity({ Id: "006000000000004AAA", Amount: 0, npsp__Primary_Contact__c: C }, donor)).toBeNull();
  });
});

describe("quick or full sync", () => {
  const now = new Date("2027-01-10T12:00:00Z");
  const last = { listId: "owner:005000000000001AAA", syncedListId: "owner:005000000000001AAA", syncedFrom: new Date("2027-01-09T08:00:00Z"), fullSyncAt: new Date("2027-01-06T08:00:00Z") };
  it("reads only changes since shortly before the last sync began", () => {
    const p = syncPlan(last, now);
    expect(p.mode).toBe("quick");
    if (p.mode === "quick") expect(soqlTime(p.since)).toBe("2027-01-09T07:50:00Z");
  });
  it("does a full sync the first time, after a portfolio change, weekly, or when asked", () => {
    expect(syncPlan({ ...last, syncedFrom: null, fullSyncAt: null }, now)).toEqual({ mode: "full", why: "first sync" });
    expect(syncPlan({ ...last, listId: "campaign:701000000000001AAA" }, now)).toEqual({ mode: "full", why: "portfolio changed" });
    expect(syncPlan({ ...last, fullSyncAt: new Date("2027-01-03T12:00:00Z") }, now)).toEqual({ mode: "full", why: "weekly check" });
    expect(syncPlan(last, now, true)).toEqual({ mode: "full", why: "asked for" });
  });
});

describe("asks sent to Salesforce", () => {
  const st = (names: [string, boolean, boolean][]) => names.map(([n, c, w], i) => ({ ApiName: n, IsClosed: c, IsWon: w, IsActive: true, SortOrder: i }));
  const sales = st([["Prospecting", false, false], ["Qualification", false, false], ["Proposal/Price Quote", false, false], ["Negotiation/Review", false, false], ["Closed Won", true, true], ["Closed Lost", true, false]]);
  const npsp = st([["Prospecting", false, false], ["Cultivation", false, false], ["Solicitation", false, false], ["Pledged", true, true], ["Posted", true, true], ["Closed Won", true, true], ["Closed Lost", true, false]]);
  it("picks this org's stages, and never sends an accepted ask as won", () => {
    expect(stagesFor(sales)).toEqual({ PLANNED: "Prospecting", PRESENTED: "Proposal/Price Quote", ACCEPTED: "Proposal/Price Quote", DECLINED: "Closed Lost", DEFERRED: "Prospecting" });
    expect(stagesFor(npsp)).toMatchObject({ PRESENTED: "Solicitation", ACCEPTED: "Solicitation", DECLINED: "Closed Lost" });
    expect(stagesFor([])).toBeNull();
  });
  it("builds the opportunity without notes or objections", () => {
    const o = toOpportunity({ amount: 250000, purpose: "Engineering scholarship", vehicle: "PLEDGE", status: "ACCEPTED", decisionBy: new Date("2027-03-01"), decidedOn: new Date("2027-02-10"), presentedOn: new Date("2027-01-15"), solicitorName: "Dana Ortiz" }, stagesFor(sales)!, new Date("2027-02-11"));
    expect(o).toMatchObject({ Name: "Engineering scholarship", Amount: 250000, StageName: "Proposal/Price Quote", CloseDate: "2027-02-10" });
    expect(o.Description).toContain("by Dana Ortiz");
    expect(o.Description).toContain("close it as won when the gift or pledge is booked");
    expect(toOpportunity({ amount: 1, purpose: "", vehicle: "", status: "PLANNED", decisionBy: null, decidedOn: null, presentedOn: null, solicitorName: "" }, stagesFor(sales)!, new Date("2027-01-01")).CloseDate).toBe("2027-04-01");
  });
});

describe("contact reports stay word for word", () => {
  it("keeps a long Salesforce description whole, exactly as written", () => {
    const long = "Met with Ann at her home.  She asked   about the endowment.\n\n" + "Detail. ".repeat(2000);
    const r = fromTask({ Id: "00T000000000001AAA", WhoId: "003000000000001AAA", Subject: "Visit", Description: long, ActivityDate: "2026-12-01", Type: "Meeting" });
    expect(r?.summary).toBe(`Visit\n\n${long.trim()}`);
    expect(r!.summary.length).toBeGreaterThan(16000);
  });
});

describe("a school's own Salesforce fields", () => {
  const c = { Id: "003000000000001AAA", Name: "Ann Lee", OwnerId: "005000000000001AAA", Gift_Officer__c: "005000000000009AAA", Capacity__c: "$1M - $4.9M", Interests__c: "Scholarships;Athletics" };
  it("reads the officer, capacity and interests from the fields chosen", () => {
    const r = fromContact(c, new Date("2026-12-31"), { officer: "Gift_Officer__c", capacity: "Capacity__c", interests: "Interests__c" });
    expect(r).toMatchObject({ crmOwnerId: "005000000000009AAA", capacity: 1_000_000, interests: "Scholarships, Athletics" });
  });
  it("falls back to the record owner, and leaves capacity alone, with nothing chosen", () => {
    expect(fromContact({ ...c, Gift_Officer__c: null }, new Date("2026-12-31"), { officer: "Gift_Officer__c" })).toMatchObject({ crmOwnerId: "005000000000001AAA", capacity: null, interests: "" });
  });
  it("reads capacity ratings written many ways", () => {
    expect([250000, "$250K+", "1,000,000 - 2,499,999", "$5 million", "Unknown", "A: $10M+"].map(capacityFrom)).toEqual([250000, 250000, 1000000, 5000000, null, 10000000]);
  });
  it("ignores field names that aren't field names", () => {
    expect(parseFieldMap('{"officer":"x; DROP","capacity":"Capacity__c","eventTypes":["Event",3]}')).toEqual({ officer: undefined, capacity: "Capacity__c", interests: undefined, eventTypes: ["Event"] });
  });
  it("names the setup and what CC can't read yet", () => {
    expect(setupFrom(["Contact", "npe01__OppPayment__c", "npsp__Allocation__c"]).name).toBe("NPSP (Nonprofit Success Pack)");
    const nc = setupFrom(["Contact", "GiftTransaction", "LearnerProfile"]);
    expect(nc.name).toBe("Nonprofit Cloud fundraising + Education Cloud");
    expect(nc.gaps[0]).toContain("Gift Transactions");
    expect(setupFrom(["Contact"]).name).toBe("Standard Salesforce");
    expect(eventTypesDefault(["Direct Mail", "Event", "Reunion", "Email", "Webinar"])).toEqual(["Event", "Reunion", "Webinar"]);
  });
  it("drops the donor's name from an opportunity's title", () => {
    expect(purposeOf("Esther Rosenthal open proposal", "Esther Rosenthal")).toBe("Open proposal");
    expect(purposeOf("Ann Lee - Scholarship endowment", "Ann Lee")).toBe("Scholarship endowment");
    expect(purposeOf("Ann Lee", "Ann Lee")).toBe("Ann Lee");
  });
});
