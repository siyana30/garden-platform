-- Direction of north on the plan: degrees clockwise from the top of the sketch. Null means not set.
ALTER TABLE sites ADD COLUMN IF NOT EXISTS plan_north_deg double precision;
ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_plan_north_check;
ALTER TABLE sites ADD CONSTRAINT sites_plan_north_check
  CHECK (plan_north_deg IS NULL OR (plan_north_deg >= 0 AND plan_north_deg < 360));
