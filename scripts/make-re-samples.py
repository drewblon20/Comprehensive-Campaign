# Generates fictional Raiser's Edge NXT-style exports for experimenting with imports.
# Every person and organization here is made up.
import csv, random, os
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "samples")
FIRST = "Margaret Thomas Evelyn Marcus Priya Daniel Grace Robert Alicia Samuel Naomi Victor Helen Andre Lillian Omar Rosa Frank Keiko Julian Imani Peter Carmen Walter Sofia Raymond Leah Desmond Ingrid Hector Mei Gordon Yolanda Felix Bianca Curtis Ada Rashid Theresa Elliot".split()
LAST = "Hale Chen Okafor Brennan Lindqvist Patel Moreau Delgado Whitaker Nakamura Abernathy Castellanos Fairbanks Osei Halvorsen Iverson Kowalski Marchetti Ndiaye Prescott Quintero Rasmussen Sterling Thibodeaux Underwood Vasquez Wainwright Yamada Zielinski Ashford".split()
CITIES = [("San Francisco","CA"),("Chicago","IL"),("Columbus","OH"),("Denver","CO"),("Boston","MA"),("Austin","TX"),("Seattle","WA"),("Atlanta","GA"),("Charlotte","NC"),("Ithaca","NY"),("Raleigh","NC"),("Phoenix","AZ")]
CAREERS = ["retired CFO","founder of a software company","orthopedic surgeon","partner at a law firm","venture capitalist","real estate developer","retired teacher","hospital administrator","owner of a construction firm","investment banker","pediatrician","nonprofit executive","engineer at a tech company","restaurant group owner"]
SETS = [
  dict(key="lakeshore", org="Lakeshore State University", prefix="LSU", alum=True, funds=["Scholarships","Engineering building","Athletics","Annual fund","Business school"], interests=["scholarships","engineering","business","entrepreneurs","startups","athletics","music","first-generation students","research","alumni"]),
  dict(key="hollins-ridge", org="Hollins Ridge College", prefix="HRC", alum=True, funds=["Library renewal","Scholarships","Annual fund","Arts center"], interests=["libraries","the arts","scholarships","writing","environment","alumni","faculty research"]),
  dict(key="mesa-verde", org="Mesa Verde Community College Foundation", prefix="MVC", alum=False, funds=["Workforce training","Emergency grants","Nursing program","Annual fund"], interests=["workforce","nursing","healthcare","veterans","first-generation students","small business","agriculture"]),
  dict(key="riverside", org="Riverside Community Foundation", prefix="RCF", alum=False, funds=["Learning center","Scholarships","Endowment","Annual fund"], interests=["education","youth","libraries","housing","environment","arts","small business"]),
  dict(key="childrens-hospital", org="Mercy Valley Children's Hospital Foundation", prefix="MVH", alum=False, funds=["Pediatric cancer center","NICU expansion","Child life program","Research endowment","Annual fund"], interests=["pediatrics","cancer research","grateful patient family","nursing","mental health","research","NICU"]),
  dict(key="human-services", org="Harbor Lights Human Services", prefix="HLS", alum=False, funds=["Family shelter","Food pantry","Job training","Annual fund"], interests=["housing","food security","job training","veterans","children","mental health","faith community"]),
]
ACTION_LINES = [
  ("Meeting","Lunch at the {city} club. {first} wants {interest} to be the focus of any future gift. Spouse {spouse} joined and asked good questions about naming.","Send the {fund} proposal draft"),
  ("Meeting","Campus or site visit with {first}. Toured the {fund} space; visibly moved by the students and staff. Mentioned that {other} encouraged them to get more involved.","Invite to the spring donor dinner"),
  ("Phone Call","Thank-you call for the recent gift. {first} said they are selling part of the family business next year and want to plan something meaningful.","Schedule a visit with the president"),
  ("Email","Sent the impact report on {fund}. {first} replied that {other} is a close friend and they often talk about giving together.","Ask about a joint gift conversation"),
  ("Event","Attended the {city} reception. Spent twenty minutes talking with {other} about {interest}.","Follow up with a personal note"),
  ("Meeting","Discovery visit. {first} is passionate about {interest}; grew up with little and credits a mentor. Not ready for an ask yet; wants to see the plan.","Share the case for support"),
  ("Phone Call","{first} called to say the family foundation board meets in March and will consider a multi-year grant for {fund}.","Prepare the grant letter"),
  ("Meeting","Ask meeting. Asked {first} for a gift to {fund}. Positive response; wants to discuss with {spouse} and their advisor.","Follow up in two weeks"),
]
def make(cfg, seed):
    rnd = random.Random(seed)
    used=set(); people=[]
    while len(people) < 42:
        f, l = rnd.choice(FIRST), rnd.choice(LAST)
        if (f,l) in used: continue
        used.add((f,l))
        city, st = rnd.choice(CITIES)
        wealth = rnd.choice([0, 0, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000])
        largest = rnd.choice([100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000])
        years = rnd.randint(0, 25)
        lifetime = 0 if years == 0 else largest * rnd.randint(2, 8)
        interests = ", ".join(rnd.sample(cfg["interests"], 2))
        people.append(dict(id=f"{cfg['prefix']}-{1000+len(people)}", first=f, last=l, name=f"{f} {l}", city=city, st=st, age=rnd.randint(34, 88), wealth=wealth, largest=largest if years else 0, lifetime=lifetime, years=years, events=rnd.randint(0, 9), interests=interests, career=rnd.choice(CAREERS), cls=rnd.randint(1965, 2012) if cfg["alum"] and rnd.random() < 0.7 else ""))
    # a family record and a few SF entrepreneurs to try "ways to engage"
    people.append(dict(id=f"{cfg['prefix']}-2000", first="", last="Chen", name="The Chen Family", city="San Francisco", st="CA", age="", wealth=2_500_000, largest=50000, lifetime=310000, years=14, events=6, interests="scholarships, startups", career="family business owners", cls=""))
    sf = [p for p in people if p["city"] == "San Francisco"][:3]
    for p in sf: p["interests"] = "startups, entrepreneurs, business"; p["career"] = "founder of a software company"
    w = lambda name, rows, head: csv.writer(open(os.path.join(OUT, name), "w", newline="")).writerows([head] + rows)
    code = lambda p: "; ".join([x for x in ["Alumni" if p["cls"] else "", "Parent" if rnd.random() < .15 else "", "Friend" if not p["cls"] else "", "Trustee" if p["wealth"] >= 2_500_000 and rnd.random() < .4 else ""] if x])
    w(f"re-nxt-{cfg['key']}-1-constituents.csv",
      [[p["id"], p["name"], p["first"], p["last"], p["city"], p["st"], p["age"], code(p), p["cls"], f"${p['wealth']:,}" if p["wealth"] else "", f"${p['lifetime']:,}", f"${p['largest']:,}", f"{rnd.randint(1,12)}/{rnd.randint(1,28)}/{2026-p['years']}" if p["years"] else "", f"{rnd.randint(1,11)}/{rnd.randint(1,28)}/2026" if p["years"] and rnd.random()<.6 else (f"{rnd.randint(1,12)}/{rnd.randint(1,28)}/{rnd.randint(2019,2025)}" if p["years"] else ""), p["years"], p["events"], "Yes" if rnd.random() < .25 else "No", "Yes" if "Trustee" in code(p) else "No", p["interests"], f"{p['career'].capitalize()}."] for p in people],
      ["Constituent ID","Name","First name","Last name","Preferred city","Preferred state","Age","Constituent codes","Class of","Wealth rating","Total giving","Largest gift amount","First gift date","Last gift date","Consecutive years given","Events attended","Volunteer","Board member","Interests","Notes"])
    gifts=[]; gid=50000
    for p in people:
        for _ in range(min(p["years"], rnd.randint(1, 6))):
            gid+=1
            amt = max(25, int(p["largest"] * rnd.choice([.1, .25, .5, 1])))
            gifts.append([f"{cfg['prefix']}-G{gid}", p["id"], p["name"], f"{rnd.randint(1,11)}/{rnd.randint(1,28)}/{rnd.randint(2021,2026)}", f"${amt:,}", "Pledge" if amt >= 25000 and rnd.random() < .5 else "Cash", rnd.choice(cfg["funds"]), "Comprehensive campaign", rnd.choice(["Year-end appeal","Giving day","Personal solicitation","Event"])])
    w(f"re-nxt-{cfg['key']}-2-gifts.csv", gifts, ["Gift ID","Constituent ID","Constituent name","Gift date","Gift amount","Gift type","Fund","Campaign","Appeal"])
    acts=[]; aid=9000
    officers = ["Celeste Moreno","Ben Oduya","Aisha Grant","Tom Reilly","Priya Desai"]
    named = [p for p in people if p["first"]]
    for p in people:
        for _ in range(rnd.randint(1, 3) if p["wealth"] >= 250_000 or p["years"] > 8 else rnd.randint(0, 1)):
            aid+=1
            cat, line, nxt = rnd.choice(ACTION_LINES)
            other = rnd.choice([o for o in named if o is not p])
            fund = rnd.choice(cfg["funds"]); interest = p["interests"].split(", ")[0]
            first = p["first"] or "The family"
            acts.append([f"{cfg['prefix']}-A{aid}", p["id"], p["name"], f"{rnd.randint(1,11)}/{rnd.randint(1,28)}/{rnd.choice([2025,2026,2026])}", cat, rnd.choice(["Cultivation","Solicitation","Stewardship","Discovery"]), rnd.choice(officers),
                         line.format(city=p["city"], first=first, interest=interest, spouse=rnd.choice([f for f in FIRST if f != first]), other=other["name"], fund=fund), nxt.format(fund=fund)])
    # The Chen family is credited in someone else's report on purpose, to show connections.
    acts.append([f"{cfg['prefix']}-A{aid+1}", named[0]["id"], named[0]["name"], "11/21/2026", "Meeting", "Cultivation", "Ben Oduya", f"Dinner with {named[0]['first']}. Said the Chen family got them into scholarship giving years ago and they still sit together at games.", "Invite both families to the ask dinner"])
    w(f"re-nxt-{cfg['key']}-3-actions.csv", acts, ["Action ID","Constituent ID","Constituent name","Action date","Action category","Action type","Solicitor","Summary","Next step"])
    rels=[]
    for _ in range(14):
        a, b = rnd.sample(people, 2)
        lab, rec = rnd.choice([("Spouse","Spouse"),("Business partner","Business partner"),("Friend","Friend"),("Classmate","Classmate"),("Sibling","Sibling"),("Board colleague","Board colleague")])
        rels.append([a["id"], a["name"], b["id"], b["name"], lab, rec])
    w(f"re-nxt-{cfg['key']}-4-relationships.csv", rels, ["Constituent ID","Constituent name","Related constituent ID","Related constituent name","Relationship","Reciprocal"])
for i, cfg in enumerate(SETS): make(cfg, 100 + i)
print(sorted(os.listdir(OUT)))
