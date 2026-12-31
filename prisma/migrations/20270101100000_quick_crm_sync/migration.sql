-- AlterTable
ALTER TABLE "CrmConnection" ADD COLUMN     "fullSyncAt" TIMESTAMP(3),
ADD COLUMN     "syncedFrom" TIMESTAMP(3),
ADD COLUMN     "syncedListId" TEXT NOT NULL DEFAULT '';
