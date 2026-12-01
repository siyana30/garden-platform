-- Total garden area in square metres, entered on the site step. Null means not given yet.

ALTER TABLE sites ADD COLUMN IF NOT EXISTS garden_area_m2 integer;
ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_garden_area_check;
ALTER TABLE sites ADD CONSTRAINT sites_garden_area_check CHECK (garden_area_m2 BETWEEN 1 AND 1000000);
