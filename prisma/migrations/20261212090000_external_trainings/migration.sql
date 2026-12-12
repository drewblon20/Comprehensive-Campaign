-- CreateEnum
CREATE TYPE "TrainingStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "TrainingSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastCheckedAt" TIMESTAMP(3),
    "lastFound" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalTraining" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER,
    "url" TEXT NOT NULL,
    "free" BOOLEAN,
    "area" TEXT NOT NULL DEFAULT '',
    "status" "TrainingStatus" NOT NULL DEFAULT 'PENDING',
    "foundAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "sourceId" TEXT,

    CONSTRAINT "ExternalTraining_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrainingSource_url_key" ON "TrainingSource"("url");

-- CreateIndex
CREATE INDEX "ExternalTraining_status_startsAt_idx" ON "ExternalTraining"("status", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalTraining_url_startsAt_key" ON "ExternalTraining"("url", "startsAt");

-- AddForeignKey
ALTER TABLE "ExternalTraining" ADD CONSTRAINT "ExternalTraining_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "TrainingSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

