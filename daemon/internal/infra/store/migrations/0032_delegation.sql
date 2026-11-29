CREATE TABLE delegation_task (
  child_session_id  TEXT PRIMARY KEY,   -- 子会话的会话 ID，也是子任务 ID
  parent_session_id TEXT NOT NULL,      -- 主会话的会话 ID
  target_kind       TEXT NOT NULL CHECK (target_kind IN ('provider', 'agent')),
  target_id         TEXT NOT NULL,      -- provider 名或智能体 ID
  title             TEXT NOT NULL,
  created_at        INTEGER NOT NULL
);
CREATE INDEX delegation_task_parent ON delegation_task (parent_session_id, created_at);

-- 主会话给子任务发的每一条消息一行
CREATE TABLE delegation_round (
  child_session_id   TEXT NOT NULL REFERENCES delegation_task(child_session_id) ON DELETE CASCADE,
  round              INTEGER NOT NULL,  -- 从 1 开始
  submission_id      TEXT NOT NULL,     -- 主会话这条消息在子会话里的排队记录，写入后不变
  turn_id            TEXT,              -- 当前跟踪的那一轮：这条消息开出的一轮，接续后是接续消息开出的一轮；还没开始时为空
  status             TEXT NOT NULL CHECK (status IN
                       ('queued', 'running', 'completed', 'failed', 'interrupted', 'cancelled')),
  continued          INTEGER NOT NULL DEFAULT 0,  -- 重启后已经自动接续过一次
  continue_submission_id TEXT,          -- 自动接续时发的那条系统消息；没接续过为空
  wake_submission_id TEXT,              -- 带着这一轮结果的那条唤醒
  reported_at        INTEGER,           -- 唤醒真正发给主会话的时间；为空表示还没报告
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  PRIMARY KEY (child_session_id, round)
);
CREATE INDEX delegation_round_open ON delegation_round (status) WHERE status IN ('queued', 'running');
CREATE INDEX delegation_round_submission ON delegation_round (submission_id);
CREATE INDEX delegation_round_continue ON delegation_round (continue_submission_id) WHERE continue_submission_id IS NOT NULL;
CREATE INDEX delegation_round_wake ON delegation_round (wake_submission_id) WHERE wake_submission_id IS NOT NULL;

-- worker 的提问给了谁（阶段 3）
CREATE TABLE delegation_question (
  child_session_id TEXT NOT NULL REFERENCES delegation_task(child_session_id) ON DELETE CASCADE,
  interaction_id   TEXT NOT NULL,
  route            TEXT NOT NULL CHECK (route IN ('parent', 'user')),
  reason           TEXT NOT NULL DEFAULT '',  -- 给用户的原因：parent_busy / queue_paused / archived / secret / handed_over / no_answer
  submission_id    TEXT,                      -- 发给主会话的那条提问消息
  parent_turn_id   TEXT,                      -- 那条提问消息在主会话里开出的一轮；还没开出时为空
  note             TEXT NOT NULL DEFAULT '',  -- 主会话转交时附的说明
  answered_by      TEXT CHECK (answered_by IN ('parent', 'user')),
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  PRIMARY KEY (child_session_id, interaction_id)
);

-- “本会话所有子任务同类都允许”的授权（阶段 3）
CREATE TABLE delegation_grant (
  parent_session_id TEXT NOT NULL,
  action            TEXT NOT NULL CHECK (action IN ('command', 'file_change', 'tool')),
  pattern           TEXT NOT NULL DEFAULT '',  -- command：程序名加子命令；tool：工具名；file_change：空
  created_at        INTEGER NOT NULL,
  PRIMARY KEY (parent_session_id, action, pattern)
);

-- 按上面的授权自动放行的请求，一条一行（阶段 3）
CREATE TABLE delegation_grant_use (
  child_session_id TEXT NOT NULL REFERENCES delegation_task(child_session_id) ON DELETE CASCADE,
  interaction_id   TEXT NOT NULL,
  action           TEXT NOT NULL CHECK (action IN ('command', 'file_change', 'tool')),
  pattern          TEXT NOT NULL DEFAULT '',
  created_at       INTEGER NOT NULL,
  PRIMARY KEY (child_session_id, interaction_id)
);
INSERT INTO delegation_task(child_session_id,parent_session_id,target_kind,target_id,title,created_at)
SELECT s.id,s.parent_session_id,'provider',s.provider,COALESCE(c.title,''),s.created_at
FROM session s LEFT JOIN conversation c ON c.session_id=s.id WHERE s.kind='delegation';
INSERT INTO delegation_round(child_session_id,round,submission_id,turn_id,status,reported_at,created_at,updated_at)
SELECT s.id,1,COALESCE((SELECT m.submission_id FROM message m WHERE m.turn_id=t.id AND m.role='user' AND m.steered=0 ORDER BY m.created_at LIMIT 1),''),t.id,
CASE WHEN t.id IS NULL THEN 'queued' WHEN t.status='interrupted' AND t.error_code=202016 THEN 'cancelled' ELSE t.status END,
CASE WHEN EXISTS (SELECT 1 FROM agentrun_submission q WHERE q.session_id=s.parent_session_id AND q.status='queued' AND json_extract(q.item,'$.child_conversation_id')=s.owner_id) THEN NULL
WHEN EXISTS (SELECT 1 FROM event e WHERE e.session_id=s.parent_session_id AND e.item_id=s.parent_item_id AND e.type='item.completed') THEN s.updated_at ELSE NULL END,
s.created_at,s.updated_at
FROM session s LEFT JOIN turn t ON t.session_id=s.id AND t.seq=1 WHERE s.kind='delegation';
UPDATE agentrun_submission SET status='removed' WHERE status='queued' AND json_extract(item,'$.kind')='delegation';
UPDATE agentrun_queue SET queued_count=(SELECT COUNT(*) FROM agentrun_submission s WHERE s.session_id=agentrun_queue.session_id AND s.status='queued'),hidden_count=0,revision=revision+1;
UPDATE conversation SET queue_count=COALESCE((SELECT queued_count FROM agentrun_queue q WHERE q.session_id=conversation.session_id),0);
