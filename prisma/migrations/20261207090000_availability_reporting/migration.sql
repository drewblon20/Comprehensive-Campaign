ALTER TABLE "User" ADD COLUMN "talkMinTier" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "User" ADD COLUMN "talkMaxTier" INTEGER NOT NULL DEFAULT 8;
ALTER TABLE "Membership" ADD COLUMN "reportsToId" TEXT;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_reportsToId_fkey" FOREIGN KEY ("reportsToId") REFERENCES "Membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Membership_reportsToId_idx" ON "Membership"("reportsToId");
ALTER TABLE "SimSession" ADD COLUMN "videoId" TEXT;
ALTER TABLE "SimSession" ADD COLUMN "videoUrl" TEXT;
ALTER TABLE "SimSession" ADD COLUMN "videoStart" TIMESTAMP(3);
ALTER TABLE "SimSession" ADD COLUMN "videoEnd" TIMESTAMP(3);
