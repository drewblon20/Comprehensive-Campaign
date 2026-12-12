# The Comprehensive Campaign

A fundraising platform for nonprofits running a comprehensive campaign: one goal that combines annual giving, capital, endowment and planned gifts.

## What works today

- **Accounts and organizations.** Sign up creates an organization, its owner and a starter campaign. Passwords are hashed with bcrypt; sessions are random tokens stored hashed in the database, in an httpOnly cookie.
- **Overview.** Total committed against the goal, time elapsed, a gift range chart built from the goal, progress per priority, giving by source, and a rule-based campaign coach.
- **Donor pipeline.** Prospects by stage, ask, priority, relationship owner and last contact; stale relationships are flagged.
- **Gifts and pledges.** Cash and pledges, priority, source, and grouped rows for giving days or online totals.
- **Team, profiles and access levels.** Invite links for admins, staff, board members and volunteers, limited to the organization's work email domain for staff. Each person fills in a profile (title, team, years of experience, credentials, seniority). Admins approve an access level: Executive (everything, including Leadership), Director (all prospects and team activity), Officer (all prospects) or Associate (own prospects only). Board members and volunteers are free and see only their own prospects. The Team page groups everyone by team.
- **Directory.** Organizations can make their roster public so other subscribers can see who is on each team and open their profiles.
- **Leadership.** For executives: campaign progress, portfolios by gift officer, time spent per person and team, training completion, community participation and CC leadership briefings.
- **Feed.** Tabs for everything, your organization's timeline, sector news (with article pictures) and posts shared by other nonprofits. Anyone can share a link, story or video with every subscriber, and comment under news stories and shared posts.
- **Podcast.** Every subscriber hears The Comprehensive Campaign's own podcast. An organization can request its own studio; once a CC admin turns it on, it records in the browser or uploads files (Vercel Blob) and publishes an RSS feed for Apple Podcasts and Spotify.
- **Publications.** News, donor stories, publications, insights and strategy notes, as drafts or published.
- **Live events.** Streams embedded on the page, with registration and capacity, format (webinar, panel, discussion, workshop, fireside chat, office hours), who it is for, presenters, length, and a discussion board where attendees post and vote on questions, takeaways, ideas and suggestions. CC's own events are shown to every subscriber.
- **Training.** Courses with lessons, optional video, and per-person progress.
- **Community.** Discussion groups shared by every subscribing organization (campaigns, higher education, large nonprofits, small shops, marketing, planned giving, major gifts, annual and digital giving, boards, grants). A new question is posted automatically every day and shown at the top of the Feed.
- **Private groups.** CC admins create groups for a set of organizations (for example Big 12 universities) with their own discussions.
- **CC admin** (`/admin`, super admins only). Every organization and person, time spent by day, section, person and team, feature switches and plan per organization, suspensions, podcast requests, private groups and moderation.
- **Time tracking.** While someone is active, the browser reports once a minute which section they are in; nothing else is recorded.
- **Sector news.** Headlines about nonprofits gathered from public news feeds (RSS) several times a day, sorted by topic. Only the headline, a short excerpt and the link are stored; readers go to the publisher. After every six outside links comes a tip or post of our own (`src/lib/desk.ts`).
- **Public campaign page** at `/c/<address>`: progress, priorities, published news, episodes and public events. Donor names and team updates are never shown.
- **Advancement tiers.** Eight tiers from Support and Operations (1) to Cabinet (8), and functional areas (major gifts, principal gifts, gift planning, CFR, annual giving, alumni relations, advancement services and more), explained at `/roles`. The approved tier decides what each person sees.
- **CRM import and AI strategist** (`/strategy`). Upload a CSV exported from Raiser's Edge NXT, Salesforce NPSP, Bloomerang, DonorPerfect, Virtuous, Neon or a spreadsheet; columns are recognised automatically and re-imports update by CRM ID. Every prospect gets an affinity score (explained point by point), a capacity estimate (screened or from giving), a segment, a suggested ask, the right asker and a next move. A campaign brief is written by Claude when `ANTHROPIC_API_KEY` is set (donor names are replaced by codes before sending), or from the rules otherwise.
- **CC Academy** (`/learn`). 180 lessons in 30 modules (fundamentals through giving vehicles, campaigns, healthcare, education, foundations, annual giving, stewardship, boards, hard conversations, leadership, data and AI, special situations, other sectors, donor psychology and inclusive fundraising, writing and storytelling, events and peer-to-peer, understanding wealth, and fundraising careers), each with takeaways, a video script and a three-question knowledge check; best scores and progress per person. Plus a giving vehicles guide (`/learn/vehicles`, 26 vehicles with when to use and avoid each, who to involve, a scenario and sample words) and a scenario practice bank (`/learn/scenarios`, 240 situations in 17 areas). Loaded from `prisma/academy/*.json`.
- **Donor meeting simulator** (`/simulator`). Build any donor (age, location, giving, past interactions, purpose, personality, objections, difficulty) or pick a ready-made one, then talk by typing or voice. Claude plays the donor and scores the meeting when a key is set; otherwise a built-in practice donor and rubric are used. The built-in donor tracks trust, pushes back on premature or unrealistic asks and ends the meeting if spoken to rudely. With `TAVUS_API_KEY` and `TAVUS_REPLICA_ID` set and the `SIMULATOR_VIDEO` feature on, the donor appears on video (optional `TAVUS_PERSONA_ID`, `TAVUS_MAX_CALL_MINUTES` default 15, `TAVUS_ORG_MINUTES_PER_MONTH` default 300); Tavus posts the transcript back to `/api/tavus` for the debrief.
- **Live calendar and conversations.** Only CC admins schedule live events; every member sees them on a month calendar. Members open to conversations can be asked for a video call (Jitsi room links) on any topic, from learning the field to teaching it.
- **Jobs** (`/jobs`). Advancement and nonprofit openings from the last 31 days, gathered daily from dozens of keyword searches on public job feeds, plus jobs posted by members. Filter by area, seniority, type of nonprofit and state. Set `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` (free developer key from developer.adzuna.com) to add Adzuna search across all kinds of nonprofits; the board refreshes twice a day.
- **Seats.** Plans limit staff seats (Starter: 2). Prices are not shown in the app yet.

## Run it locally

Requires Node 20+ and PostgreSQL.

```bash
cp .env.example .env        # then set DATABASE_URL
npm install
npm run db:migrate          # create or update the tables
npm run db:seed             # optional demo data
npm run dev                 # http://localhost:3000
```

The demo seed prints a login for an owner and a board member.

```bash
npm test                    # campaign math and pricing
npm run lint                # type-check
npm run build               # production build
```

## Deploy

1. Import this repository in Vercel.
2. In the Vercel project, add a Postgres database (Storage tab, for example Neon). It sets `DATABASE_URL` for you; or set it yourself from Supabase or another host.
3. Set `APP_URL` (your site's address) and `BILLING_TEST_MODE` (`true` until Stripe is connected).
4. Connect a Vercel Blob store to the project for podcast recordings (it sets `BLOB_READ_WRITE_TOKEN`).
5. Set `CRON_SECRET` to a long random value. Vercel uses it to call the daily job (`/api/cron/daily`, scheduled in `vercel.json`) that posts the day's question and refreshes Sector news.
6. Optional: set `ANTHROPIC_API_KEY` to turn on the AI strategist and AI donor Practice replies and small jobs use `claude-haiku-5-5`; debriefs, research, the campaign brief and new scenarios use `claude-sonnet-5-5`. Override with `CLAUDE_FAST_MODEL` / `CLAUDE_SMART_MODEL`.
7. Deploy. To load the demo organization, CC's own podcast and events a sample private group and three sample schools on different plans, set `SEED_DEMO=true` for one deploy and then remove it. Add `SUPERADMIN_EMAIL` and `SUPERADMIN_PASSWORD` (12+ characters) to the same deploy to create a CC admin login; remove both afterwards.
8. The `vercel-build` script applies database migrations before each build (`scripts/migrate.mjs`). A database first created with `prisma db push` is marked as already having the initial migration.

To change the database: edit `prisma/schema.prisma`, run `npm run db:migrate:dev -- --name what-changed`, and commit the new folder in `prisma/migrations`.

## Project layout

```
prisma/schema.prisma      database models
prisma/seed.ts            demo data
src/lib/campaign.ts       gift chart, totals and coach insights (pure, tested)
src/lib/plans.ts          plans and seat limits (tested)
src/lib/community.ts      groups and the daily questions
src/lib/wire.ts           news sources, daily job
src/lib/desk.ts           our own tips and posts for Sector news
src/lib/auth.ts           sessions and passwords
src/app/actions.ts        every write, with validation and permission checks
src/app/(app)/            signed-in pages
```

## Roadmap

1. Stripe: donation pages for donors, and subscription billing for plans and extra seats.
2. Email (needs a provider such as Resend and a verified sending domain): invite emails, password reset, receipts and thank-you letters.
3. Donor meeting simulator: an AI donor to practice asks with, scored with feedback (the `SIMULATOR` feature switch is reserved for it).
4. CRM connections: CSV import first, then Raiser's Edge NXT, Salesforce NPSP and Bloomerang sync for the pipeline.
5. AI drafting for news, show notes and thank-you letters.
6. Supporter memberships: monthly giving that unlocks premium streams and episodes.
7. Before launch: rate limiting on login and sign-up, audit log.
