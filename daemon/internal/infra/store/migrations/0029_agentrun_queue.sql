CREATE TABLE agentrun_queue (
 session_id TEXT PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL DEFAULT 0,
 paused INTEGER NOT NULL DEFAULT 0,
 error_code INTEGER, error_msg TEXT,
 queued_count INTEGER NOT NULL DEFAULT 0,
 priority_target TEXT, priority_turn TEXT,
 priority_ready INTEGER NOT NULL DEFAULT 0,
 priority_resume INTEGER NOT NULL DEFAULT 0
);
INSERT INTO agentrun_queue (session_id, revision)
SELECT s.id, c.queue_revision FROM conversation c
JOIN session s ON s.owner_kind = 'agentconversation' AND s.owner_id = c.id
WHERE c.queue_revision > 0;
DROP TABLE submission;
CREATE TABLE agentrun_submission (
 id TEXT PRIMARY KEY,
 session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
 position INTEGER NOT NULL, item TEXT NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('queued','attached','removed')),
 message_id TEXT, client_request_id TEXT, request_fingerprint TEXT,
 created_at INTEGER NOT NULL
);
CREATE INDEX agentrun_submission_queue ON agentrun_submission (session_id, position);
CREATE UNIQUE INDEX agentrun_submission_request ON agentrun_submission (session_id, client_request_id) WHERE client_request_id IS NOT NULL;
UPDATE conversation SET queue_count = 0;
ALTER TABLE conversation DROP COLUMN queue_revision;
ALTER TABLE conversation DROP COLUMN queue_paused;
ALTER TABLE conversation DROP COLUMN queue_error_code;
ALTER TABLE conversation DROP COLUMN queue_error_msg;
ALTER TABLE conversation DROP COLUMN queue_priority_target;
ALTER TABLE conversation DROP COLUMN queue_priority_turn;
ALTER TABLE conversation DROP COLUMN queue_priority_ready;
ALTER TABLE conversation DROP COLUMN queue_priority_resume;
DELETE FROM file_ref WHERE owner_kind = 'agentconversation';
