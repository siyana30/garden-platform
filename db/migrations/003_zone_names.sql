-- Zones move from the first short list to the grouped list.
-- Saved briefs get the closest new name, so nothing is lost. Safe to re-run:
-- once renamed, no row contains an old name.

UPDATE briefs
SET zones_wanted = ARRAY(
  SELECT DISTINCT CASE z
    WHEN 'Patio or seating' THEN 'Main Dining & Lounge Patio'
    WHEN 'Lawn' THEN 'Open Lawn / Activity Turf'
    WHEN 'Vegetable beds' THEN 'Kitchen Vegetable Garden (Potager)'
    WHEN 'Flower beds' THEN 'Pollinator & Perennial Border'
    WHEN 'Play area' THEN 'Pet & Play Zone'
    WHEN 'Pond or water feature' THEN 'Water Feature / Wildlife Pond'
    WHEN 'Fruit trees' THEN 'Orchard & Nut Grove'
    WHEN 'Greenhouse' THEN 'Greenhouse / Polytunnel / Cold Frames'
    ELSE z
  END
  FROM unnest(zones_wanted) AS z
)
WHERE zones_wanted && ARRAY[
  'Patio or seating', 'Lawn', 'Vegetable beds', 'Flower beds',
  'Play area', 'Pond or water feature', 'Fruit trees', 'Greenhouse'
]::text[];
