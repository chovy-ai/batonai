-- Baseline schema of the rewritten business layer (docs/business-layer-design.md §12, B12).
-- A database still on the old 0001-0033 series is cleared before this runs.

-- ---------- 1. 会话本体 ----------

CREATE TABLE session (
  id                  TEXT PRIMARY KEY,
  parent_session_id   TEXT REFERENCES session(id) ON DELETE CASCADE,  -- 为空就是主会话（B20）
  root_session_id     TEXT,             -- 根会话；主会话为空。创建时写入，之后不变
  parent_item_id      TEXT,             -- 上级会话里那条入口条目
  agent_id            TEXT,             -- 用的哪条定义：助理是 'router'，通用 worker 为空。跨模块，不加外键
  provider            TEXT NOT NULL,    -- 下一轮想用的 provider
  cwd                 TEXT NOT NULL,
  model               TEXT,
  reasoning_effort    TEXT,
  service_tier        TEXT,
  permission_mode     TEXT NOT NULL,
  active_native_session_id TEXT,        -- 当前原生会话
  last_seq            INTEGER NOT NULL DEFAULT 0,  -- 事件序号的分配器，也是列表摘要的版本号
  title               TEXT NOT NULL DEFAULT '',
  title_state         TEXT NOT NULL DEFAULT ''
    CHECK (title_state IN ('', 'initial', 'manual', 'generated', 'failed')),
  pinned              INTEGER NOT NULL DEFAULT 0,  -- 只用于主会话
  archived            INTEGER NOT NULL DEFAULT 0,  -- 只记在主会话上，子会话读根会话的
  last_turn_sent_at   INTEGER NOT NULL,            -- 列表的排序键；创建时写创建时间
  completion_seq      INTEGER NOT NULL DEFAULT 0,  -- 最近一次成功结束那一轮的结束事件序号
  read_completion_seq INTEGER NOT NULL DEFAULT 0,  -- 用户已看到的完成位置
  client_request_id   TEXT,                        -- 新建主会话的请求 ID（B16）
  request_fingerprint TEXT,
  created_at          INTEGER NOT NULL
);
CREATE INDEX session_parent ON session (parent_session_id, created_at) WHERE parent_session_id IS NOT NULL;
CREATE INDEX session_root ON session (root_session_id) WHERE root_session_id IS NOT NULL;
CREATE UNIQUE INDEX session_request ON session (client_request_id) WHERE client_request_id IS NOT NULL;
CREATE INDEX session_list ON session (archived, pinned, last_turn_sent_at DESC, id DESC)
  WHERE parent_session_id IS NULL;
CREATE INDEX session_agent ON session (agent_id) WHERE agent_id IS NOT NULL;  -- 恢复定义时重新派发

CREATE TABLE native_session (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  provider    TEXT NOT NULL,
  home        TEXT,                -- 为空表示用户自己的 provider 目录
  native_ref  TEXT,                -- adapter 给的不透明引用；真正开始前为空
  status      TEXT NOT NULL CHECK (status IN ('pending', 'active', 'retired')),
  reason      TEXT NOT NULL CHECK (reason IN ('initial', 'fresh_context', 'recovery', 'config_change')),
  created_at  INTEGER NOT NULL
);
CREATE INDEX native_session_by_session ON native_session (session_id, provider, created_at);

-- ---------- 2. 轮次、条目和内容 ----------

CREATE TABLE turn (
  id                     TEXT PRIMARY KEY,
  session_id             TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  seq                    INTEGER NOT NULL,
  native_session_id      TEXT,     -- 这一轮在哪个原生会话里跑
  status                 TEXT NOT NULL CHECK (status IN ('running', 'completed', 'interrupted', 'failed')),
  error_code             INTEGER,
  error_msg              TEXT,
  interrupt_requested_at INTEGER,
  interrupt_code         INTEGER,
  input_tokens           INTEGER,
  cached_input_tokens    INTEGER,
  output_tokens          INTEGER,
  reasoning_tokens       INTEGER,
  cost_usd               REAL,
  context_tokens         INTEGER,
  context_limit          INTEGER,
  context_model          TEXT,
  client_request_id      TEXT,     -- 上下文压缩的请求 ID（B16）；普通的一轮为空
  started_at             INTEGER NOT NULL,
  ended_at               INTEGER,
  UNIQUE (session_id, seq)
);
CREATE INDEX turn_native_session ON turn (session_id, native_session_id, seq);
CREATE UNIQUE INDEX turn_request ON turn (session_id, client_request_id) WHERE client_request_id IS NOT NULL;
CREATE UNIQUE INDEX turn_running ON turn (session_id) WHERE status = 'running';  -- 同一个会话最多一轮在跑（B20）

CREATE TABLE session_item (
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  item_id    TEXT NOT NULL,
  turn_id    TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,   -- 第一次出现时的事件序号，用来排序
  kind       TEXT NOT NULL,      -- assistant_text、reasoning、command、file_change、tool_call……
  status     TEXT NOT NULL,      -- 进行中、已完成、失败
  payload    TEXT NOT NULL,      -- 当前状态；流式输出时按时间合并后原地更新（B21）
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, item_id)
);
CREATE INDEX session_item_turn ON session_item (session_id, turn_id, seq);
CREATE INDEX session_item_seq ON session_item (session_id, seq);  -- 资源面板按序号倒序翻页

-- 短期的变更流水（B21）：给推送排序、断线补读、提交后通知用。不存增量，条目的变化存整条快照
CREATE TABLE event (
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  turn_id    TEXT REFERENCES turn(id) ON DELETE CASCADE,
  item_id    TEXT,
  type       TEXT NOT NULL,
  payload    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, seq)
);
CREATE INDEX event_created ON event (created_at);  -- 按时间定期清理，先留一天

-- 只存用户发出的消息（含系统代发的唤醒、接续）；助理回复是 session_item 里的 assistant_text（B22）
CREATE TABLE message (
  id            TEXT PRIMARY KEY,
  session_id    TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  turn_id       TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL DEFAULT '',
  text          TEXT NOT NULL,
  paths         TEXT NOT NULL DEFAULT '[]',
  steered       INTEGER NOT NULL DEFAULT 0,
  submission_id TEXT,              -- 来自哪条排队记录（B20）
  seq           INTEGER NOT NULL,  -- message.created 事件的序号，和 session_item.seq 一起排出一轮里的先后
  created_at    INTEGER NOT NULL
);
CREATE INDEX message_turn ON message (session_id, turn_id);
CREATE INDEX message_seq ON message (session_id, seq);  -- 资源面板按序号倒序翻页
CREATE INDEX message_submission ON message (submission_id) WHERE submission_id IS NOT NULL;

CREATE TABLE message_file (
  message_id TEXT NOT NULL REFERENCES message(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,        -- 指向 file；跨到 infra，不加外键
  name       TEXT NOT NULL,        -- 这次附上时的文件名；类型和大小读 file（B20）
  position   INTEGER NOT NULL,
  PRIMARY KEY (message_id, file_id)
);

-- ---------- 3. 交互 ----------

CREATE TABLE interaction (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  turn_id     TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  item_id     TEXT,
  kind        TEXT NOT NULL CHECK (kind IN ('approval', 'question')),
  payload     TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'declined', 'answered', 'cancelled')),
  detached    INTEGER NOT NULL DEFAULT 0,  -- 原生会话已断开，重启后仍可回答
  answer      TEXT,
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX interaction_open ON interaction (session_id, status);

-- ---------- 4. 队列 ----------

CREATE TABLE session_queue (
  session_id      TEXT PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE,
  revision        INTEGER NOT NULL DEFAULT 0,  -- 防止并发改队列
  paused          INTEGER NOT NULL DEFAULT 0,
  error_code      INTEGER,
  error_msg       TEXT,
  priority_target TEXT,                        -- 下面四列是“立即发送”的状态
  priority_turn   TEXT,
  priority_ready  INTEGER NOT NULL DEFAULT 0,
  priority_resume INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE session_submission (
  id                  TEXT PRIMARY KEY,
  session_id          TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  position            INTEGER NOT NULL,
  item                TEXT NOT NULL,
  context             TEXT NOT NULL DEFAULT '',
  system              INTEGER NOT NULL DEFAULT 0,  -- 系统发的（唤醒、接续），不算用户的排队条数（B20）
  status              TEXT NOT NULL CHECK (status IN ('queued', 'attached', 'removed')),
  client_request_id   TEXT,
  request_fingerprint TEXT,
  created_at          INTEGER NOT NULL
);
CREATE INDEX session_submission_queue ON session_submission (session_id, status, position);
CREATE UNIQUE INDEX session_submission_request ON session_submission (session_id, client_request_id)
  WHERE client_request_id IS NOT NULL;
CREATE INDEX session_submission_waiting ON session_submission (created_at) WHERE status = 'queued';  -- 腾出名额后按先来先派补位

-- ---------- 5. 后台任务 ----------

CREATE TABLE session_background_task (
  session_id  TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  task_ref    TEXT NOT NULL,       -- provider 给的任务标识，只存储、原样传回（§9.8 的 `ref`）
  turn_id     TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  item_id     TEXT NOT NULL,
  description TEXT NOT NULL,
  summary     TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'failed', 'cancelled')),
  PRIMARY KEY (session_id, task_ref)
);
CREATE INDEX session_background_task_turn ON session_background_task (turn_id);
CREATE INDEX session_background_task_open ON session_background_task (session_id, status);

-- ---------- 6. 设置 ----------

CREATE TABLE conversation_provider_permission (
  provider        TEXT PRIMARY KEY,  -- 按已登记的 provider 在代码里校验（B20）
  permission_mode TEXT NOT NULL CHECK (permission_mode IN ('default', 'auto', 'full_access'))
) STRICT;
CREATE TABLE delegation_round (
  child_session_id       TEXT NOT NULL,
  round                  INTEGER NOT NULL,  -- 从 1 开始
  origin                 TEXT NOT NULL CHECK (origin IN ('assigned', 'woken')),
  submission_id          TEXT NOT NULL,     -- 开出这一轮的排队记录
  turn_id                TEXT,              -- 当前跟踪的那一轮；还没开始时为空
  cancelled              INTEGER NOT NULL DEFAULT 0,  -- 被上级取消；其余状态由排队记录和 turn 推出（B20）
  continue_submission_id TEXT,              -- 重启后自动接续时发的系统消息；不为空即已接续过
  wake_submission_id     TEXT,              -- 带着这一轮结果的那条唤醒
  reported               INTEGER NOT NULL DEFAULT 0,  -- 唤醒已经交到上级
  PRIMARY KEY (child_session_id, round)
);
CREATE INDEX delegation_round_unreported ON delegation_round (child_session_id) WHERE reported = 0;
CREATE INDEX delegation_round_wake ON delegation_round (wake_submission_id) WHERE wake_submission_id IS NOT NULL;

CREATE TABLE delegation_question (
  child_session_id  TEXT NOT NULL,
  interaction_id    TEXT NOT NULL,
  route             TEXT NOT NULL CHECK (route IN ('parent', 'user')),
  holder_session_id TEXT,              -- route 为 parent 时，当前收到这条提问的上级
  submission_id     TEXT,              -- 发给上级的那条提问消息
  parent_turn_id    TEXT,              -- 那条提问消息在上级会话里开出的一轮
  note              TEXT NOT NULL DEFAULT '',  -- 上级转交时附的说明
  answered_by       TEXT CHECK (answered_by IN ('parent', 'user')),
  PRIMARY KEY (child_session_id, interaction_id)
);
CREATE INDEX delegation_question_holder ON delegation_question (holder_session_id)
  WHERE route = 'parent' AND answered_by IS NULL;

CREATE TABLE delegation_grant (
  root_session_id TEXT NOT NULL,
  action          TEXT NOT NULL CHECK (action IN ('command', 'file_change', 'tool')),
  pattern         TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (root_session_id, action, pattern)
);

CREATE TABLE delegation_grant_use (
  child_session_id TEXT NOT NULL,
  interaction_id   TEXT NOT NULL,
  action           TEXT NOT NULL CHECK (action IN ('command', 'file_change', 'tool')),
  pattern          TEXT NOT NULL DEFAULT '',
  created_at       INTEGER NOT NULL,  -- 卡片上显示“什么时候自动允许的”
  PRIMARY KEY (child_session_id, interaction_id)
);
-- ========== infra/filestore ==========

CREATE TABLE file (
  id         TEXT PRIMARY KEY,              -- 也是磁盘上的文件名
  sha256     TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE file_ref (
  file_id    TEXT NOT NULL REFERENCES file(id) ON DELETE CASCADE,
  owner_kind TEXT NOT NULL,
  owner_id   TEXT NOT NULL,
  PRIMARY KEY (file_id, owner_kind, owner_id)
);
CREATE INDEX file_ref_owner ON file_ref (owner_kind, owner_id);

-- ========== modules/example ==========

CREATE TABLE example_records (
  id    TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

-- ========== modules/agent ==========

CREATE TABLE agent (
  id                      TEXT PRIMARY KEY,
  name                    TEXT NOT NULL UNIQUE,
  description             TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 255),
  avatar                  TEXT,
  provider                TEXT,             -- 只有内置助理那一行为空（B22）
  instructions            TEXT NOT NULL DEFAULT '',
  model                   TEXT,
  reasoning_effort        TEXT,
  service_tier            TEXT,
  custom_env              TEXT NOT NULL DEFAULT '{}',
  custom_args             TEXT NOT NULL DEFAULT '[]',
  mcp_config              TEXT,
  disabled_runtime_skills TEXT NOT NULL DEFAULT '[]',
  archived_at             INTEGER,
  created_at              INTEGER NOT NULL,
  updated_at              INTEGER NOT NULL
);

CREATE TABLE skill (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  content     TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE skill_file (
  id       TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  path     TEXT NOT NULL,
  content  TEXT NOT NULL,
  UNIQUE (skill_id, path)
);

CREATE TABLE agent_skill (
  agent_id TEXT NOT NULL REFERENCES agent(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  enabled  INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (agent_id, skill_id)
);
CREATE INDEX agent_skill_skill ON agent_skill (skill_id);
