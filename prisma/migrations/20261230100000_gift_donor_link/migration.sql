-- Link each gift to its donor (by CRM ID, else exact name).
ALTER TABLE "Gift" ADD COLUMN "prospectId" TEXT;
ALTER TABLE "Gift" ADD COLUMN "crmDonorId" TEXT NOT NULL DEFAULT '';
CREATE INDEX "Gift_prospectId_idx" ON "Gift"("prospectId");
ALTER TABLE "Gift" ADD CONSTRAINT "Gift_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Backfill: gifts whose donor name matches exactly one prospect in the same campaign.
UPDATE "Gift" g SET "prospectId" = m.id FROM (
  SELECT p."campaignId", lower(trim(p.name)) AS n, min(p.id) AS id FROM "Prospect" p GROUP BY 1, 2 HAVING count(*) = 1
) m WHERE g."prospectId" IS NULL AND g."campaignId" = m."campaignId" AND lower(trim(g."donorName")) = m.n;
