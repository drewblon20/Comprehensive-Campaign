-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "talkingPoints" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "SimSession" ADD COLUMN     "seat" TEXT NOT NULL DEFAULT 'pro';

