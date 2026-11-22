ALTER TABLE conversation ADD COLUMN queue_priority_target TEXT;
ALTER TABLE conversation ADD COLUMN queue_priority_turn TEXT;
ALTER TABLE conversation ADD COLUMN queue_priority_ready INTEGER NOT NULL DEFAULT 0;
ALTER TABLE conversation ADD COLUMN queue_priority_resume INTEGER NOT NULL DEFAULT 0;
