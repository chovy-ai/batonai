ALTER TABLE conversation ADD COLUMN title_state TEXT NOT NULL DEFAULT ''
  CHECK (title_state IN ('', 'initial', 'manual', 'generated', 'failed'));
