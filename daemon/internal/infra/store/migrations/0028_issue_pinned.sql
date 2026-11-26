ALTER TABLE issue ADD COLUMN pinned_at INTEGER;
CREATE INDEX issue_pinned ON issue (pinned_at) WHERE pinned_at IS NOT NULL;
