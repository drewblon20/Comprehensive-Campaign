-- Cold-call practice: a practice session can be a phone call or a voicemail drill.
ALTER TABLE "SimSession" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'meeting';
CREATE INDEX "SimSession_orgId_mode_createdAt_idx" ON "SimSession"("orgId", "mode", "createdAt");
