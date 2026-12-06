-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "caseStatement" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "giveUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "siteHidden" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "SiteView" (
    "orgId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SiteView_pkey" PRIMARY KEY ("orgId","day")
);

-- AddForeignKey
ALTER TABLE "SiteView" ADD CONSTRAINT "SiteView_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

