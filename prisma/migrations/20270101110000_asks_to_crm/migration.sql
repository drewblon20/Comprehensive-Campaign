-- AlterTable
ALTER TABLE "Ask" ADD COLUMN     "sendError" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sendPending" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CrmConnection" ADD COLUMN     "asksWriteBack" BOOLEAN NOT NULL DEFAULT false;

