-- Plant catalogue for the design step. Species are picked by USDA hardiness zone,
-- summer heat, drought tolerance, soil, sun and moisture, not by native range.
create table plant_species (
  id uuid primary key default gen_random_uuid(),
  scientific_name text not null unique check (length(trim(scientific_name)) > 0),
  common_name text not null default '',
  family text,
  kind text not null check (kind in ('tree', 'shrub', 'perennial', 'grass', 'groundcover', 'climber', 'bulb')),
  -- The coldest USDA zone the plant survives (1 is coldest, 13 is warmest).
  hardy_zone smallint not null check (hardy_zone between 1 and 13),
  -- American Horticultural Society heat zone: the hottest summers the plant tolerates (1 is coolest).
  heat_zone smallint check (heat_zone between 1 and 12),
  height_m numeric(5, 2) check (height_m > 0 and height_m <= 60),
  spread_m numeric(5, 2) check (spread_m > 0 and spread_m <= 60),
  sun text not null check (sun in ('full', 'part', 'shade')),
  moisture text not null check (moisture in ('dry', 'medium', 'wet')),
  drought_tolerant boolean not null default false,
  flower_colour text not null default '',
  foliage_colour text not null default '',
  -- Where the data came from, and whether a person has checked the record.
  source text not null default '',
  source_id text not null default '',
  licence text not null default '',
  reviewed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plant_species_hardy_zone_idx on plant_species (hardy_zone);
create index plant_species_kind_idx on plant_species (kind);
