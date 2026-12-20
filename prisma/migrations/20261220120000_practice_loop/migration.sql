-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "ssoOrgId" TEXT,
ADD COLUMN     "trainingStart" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SimSession" ADD COLUMN     "focus" TEXT,
ADD COLUMN     "fromVideo" INTEGER;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "startDone" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "VideoCheck" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "academyNo" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimReview" (
    "id" TEXT NOT NULL,
    "simId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VideoCheck_userId_academyNo_key" ON "VideoCheck"("userId", "academyNo");

-- CreateIndex
CREATE UNIQUE INDEX "SimReview_simId_reviewerId_key" ON "SimReview"("simId", "reviewerId");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_ssoOrgId_key" ON "Organization"("ssoOrgId");

-- AddForeignKey
ALTER TABLE "VideoCheck" ADD CONSTRAINT "VideoCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimReview" ADD CONSTRAINT "SimReview_simId_fkey" FOREIGN KEY ("simId") REFERENCES "SimSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimReview" ADD CONSTRAINT "SimReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SimSession" ADD COLUMN "reviewAsked" TIMESTAMP(3);
