-- Follow-up reminders on prospects
ALTER TABLE "Prospect" ADD COLUMN "followUpNote" TEXT NOT NULL DEFAULT '',
ADD COLUMN "followUpOn" DATE;

ALTER TABLE "User" ADD COLUMN "notifyFollowUp" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX "Prospect_ownerId_followUpOn_idx" ON "Prospect"("ownerId", "followUpOn");
