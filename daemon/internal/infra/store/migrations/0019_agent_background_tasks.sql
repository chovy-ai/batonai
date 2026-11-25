ALTER TABLE session ADD COLUMN background_tasks INTEGER NOT NULL DEFAULT 0;

CREATE TABLE agent_background_task (
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  native_id  TEXT NOT NULL,
  turn_id    TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  item_id    TEXT NOT NULL,
  description TEXT NOT NULL,
  summary     TEXT NOT NULL,
  status      TEXT NOT NULL CHECK(status IN ('in_progress', 'completed', 'failed', 'cancelled')),
  PRIMARY KEY (session_id, native_id)
);
CREATE INDEX agent_background_task_turn ON agent_background_task(turn_id);
