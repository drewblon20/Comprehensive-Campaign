-- New organizations start on the Training package. Existing organizations keep their features.
ALTER TABLE "Organization" ALTER COLUMN "features" SET DEFAULT ARRAY['ACADEMY', 'SIMULATOR', 'TRAINING', 'LIVE', 'COMMUNITY', 'LEADERSHIP']::TEXT[];
