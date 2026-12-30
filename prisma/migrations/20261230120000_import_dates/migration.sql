-- When a donor last came in from a CRM import, and when a contact report was last sent back.
ALTER TABLE "Prospect" ADD COLUMN "importedAt" TIMESTAMP(3);
ALTER TABLE "ContactReport" ADD COLUMN "exportedAt" TIMESTAMP(3);
-- Donors already imported: use when they were first imported as a best estimate.
UPDATE "Prospect" SET "importedAt" = "createdAt" WHERE "crm" <> '';
