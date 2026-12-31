-- AlterTable
ALTER TABLE "ContactReport" ADD COLUMN     "pushError" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "pushedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CrmConnection" ADD COLUMN     "deleteTasks" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "fieldMap" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "writeBackSince" TIMESTAMP(3);

