-- CreateEnum
CREATE TYPE "MeetingStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELED');

-- AlterTable
ALTER TABLE "Invite" ADD COLUMN     "tier" INTEGER NOT NULL DEFAULT 3;
UPDATE "Invite" SET "tier" = CASE "level" WHEN 'EXECUTIVE' THEN 8 WHEN 'DIRECTOR' THEN 5 WHEN 'OFFICER' THEN 3 ELSE 2 END;

-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN     "minutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "questions" JSONB,
ADD COLUMN     "script" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "takeaways" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "LessonCompletion" ADD COLUMN     "score" INTEGER,
ADD COLUMN     "total" INTEGER;

-- AlterTable: the 8-tier advancement hierarchy replaces the 4 access levels.
ALTER TABLE "Membership" ADD COLUMN     "seniorityTier" INTEGER,
ADD COLUMN     "tier" INTEGER NOT NULL DEFAULT 3;
UPDATE "Membership" SET "tier" = CASE "level" WHEN 'EXECUTIVE' THEN 8 WHEN 'DIRECTOR' THEN 5 WHEN 'OFFICER' THEN 3 ELSE 2 END;
UPDATE "Membership" SET "seniorityTier" = CASE "seniority" WHEN 'EXECUTIVE' THEN 8 WHEN 'DIRECTOR' THEN 5 WHEN 'OFFICER' THEN 3 WHEN 'ASSOCIATE' THEN 2 END WHERE "seniority" IS NOT NULL;
ALTER TABLE "Membership" DROP COLUMN "seniority";

-- AlterTable
ALTER TABLE "Prospect" ADD COLUMN     "age" INTEGER,
ADD COLUMN     "alumni" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "boardOrCommittee" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "capacity" DECIMAL(14,2),
ADD COLUMN     "crm" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "eventsAttended" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "firstGiftYear" INTEGER,
ADD COLUMN     "giftYears" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "largestGift" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "lastGiftDate" DATE,
ADD COLUMN     "lifetimeGiving" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "location" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "volunteer" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "openToTalk" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "talkTopics" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Meeting" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "proposed" TEXT NOT NULL DEFAULT '',
    "status" "MeetingStatus" NOT NULL DEFAULT 'PENDING',
    "scheduledAt" TIMESTAMP(3),
    "minutes" INTEGER NOT NULL DEFAULT 30,
    "openToAll" BOOLEAN NOT NULL DEFAULT false,
    "roomUrl" TEXT NOT NULL DEFAULT '',
    "reply" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requesterId" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimSession" (
    "id" TEXT NOT NULL,
    "persona" JSONB NOT NULL,
    "transcript" JSONB NOT NULL DEFAULT '[]',
    "engine" TEXT NOT NULL DEFAULT 'practice',
    "score" INTEGER,
    "feedback" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,

    CONSTRAINT "SimSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "employer" TEXT NOT NULL DEFAULT '',
    "location" TEXT NOT NULL DEFAULT '',
    "area" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL,
    "postedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Meeting_hostId_status_idx" ON "Meeting"("hostId", "status");

-- CreateIndex
CREATE INDEX "Meeting_requesterId_idx" ON "Meeting"("requesterId");

-- CreateIndex
CREATE INDEX "Meeting_openToAll_scheduledAt_idx" ON "Meeting"("openToAll", "scheduledAt");

-- CreateIndex
CREATE INDEX "SimSession_userId_createdAt_idx" ON "SimSession"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SimSession_orgId_idx" ON "SimSession"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "Job_url_key" ON "Job"("url");

-- CreateIndex
CREATE INDEX "Job_postedAt_idx" ON "Job"("postedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_campaignId_externalId_key" ON "Prospect"("campaignId", "externalId");

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimSession" ADD CONSTRAINT "SimSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimSession" ADD CONSTRAINT "SimSession_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- New features: the Academy and Jobs are on for everyone; the strategist and simulator are add-ons.
ALTER TABLE "Organization" ALTER COLUMN "features" SET DEFAULT ARRAY['PIPELINE', 'GIFTS', 'LIVE', 'ACADEMY', 'TRAINING', 'NEWS', 'COMMUNITY', 'LEADERSHIP', 'JOBS']::TEXT[];
UPDATE "Organization" SET "features" = array_append("features", 'ACADEMY') WHERE NOT ('ACADEMY' = ANY("features"));
UPDATE "Organization" SET "features" = array_append("features", 'JOBS') WHERE NOT ('JOBS' = ANY("features"));
UPDATE "Organization" SET "features" = array_append("features", 'LIVE') WHERE NOT ('LIVE' = ANY("features"));
-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "postedById" TEXT,
ADD COLUMN     "summary" TEXT NOT NULL DEFAULT '';


-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN "strategyBrief" JSONB,
ADD COLUMN "strategyAt" TIMESTAMP(3);
