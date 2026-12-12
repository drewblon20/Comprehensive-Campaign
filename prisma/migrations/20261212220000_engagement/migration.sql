-- Giving opportunities and invitation tracking
-- AlterTable
ALTER TABLE "Opportunity" ADD COLUMN     "amount" DECIMAL(14,2),
ADD COLUMN     "priorityId" TEXT;

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "prospectId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INVITED',
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Invitation_prospectId_idx" ON "Invitation"("prospectId");

-- CreateIndex
CREATE INDEX "Invitation_opportunityId_idx" ON "Invitation"("opportunityId");

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

