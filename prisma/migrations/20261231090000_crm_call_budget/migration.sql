-- Daily call budget for live CRM connections, and weekly relationship refresh.
ALTER TABLE "CrmConnection" ADD COLUMN "callsDay" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CrmConnection" ADD COLUMN "callsToday" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CrmConnection" ADD COLUMN "relationshipsAt" TIMESTAMP(3);
