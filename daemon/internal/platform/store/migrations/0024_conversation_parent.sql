-- Delegated child conversations point at the conversation that created them (9.3.27).
ALTER TABLE conversation ADD COLUMN parent_conversation_id TEXT;
CREATE INDEX conversation_parent ON conversation (parent_conversation_id)
  WHERE parent_conversation_id IS NOT NULL;
