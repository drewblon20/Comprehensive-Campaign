-- AlterTable
ALTER TABLE "SimSession" ADD COLUMN     "partnerId" TEXT;

-- CreateIndex
CREATE INDEX "SimSession_partnerId_idx" ON "SimSession"("partnerId");

-- AddForeignKey
ALTER TABLE "SimSession" ADD CONSTRAINT "SimSession_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

