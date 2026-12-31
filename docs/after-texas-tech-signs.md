# To do once Texas Tech signs

Remind Andrew of these when the Texas Tech agreement is signed.

## Salesforce sync: once a day at 2am Central (decided, on hold until signing)

- Today, managers can press "Sync now" whenever they like, and a nightly sync runs at 08:00 UTC (2am CST / 3am CDT).
- The change: no syncing during the day. Changes from one day show up in CC by about 2am Central the next day, so a meeting logged in Salesforce today appears at the start of the next day. This applies both ways: contact reports and asks written back to Salesforce go out at the same time.
- Keep "Sync now" only for the first import and for after the synced list is changed.
- 2am all year: crons at 07:00 and 08:00 UTC; run only once it is past 2am in America/Chicago and there has been no sync since.
- Cost note: a sync doesn't cost money. It uses Salesforce's daily API allowance for the university, which is shared and generous (a quick sync uses a handful of calls). Going over the allowance gets calls refused until the next day, not billed. The Vercel Hobby plan isn't for commercial use, so move to Pro before a paid contract.
