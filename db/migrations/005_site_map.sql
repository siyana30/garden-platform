-- Step 2, site map: one site per brief, plus uploaded sketches and cadastral maps.
-- Safe to re-run.

CREATE TABLE IF NOT EXISTS sites (
  brief_id     uuid PRIMARY KEY REFERENCES briefs(id) ON DELETE CASCADE,
  place_name   text NOT NULL DEFAULT '',
  country      text NOT NULL DEFAULT '',
  latitude     double precision CHECK (latitude BETWEEN -90 AND 90),
  longitude    double precision CHECK (longitude BETWEEN -180 AND 180),
  elevation_m  double precision,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_files (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id    uuid NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('sketch', 'cadastral', 'other')),
  file_name   text NOT NULL,
  mime_type   text NOT NULL,
  size_bytes  integer NOT NULL CHECK (size_bytes > 0),
  content     bytea NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_files_brief_idx ON site_files (brief_id, created_at);
