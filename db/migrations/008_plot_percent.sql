-- Plot scales become percentages (0 to 100) from sliders. Old 1 to 5 steps map to 0, 25, 50, 75, 100.
-- Null still means "not sure".

ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_soil_texture_check;
ALTER TABLE sites DROP CONSTRAINT IF EXISTS sites_vegetation_density_check;

UPDATE sites SET soil_texture = (soil_texture - 1) * 25 WHERE soil_texture IS NOT NULL;
UPDATE sites SET vegetation_density = (vegetation_density - 1) * 25 WHERE vegetation_density IS NOT NULL;

ALTER TABLE sites ADD CONSTRAINT sites_soil_texture_check CHECK (soil_texture BETWEEN 0 AND 100);
ALTER TABLE sites ADD CONSTRAINT sites_vegetation_density_check CHECK (vegetation_density BETWEEN 0 AND 100);
