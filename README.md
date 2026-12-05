# The Comprehensive Campaign

A fundraising platform for nonprofits running a comprehensive campaign: one goal that combines annual giving, capital, endowment and planned gifts.

## What works today

- **Accounts and organizations.** Sign up creates an organization, its owner and a starter campaign. Passwords are hashed with bcrypt; sessions are random tokens stored hashed in the database, in an httpOnly cookie.
- **Overview.** Total committed against the goal, time elapsed, a gift range chart built from the goal, progress per priority, giving by source, and a rule-based campaign coach.
- **Donor pipeline.** Prospects by stage, ask, priority, relationship owner and last contact; stale relationships are flagged.
- **Gifts and pledges.** Cash and pledges, priority, source, and grouped rows for giving days or online totals.
- **Team.** Invite links for admins, staff, board members and volunteers. Board members and volunteers are free and see only their own prospects.
- **Plans.** Starter ($0, 2 staff seats), Pro ($99, 5 seats, then $15 each), Campaign ($249, 15 seats, then $12 each). Yearly billing gives 2 months free. Until Stripe is connected, plan changes run in test mode and charge nothing.

## Run it locally

Requires Node 20+ and PostgreSQL.

```bash
cp .env.example .env        # then set DATABASE_URL
npm install
npm run db:push             # create the tables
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
4. Deploy. The `vercel-build` script creates or updates the tables before each build. It stops the build instead of deleting data if a schema change would lose data.

## Project layout

```
prisma/schema.prisma      database models
prisma/seed.ts            demo data
src/lib/campaign.ts       gift chart, totals and coach insights (pure, tested)
src/lib/plans.ts          plans and per-seat pricing (tested)
src/lib/auth.ts           sessions and passwords
src/app/actions.ts        every write, with validation and permission checks
src/app/(app)/            signed-in pages
```

## Roadmap

1. Stripe: donation pages for donors, and subscription billing for plans and extra seats.
2. Email: invite emails, gift receipts and thank-you letters.
3. Podcast: episodes, recording in the browser, hosting and RSS, gifts attributed to episodes.
4. News and publications, with AI drafting.
5. Live streaming with a live giving bar (through a video provider such as Mux).
6. Training courses for board and volunteers.
7. Supporter memberships: monthly giving that unlocks premium streams and episodes.
8. Before launch: rate limiting on login and sign-up, password reset, audit log, database migrations instead of `db push`.
