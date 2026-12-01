-- The site plan: a base sketch with a calibrated scale, and the shapes drawn on it
-- (boundary, buildings, patios, trees and so on). Coordinates are in pixels of the base image.

ALTER TABLE sites ADD COLUMN IF NOT EXISTS plan_base_file_id uuid REFERENCES site_files(id) ON DELETE SET NULL;
ALTER TABLE sites ADD COLUMN IF NOT EXISTS plan_metres_per_pixel double precision;
ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_plan_scale_check;
ALTER TABLE sites ADD CONSTRAINT sites_plan_scale_check
  CHECK (plan_metres_per_pixel IS NULL OR plan_metres_per_pixel > 0);

CREATE TABLE IF NOT EXISTS plan_shapes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id   uuid NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('boundary', 'building', 'patio', 'garage', 'tree', 'bed', 'other')),
  label      text NOT NULL DEFAULT '',
  points     jsonb NOT NULL,
  position   integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS plan_shapes_brief_idx ON plan_shapes (brief_id, position);
