ALTER TABLE agentrun_submission ADD COLUMN context TEXT NOT NULL DEFAULT '';
ALTER TABLE agentrun_queue ADD COLUMN hidden_count INTEGER NOT NULL DEFAULT 0;
UPDATE agentrun_queue SET hidden_count = (SELECT COUNT(*) FROM agentrun_submission s WHERE s.session_id = agentrun_queue.session_id AND s.status = 'queued' AND json_extract(s.item, '$.kind') = 'delegation');
ALTER TABLE session DROP COLUMN running_delegations;
