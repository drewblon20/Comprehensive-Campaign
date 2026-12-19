ALTER TABLE "Organization" ADD COLUMN "contentOn" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Organization" ADD COLUMN "contentOff" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Membership" ADD COLUMN "audience" TEXT NOT NULL DEFAULT 'OFFICER';
CREATE TABLE "SignInFailure" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SignInFailure_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SignInFailure_key_createdAt_idx" ON "SignInFailure"("key", "createdAt");
ALTER TABLE "Invite" ADD COLUMN "audience" TEXT NOT NULL DEFAULT 'OFFICER';
