-- Runtime sessions own parent lineage for both conversation and agent children.
DROP INDEX conversation_parent;
ALTER TABLE conversation DROP COLUMN parent_conversation_id;
