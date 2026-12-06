import { describe, expect, it } from "vitest";
import { isFundraisingStory } from "./news-filter";

const keep = [
  "Weill Center donations to be matched up to $300,000",
  "Nicola Pizza to host fundraiser for two Lewes nonprofits",
  "Teachers awarded grants through North Central Education Foundation",
  "Amazon has now announced a $1 million donation to the Best Friends Animal Society",
  "Mother left £500,000 estate to animal charities instead of estranged daughter",
  "University announces record $50 million gift for new engineering building",
  "Hospital foundation launches $200 million capital campaign",
  "Alumna's estate gift endows three scholarships",
  "Museum receives largest gift in its history",
  "Giving Tuesday donations hit a new record",
  "Handling of millions in donations after mass shooting in question",
];
const drop = [
  "Celtics defeat shorthanded Pistons, 117-103, and advance to NBA Cup Semifinals",
  "Troy Aikman could land at Prime Video or Sunday Night Football after ESPN exit, Linda Cohn says",
  "Retro Japan: Red-domed Hokkaido museum traces architect's evolving vision",
  "Footy legend issues apology after drink-drive charge as another scandal hits club before first game",
  "US Highway 64, 87 roads close due to deteriorating weather",
  "UW-Madison wins Big Ten-wide blood drive, earning $1M in prize money",
  "High-End Holiday Gift Ideas for Pop Culture Fans and Collectors!",
  "Senate candidate's campaign donations top $10 million",
  "Trump megadonor pledges $50 million to super PAC",
  "Organ donors honored at hospital ceremony",
  "Warren Buffett quietly funneled billions to anti-cop protests",
  "Nearly $2M raised for devastated family of NYC chef killed in vicious subway beating",
  "Fundraiser launched for longtime Richmond police employee after house fire",
  "College football winners, losers: Georgia locks down No. 1",
];

describe("isFundraisingStory", () => {
  it.each(keep)("keeps %s", (title) => expect(isFundraisingStory({ title })).toBe(true));
  it.each(drop)("drops %s", (title) => expect(isFundraisingStory({ title })).toBe(false));
  it("trusts sector publishers but still drops sports", () => {
    expect(isFundraisingStory({ title: "What boards get wrong about succession", source: "Chronicle of Philanthropy" })).toBe(true);
    expect(isFundraisingStory({ title: "Celtics win 110-99 in playoffs", source: "Nonprofit Quarterly" })).toBe(false);
    expect(isFundraisingStory({ title: "What boards get wrong about succession", source: "Yahoo" })).toBe(false);
  });
});
