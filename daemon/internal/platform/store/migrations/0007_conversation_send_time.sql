ALTER TABLE conversation ADD COLUMN last_turn_sent_at INTEGER;

UPDATE conversation SET last_turn_sent_at = (
  SELECT m.created_at
  FROM turn t
  JOIN message m ON m.turn_id = t.id AND m.session_id = t.session_id
  WHERE t.session_id = conversation.session_id AND m.role = 'user' AND m.steered = 0
  ORDER BY t.seq DESC, m.created_at, m.id
  LIMIT 1
);
