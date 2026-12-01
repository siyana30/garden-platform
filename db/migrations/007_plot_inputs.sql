-- Plot inputs for the style step: soil (1 sandy to 5 clay) and vegetation density
-- (1 open to 5 dense). Null means not answered. Safe to re-run.

ALTER TABLE sites ADD COLUMN IF NOT EXISTS soil_texture smallint;
ALTER TABLE sites ADD COLUMN IF NOT EXISTS vegetation_density smallint;

ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_soil_texture_check;
ALTER TABLE sites ADD CONSTRAINT sites_soil_texture_check CHECK (soil_texture BETWEEN 1 AND 5);

ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_vegetation_density_check;
ALTER TABLE sites ADD CONSTRAINT sites_vegetation_density_check CHECK (vegetation_density BETWEEN 1 AND 5);
