-- CreateEnum
CREATE TYPE "AskStatus" AS ENUM ('PLANNED', 'PRESENTED', 'ACCEPTED', 'DECLINED', 'DEFERRED');

-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "stewardMin" DECIMAL(14,2) NOT NULL DEFAULT 1000,
ADD COLUMN     "stewardPlan" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "Ask" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "prospectId" TEXT NOT NULL,
    "priorityId" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT '',
    "vehicle" TEXT NOT NULL DEFAULT '',
    "status" "AskStatus" NOT NULL DEFAULT 'PLANNED',
    "presentedOn" DATE,
    "decisionBy" DATE,
    "decidedOn" DATE,
    "committed" DECIMAL(14,2),
    "objections" TEXT NOT NULL DEFAULT '',
    "nextStep" TEXT NOT NULL DEFAULT '',
    "outcomeNote" TEXT NOT NULL DEFAULT '',
    "solicitorId" TEXT,
    "solicitorName" TEXT NOT NULL DEFAULT '',
    "externalId" TEXT,
    "crm" TEXT NOT NULL DEFAULT '',
    "crmStage" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AskEvent" (
    "id" TEXT NOT NULL,
    "askId" TEXT NOT NULL,
    "from" "AskStatus",
    "to" "AskStatus" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "userName" TEXT NOT NULL DEFAULT '',
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AskEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StewardTask" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "prospectId" TEXT NOT NULL,
    "giftId" TEXT,
    "title" TEXT NOT NULL,
    "dueOn" DATE NOT NULL,
    "doneOn" DATE,
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    "ownerId" TEXT,
    "doneByName" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StewardTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignScenario" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "inputs" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "createdById" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignScenario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Ask_campaignId_status_idx" ON "Ask"("campaignId", "status");

-- CreateIndex
CREATE INDEX "Ask_solicitorId_idx" ON "Ask"("solicitorId");

-- CreateIndex
CREATE UNIQUE INDEX "Ask_prospectId_externalId_key" ON "Ask"("prospectId", "externalId");

-- CreateIndex
CREATE INDEX "AskEvent_askId_at_idx" ON "AskEvent"("askId", "at");

-- CreateIndex
CREATE INDEX "StewardTask_campaignId_doneOn_dueOn_idx" ON "StewardTask"("campaignId", "doneOn", "dueOn");

-- CreateIndex
CREATE INDEX "StewardTask_ownerId_idx" ON "StewardTask"("ownerId");

-- CreateIndex
CREATE INDEX "StewardTask_prospectId_idx" ON "StewardTask"("prospectId");

-- CreateIndex
CREATE UNIQUE INDEX "StewardTask_giftId_title_key" ON "StewardTask"("giftId", "title");

-- CreateIndex
CREATE INDEX "CampaignScenario_campaignId_createdAt_idx" ON "CampaignScenario"("campaignId", "createdAt");

-- AddForeignKey
ALTER TABLE "Ask" ADD CONSTRAINT "Ask_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ask" ADD CONSTRAINT "Ask_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ask" ADD CONSTRAINT "Ask_priorityId_fkey" FOREIGN KEY ("priorityId") REFERENCES "Priority"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AskEvent" ADD CONSTRAINT "AskEvent_askId_fkey" FOREIGN KEY ("askId") REFERENCES "Ask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StewardTask" ADD CONSTRAINT "StewardTask_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StewardTask" ADD CONSTRAINT "StewardTask_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StewardTask" ADD CONSTRAINT "StewardTask_giftId_fkey" FOREIGN KEY ("giftId") REFERENCES "Gift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignScenario" ADD CONSTRAINT "CampaignScenario_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

