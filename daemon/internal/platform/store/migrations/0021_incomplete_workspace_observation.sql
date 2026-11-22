CREATE INDEX event_incomplete_changes ON event(session_id)
WHERE type = 'item.completed' AND final = 1 AND json_extract(payload, '$.changes_incomplete') = 1;
