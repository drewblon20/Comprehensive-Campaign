-- Imported contact reports never moved a donor's last-contact date forward. Catch every donor up once.
UPDATE "Prospect" p SET "lastContact" = x.d
FROM (
  SELECT "prospectId", MAX("date") AS d FROM "ContactReport"
  WHERE "kind" NOT IN ('HANDOFF', 'STRATEGY') AND "date" <= CURRENT_DATE
  GROUP BY "prospectId"
) x
WHERE x."prospectId" = p."id" AND (p."lastContact" IS NULL OR p."lastContact" < x.d);
