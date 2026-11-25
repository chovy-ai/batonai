ALTER TABLE conversation ADD COLUMN side_source_id TEXT;
ALTER TABLE conversation ADD COLUMN side_source_turn_id TEXT;
ALTER TABLE conversation ADD COLUMN side_quote TEXT;
ALTER TABLE conversation ADD COLUMN side_context TEXT;

CREATE INDEX conversation_side_source ON conversation (side_source_id) WHERE side_source_id IS NOT NULL;
