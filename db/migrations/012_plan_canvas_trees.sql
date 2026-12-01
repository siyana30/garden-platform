-- The plan keeps its canvas size after the base sketch is deleted, and trees store a crown radius in metres.

ALTER TABLE sites ADD COLUMN IF NOT EXISTS plan_canvas_width integer;
ALTER TABLE sites ADD COLUMN IF NOT EXISTS plan_canvas_height integer;
ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_plan_canvas_check;
ALTER TABLE sites ADD CONSTRAINT sites_plan_canvas_check CHECK (
  (plan_canvas_width IS NULL OR plan_canvas_width BETWEEN 1 AND 20000)
  AND (plan_canvas_height IS NULL OR plan_canvas_height BETWEEN 1 AND 20000)
);

ALTER TABLE plan_shapes ADD COLUMN IF NOT EXISTS radius_m double precision;
ALTER TABLE plan_shapes DROP CONSTRAINT IF EXISTS plan_shapes_radius_check;
ALTER TABLE plan_shapes ADD CONSTRAINT plan_shapes_radius_check
  CHECK (radius_m IS NULL OR (radius_m > 0 AND radius_m <= 100));
