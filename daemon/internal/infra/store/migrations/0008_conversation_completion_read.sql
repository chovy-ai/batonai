ALTER TABLE conversation ADD COLUMN completed_turn_id TEXT;
ALTER TABLE conversation ADD COLUMN completion_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE conversation ADD COLUMN read_completion_seq INTEGER NOT NULL DEFAULT 0;

UPDATE conversation SET (completed_turn_id, completion_seq, read_completion_seq) = (
  SELECT e.turn_id, e.seq, e.seq
  FROM event e JOIN turn t ON t.id = e.turn_id
  WHERE e.session_id = conversation.session_id AND e.type = 'turn.completed' AND t.status = 'completed'
  ORDER BY e.seq DESC LIMIT 1
)
WHERE EXISTS (
  SELECT 1 FROM event e JOIN turn t ON t.id = e.turn_id
  WHERE e.session_id = conversation.session_id AND e.type = 'turn.completed' AND t.status = 'completed'
);
