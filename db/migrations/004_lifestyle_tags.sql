-- Lifestyle gets suggestion tags next to the free-text note.
-- Existing briefs get an empty list. Safe to re-run.

ALTER TABLE briefs ADD COLUMN IF NOT EXISTS lifestyle_tags text[] NOT NULL DEFAULT '{}';
