-- Maintenance tolerance becomes a five-step scale.
-- Safe to re-run: the old constraint is dropped if present, then the new one is added.
-- Existing 'low', 'medium' and 'high' values stay valid.

ALTER TABLE briefs DROP CONSTRAINT IF EXISTS briefs_maintenance_tolerance_check;

ALTER TABLE briefs ADD CONSTRAINT briefs_maintenance_tolerance_check
  CHECK (maintenance_tolerance IN ('very_low', 'low', 'medium', 'high', 'very_high'));
