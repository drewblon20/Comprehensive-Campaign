CREATE TABLE "StrategistDoc" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'uploading',
    "tavusId" TEXT,
    "fileKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsed" TIMESTAMP(3),
    CONSTRAINT "StrategistDoc_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StrategistDoc_userId_orgId_idx" ON "StrategistDoc"("userId", "orgId");
ALTER TABLE "StrategistDoc" ADD CONSTRAINT "StrategistDoc_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StrategistDoc" ADD CONSTRAINT "StrategistDoc_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
