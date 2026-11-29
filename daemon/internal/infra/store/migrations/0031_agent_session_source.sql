ALTER TABLE agent_session ADD COLUMN source TEXT NOT NULL DEFAULT 'im' CHECK (source IN ('chat', 'delegation', 'im'));
