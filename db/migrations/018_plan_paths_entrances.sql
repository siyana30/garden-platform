-- Entrance markers and paths, and the height and light of obstacles (for the sun calculation later).
ALTER TABLE plan_shapes DROP CONSTRAINT IF EXISTS plan_shapes_kind_check;
ALTER TABLE plan_shapes ADD CONSTRAINT plan_shapes_kind_check
  CHECK (kind IN ('boundary', 'building', 'patio', 'garage', 'tree', 'bed', 'other', 'path', 'entrance'));

ALTER TABLE plan_shapes ADD COLUMN IF NOT EXISTS height_m double precision;
ALTER TABLE plan_shapes ADD CONSTRAINT plan_shapes_height_check
  CHECK (height_m IS NULL OR (height_m > 0 AND height_m <= 100));

ALTER TABLE plan_shapes ADD COLUMN IF NOT EXISTS light text;
ALTER TABLE plan_shapes ADD CONSTRAINT plan_shapes_light_check
  CHECK (light IN ('solid', 'open', 'canopy'));

ALTER TABLE plan_shapes ADD COLUMN IF NOT EXISTS width_m double precision;
ALTER TABLE plan_shapes ADD CONSTRAINT plan_shapes_width_check
  CHECK (width_m IS NULL OR (width_m > 0 AND width_m <= 10));
