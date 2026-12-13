-- AlterTable
ALTER TABLE "VideoTraining" ADD COLUMN     "academyNo" INTEGER,
ADD COLUMN     "captions" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "chapters" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "VideoTraining_academyNo_key" ON "VideoTraining"("academyNo");

