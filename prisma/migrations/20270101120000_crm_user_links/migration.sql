-- AlterTable
ALTER TABLE "CrmConnection" ADD COLUMN     "assignOwners" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Prospect" ADD COLUMN     "crmOwnerId" TEXT;

-- CreateTable
CREATE TABLE "CrmUserLink" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "crmUserId" TEXT NOT NULL,
    "crmName" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmUserLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CrmUserLink_orgId_provider_crmUserId_key" ON "CrmUserLink"("orgId", "provider", "crmUserId");

-- AddForeignKey
ALTER TABLE "CrmUserLink" ADD CONSTRAINT "CrmUserLink_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmUserLink" ADD CONSTRAINT "CrmUserLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

