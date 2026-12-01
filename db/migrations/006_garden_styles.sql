-- Step 3, garden styles: the styles a designer chooses for a brief (up to five).
-- Safe to re-run.

CREATE TABLE IF NOT EXISTS brief_styles (
  brief_id    uuid NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  style       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brief_id, style)
);
