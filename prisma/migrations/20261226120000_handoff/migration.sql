-- Keep the officer's name on every contact report, and a handoff brief on each donor.
ALTER TABLE "ContactReport" ADD COLUMN "authorName" TEXT NOT NULL DEFAULT '';
UPDATE "ContactReport" r SET "authorName" = COALESCE(u."name", '') FROM "User" u WHERE u."id" = r."authorId";
ALTER TABLE "Prospect" ADD COLUMN "brief" JSONB;
ALTER TABLE "Prospect" ADD COLUMN "briefAt" TIMESTAMP(3);
