-- A project is a draft until it is completed on the overview step. Existing briefs become drafts.

ALTER TABLE briefs ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft';
ALTER TABLE briefs DROP CONSTRAINT IF EXISTS briefs_status_check;
ALTER TABLE briefs ADD CONSTRAINT briefs_status_check CHECK (status IN ('draft', 'complete'));
ALTER TABLE briefs ADD COLUMN IF NOT EXISTS completed_at timestamptz;
