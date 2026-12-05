# The Comprehensive Campaign

A fundraising platform for nonprofits running a comprehensive campaign: one goal that combines annual giving, capital, endowment and planned gifts.

## What works today

- **Accounts and organizations.** Sign up creates an organization, its owner and a starter campaign. Passwords are hashed with bcrypt; sessions are random tokens stored hashed in the database, in an httpOnly cookie.
- **Overview.** Total committed against the goal, time elapsed, a gift range chart built from the goal, progress per priority, giving by source, and a rule-based campaign coach.
- **Donor pipeline.** Prospects by stage, ask, priority, relationship owner and last contact; stale relationships are flagged.
- **Gifts and pledges.** Cash and pledges, priority, source, and grouped rows for giving days or online totals.
- **Team.** Invite links for admins, staff, board members and volunteers. Board members and volunteers are free and see only their own prospects.
- **Feed.** One timeline of news, episodes, live events, new gifts (staff only), new members and quick team updates.
- **Podcast.** Episodes with guest, ask and priority; record in the browser or upload a file (stored in Vercel Blob); publish to the public page and an RSS feed for Apple Podcasts and Spotify.
- **News and publications.** News, donor stories, publications, insights and strategy notes, as drafts or published.
- **Live events.** YouTube or Vimeo streams embedded on the page with a live giving bar; public or team-only.
- **Training.** Courses with lessons, optional video, and per-person progress.
- **Community.** Discussion groups shared by every subscribing organization (campaigns, higher education, large nonprofits, small shops, marketing, planned giving, major gifts, annual and digital giving, boards, grants). A new question is posted automatically every day and shown at the top of the Feed.
- **Sector news.** Headlines about nonprofits gathered from public news feeds (RSS) several times a day, sorted by topic. Only the headline, a short excerpt and the link are stored; readers go to the publisher. After every six outside links comes a tip or post of our own (`src/lib/desk.ts`).
- **Public campaign page** at `/c/<address>`: progress, priorities, published news, episodes and public events. Donor names and team updates are never shown.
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
6. Deploy. The `vercel-build` script applies database migrations before each build (`scripts/migrate.mjs`). A database first created with `prisma db push` is marked as already having the initial migration.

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
2. Email: invite emails, gift receipts and thank-you letters.
3. AI drafting for news, show notes and thank-you letters.
4. Supporter memberships: monthly giving that unlocks premium streams and episodes.
5. Before launch: rate limiting on login and sign-up, password reset, audit log, database migrations instead of `db push`.
