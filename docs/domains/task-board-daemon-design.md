# 任务看板（Project & Issue）Daemon 后端架构设计方案

> 日期：2026-11-25（已按独立架构评审意见修订完稿）
> 状态：设计定稿（已通过评审并修复全部 23 项评审发现，按 Phase 1 → 3 实施）
> 范围：Daemon 底层 SQLite 表设计、底座 `infra/worktree`、逻辑微服务 `modules/project` 与 `modules/issue`、Proto 协议与整体 Daemon 集成（不含前端实现）
> 参考基线：BatonAI `docs/daemon-microservices/README.md`、`docs/architecture.md` §9.3 / §9.8；`chovy-multica` `origin/main`（`6503e9f55`）

---

## 1. 背景、定位与已定边界

BatonAI 参照 `chovy-multica` 的任务看板能力提供本地任务管理与智能体执行闭环。两者架构基线不同，本方案保留 Multica 经过验证的看板模型、状态目录、自动触发与隔离执行语义，同时彻底去除云端多租户与远端拉取复杂度：

| 维度                      | `chovy-multica`（云端多租户）                                             | BatonAI（本机单进程 Daemon）                                                 | 本方案取舍                                                                                                                                 |
| :------------------------ | :------------------------------------------------------------------------ | :--------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| **多租户 / 权限 / 归因**  | `workspace_id`、`member`、`project_member`、`squad`、`originator_user_id` | 本机单用户、单一 `baton.sqlite3`                                             | 去掉租户、成员权限、Squad、归因审计链；保留 `actor_kind`（`user` \| `agent` \| `system`）                                                  |
| **任务调度与执行**        | Cloud `agent_task_queue` + 远端 Daemon 长轮询 `claim` / lease             | 本机单进程直接持有 `infra/agentrun` + `infra/asyncjobqueue`                  | 不建远端 `claim`/lease；`modules/issue` 作为 `infra/agentrun` 一级 Owner（`owner_kind="issue"`）                                           |
| **主智能体多 Agent 委派** | Issue 支持多 Agent `@mention` / Squad Leader 派发                         | 本期聚焦看板主链路                                                           | **本期不做**跨 Provider 主智能体派发，单任务聚焦指派单个 Agent 执行 + Issue MCP                                                            |
| **Project 定位**          | 跨多个 Issue 的高维隔离实体，挂载 `project_resource`                      | 与 `agentconversation` 的 `conversation_project`（文件夹书签）**完全无关**   | 拆分为独立更高维度模块 `modules/project`；Issue 归属某个 Project                                                                           |
| **状态体系**              | 4 生命周期分类 + 7 内置状态 + 可扩展状态目录表                            | 遵循 A 方案                                                                  | 建 `issue_status` 表并迁移预置 7 内置状态，一期基于目录运行，后续无缝支持自定义状态与 Workflow                                             |
| **输入文件 / 附件**       | `attachment` 表 + 对象存储 URL                                            | 已有内容寻址 `infra/filestore` + `modules/file` + `agentrun.FileRef/PathRef` | Issue / Comment 支持挂 `filestore` 文件与本机路径引用，零重复造存储                                                                        |
| **Git Worktree 隔离**     | `local_directory` 支持 `worktree` / `in_place`；非 Git 目录 Fail-Closed   | 本机 `infra/process` 托管子进程                                              | 建 `infra/worktree` 底座；采用**简洁基线版**（基于当前 `HEAD` 建分支），非 Git 目录对齐 Multica 采取 Fail-Closed + `in_place` 显式互斥串行 |

---

## 2. 词汇表、错误码与事件约定（对齐 `docs/architecture.md` §9.8）

### 2.1 核心词与状态枚举

- **对象名**：
  - `project`：项目隔离容器；`project_resource`：项目绑定的本地目录/仓库资源。
  - `issue`：看板任务项；`issue_status`：状态目录项；`issue_label`：标签；`issue_comment`：评论；`issue_activity`：活动审计记录；`issue_task`：面向某个 Agent 的一次执行记录。
- **状态枚举**（全部小写下划线，统一字段名 `status`）：
  - `project.status`：`backlog`、`planned`、`active`、`paused`、`completed`、`cancelled`
  - `issue_status.category`：`unstarted`、`started`、`done`、`closed`
  - `issue_status.key`（7 个内置系统状态）：`backlog`、`todo`、`in_progress`、`in_review`、`blocked`、`done`、`cancelled`
  - `issue.priority` / `project.priority`：`urgent`、`high`、`medium`、`low`、`none`
  - `issue_task.status`：`queued`、`preparing`、`running`、`completed`、`failed`、`cancelled`
  - `project_resource.execution_mode`：`worktree`、`in_place`
- **分类枚举**（统一字段名 `kind`）：
  - `actor_kind` / `creator_kind` / `author_kind`：`user`、`agent`、`system`
  - `assignee_kind` / `lead_kind`：`user`、`agent`
  - `project_resource.kind`：`local_directory`
  - `issue_task.trigger_kind`：`assign`、`status`、`comment`、`manual`、`rerun`
- **错误结构**：持久化统一 `error_code INTEGER` + `error_msg TEXT`，对外 `{code, msg}`。

### 2.2 业务状态码分配（写入 `shared/errs/prefixes.json`）

| 前缀      | 归属包                                     | 规划错误码                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| :-------- | :----------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`207`** | `daemon/internal/modules/issue/contract`   | `207001 issue_not_found`<br>`207002 issue_archived`<br>`207003 issue_revision_conflict`<br>`207004 invalid_issue_status`<br>`207005 invalid_issue_priority`<br>`207006 invalid_issue_parent`（自引用/成环/跨状态非法）<br>`207007 issue_assignee_unavailable`（Agent 不存在或已归档）<br>`207008 issue_comment_not_found`<br>`207009 issue_comment_deleted`<br>`207010 issue_label_not_found`<br>`207011 issue_label_name_used`<br>`207012 issue_task_not_found`<br>`207013 issue_task_not_active`<br>`207014 issue_interaction_not_pending`<br>`207015 issue_invalid_interaction_answer`<br>`207016 invalid_issue_tool_token`<br>`207017 issue_project_archived`<br>`207018 issue_file_not_found`<br>`207019 issue_task_active`（存在 `preparing`/`running` 任务时禁止移除 worktree 等冲突操作）<br>`207020 invalid_issue_title`<br>`207021 invalid_issue_cwd`（非绝对路径/不存在/非目录/位于 daemon 私有目录） |
| **`208`** | `daemon/internal/modules/project/contract` | `208001 project_not_found`<br>`208002 project_archived`<br>`208003 invalid_project_title`<br>`208004 invalid_project_status`<br>`208005 project_resource_not_found`<br>`208006 project_resource_path_used`<br>`208007 invalid_project_resource_path`（非绝对路径/不存在/非目录/位于 daemon 私有目录）<br>`208008 invalid_project_execution_mode`<br>`208009 project_worktree_requires_git`（对非 Git 目录或无 HEAD 仓库选择 `worktree` 模式）<br>`208010 invalid_project_priority`<br>`208011 project_lead_unavailable`                                                                                                                                                                                                                                                                                                                                                                                          |
| **`209`** | `daemon/internal/infra/worktree`           | `209001 worktree_not_git_repo`<br>`209002 worktree_no_head_commit`<br>`209003 worktree_git_failed`<br>`209004 worktree_path_outside_repo`<br>`209005 worktree_invalid_owner_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

> 附：`modules/agent/contract` 无需新增状态码，仅在 `contract.Config` / `contract.Input`、`agent.proto`、`queries.sql`、`agent_repo.go` 与 `definition.go` 中全链路透出并校验已存在于 `0006_agent.sql` 的 `max_concurrent_tasks` 字段（默认 6，合法范围 `[1, 32]`）。

### 2.3 实时推送主题与事件名（`infra/stream`）

| Topic                  | Push Type                                                                   | 载荷说明                                                                                               |
| :--------------------- | :-------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| `projects`             | `project.summaries`                                                         | 携带单调 `list_seq` 的增量 Project 摘要列表                                                            |
| `projects`             | `project.deleted`                                                           | `{project_id, list_seq}`                                                                               |
| `issues`               | `issue.summaries`                                                           | 携带单调 `list_seq` 的增量 Issue 摘要列表（含 `project_id`、`active_task_id`、`pending_interactions`） |
| `issues`               | `issue.deleted`                                                             | `{issue_id, list_seq}`                                                                                 |
| `issue:<issue_id>`     | `issue.updated`                                                             | 详情级变更（含附件、标签、Worktree 状态）                                                              |
| `issue:<issue_id>`     | `issue_comment.created` / `issue_comment.updated` / `issue_comment.deleted` | 评论流变更                                                                                             |
| `issue:<issue_id>`     | `issue_activity.created`                                                    | 时间线审计新增                                                                                         |
| `issue:<issue_id>`     | `issue_task.updated`                                                        | 该 Issue 下任务状态变化（`queued` / `preparing` / `running` / 终态）                                   |
| `issue_task:<task_id>` | `issue_task.events`                                                         | 透传对应 `agentrun` Session 的流式事件（与对话/Agent 会话事件同构）                                    |

---

## 3. 底层数据库表设计（SQLite DDL）

所有迁移集中放置于 `daemon/internal/infra/store/migrations/`；每张表严格归属单一模块并在对应模块的 `internal/data/persistence/queries.sql` 中读写（由 `devtools/cmd/goarch` 的 `GO-SQL-OWNER` 规则编译期校验）。

当前最新迁移为 `0024_conversation_parent.sql`，新增两份迁移文件：

### 3.1 `0025_project.sql`（归属 `modules/project`，3 张表）

```sql
CREATE TABLE project (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('backlog','planned','active','paused','completed','cancelled')),
  priority    TEXT NOT NULL DEFAULT 'none'
    CHECK (priority IN ('urgent','high','medium','low','none')),
  lead_kind   TEXT CHECK (lead_kind IS NULL OR lead_kind IN ('user','agent')),
  lead_id     TEXT,
  start_at    INTEGER,
  due_at      INTEGER,
  archived_at INTEGER,
  list_seq    INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX project_list     ON project (archived_at, created_at DESC);
CREATE INDEX project_list_seq ON project (list_seq);

CREATE TABLE project_resource (
  id             TEXT PRIMARY KEY,
  project_id     TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('local_directory')),
  path           TEXT NOT NULL,
  label          TEXT NOT NULL DEFAULT '',
  execution_mode TEXT NOT NULL DEFAULT 'worktree'
    CHECK (execution_mode IN ('worktree','in_place')),
  position       INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  UNIQUE (project_id, path)
);
CREATE INDEX project_resource_project ON project_resource (project_id, position, created_at);

CREATE TABLE project_list_counter (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  last_seq INTEGER NOT NULL DEFAULT 0
);
INSERT INTO project_list_counter (id) VALUES (1);
```

### 3.2 `0026_issue.sql`（归属 `modules/issue`，10 张表）

```sql
CREATE TABLE issue_status (
  key         TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL CHECK (category IN ('unstarted','started','done','closed')),
  color       TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT '',
  is_system   INTEGER NOT NULL DEFAULT 0,
  position    REAL NOT NULL,
  archived_at INTEGER,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- Pre-seed Multica's 7 canonical statuses grouped under 4 lifecycle categories.
INSERT INTO issue_status (key, name, description, category, color, icon, is_system, position, created_at, updated_at) VALUES
  ('backlog',     'Backlog',     'Parked work; does not auto-trigger agents', 'unstarted', '#71717a', 'circle-dashed', 1, 1000, 0, 0),
  ('todo',        'Todo',        'Ready to start',                            'unstarted', '#a1a1aa', 'circle',        1, 2000, 0, 0),
  ('in_progress', 'In Progress', 'Actively being worked on',                  'started',   '#f59e0b', 'loader',        1, 3000, 0, 0),
  ('in_review',   'In Review',   'Awaiting human review',                     'started',   '#3b82f6', 'eye',           1, 4000, 0, 0),
  ('blocked',     'Blocked',     'Blocked and needs attention',               'started',   '#ef4444', 'octagon-alert', 1, 5000, 0, 0),
  ('done',        'Done',        'Completed',                                 'done',      '#22c55e', 'circle-check',  1, 6000, 0, 0),
  ('cancelled',   'Cancelled',   'Closed without completion',                 'closed',    '#71717a', 'circle-x',      1, 7000, 0, 0);

CREATE TABLE issue (
  id                   TEXT PRIMARY KEY,
  number               INTEGER NOT NULL UNIQUE,
  project_id           TEXT,
  parent_issue_id      TEXT REFERENCES issue(id) ON DELETE SET NULL,
  title                TEXT NOT NULL,
  description          TEXT NOT NULL DEFAULT '',
  paths                TEXT NOT NULL DEFAULT '[]',
  status               TEXT NOT NULL DEFAULT 'todo' REFERENCES issue_status(key),
  priority             TEXT NOT NULL DEFAULT 'none'
    CHECK (priority IN ('urgent','high','medium','low','none')),
  position             REAL NOT NULL DEFAULT 0,
  cwd                  TEXT NOT NULL DEFAULT '',
  assignee_kind        TEXT CHECK (assignee_kind IS NULL OR assignee_kind IN ('user','agent')),
  assignee_id          TEXT,
  creator_kind         TEXT NOT NULL CHECK (creator_kind IN ('user','agent','system')),
  creator_id           TEXT NOT NULL DEFAULT '',
  active_task_id       TEXT,
  pending_interactions INTEGER NOT NULL DEFAULT 0,
  worktree_path        TEXT NOT NULL DEFAULT '',
  branch_name          TEXT NOT NULL DEFAULT '',
  start_at             INTEGER,
  due_at               INTEGER,
  archived_at          INTEGER,
  revision             INTEGER NOT NULL DEFAULT 1,
  status_revision      INTEGER NOT NULL DEFAULT 1,
  list_seq             INTEGER NOT NULL DEFAULT 0,
  last_activity_at     INTEGER NOT NULL,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX issue_board_project ON issue (project_id, archived_at, status, position, id);
CREATE INDEX issue_board_all     ON issue (archived_at, status, position, id);
CREATE INDEX issue_parent        ON issue (parent_issue_id) WHERE parent_issue_id IS NOT NULL;
CREATE INDEX issue_assignee      ON issue (assignee_kind, assignee_id) WHERE assignee_id IS NOT NULL;
CREATE INDEX issue_list_seq      ON issue (list_seq);

CREATE TABLE issue_counter (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  next_number   INTEGER NOT NULL DEFAULT 1,
  last_list_seq INTEGER NOT NULL DEFAULT 0
);
INSERT INTO issue_counter (id) VALUES (1);

CREATE TABLE issue_file (
  issue_id   TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (issue_id, file_id)
);
CREATE INDEX issue_file_order ON issue_file (issue_id, position, created_at);

CREATE TABLE issue_task (
  id                    TEXT PRIMARY KEY,
  issue_id              TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  agent_id              TEXT NOT NULL,
  session_id            TEXT,
  turn_id               TEXT,
  start_seq             INTEGER NOT NULL DEFAULT 0,
  status                TEXT NOT NULL
    CHECK (status IN ('queued','preparing','running','completed','failed','cancelled')),
  trigger_kind          TEXT NOT NULL
    CHECK (trigger_kind IN ('assign','status','comment','manual','rerun')),
  trigger_comment_id    TEXT,
  coalesced_comment_ids TEXT NOT NULL DEFAULT '[]',
  force_fresh_session   INTEGER NOT NULL DEFAULT 0,
  status_owned_revision INTEGER NOT NULL DEFAULT 0,
  cwd                   TEXT NOT NULL DEFAULT '',
  worktree_path         TEXT NOT NULL DEFAULT '',
  branch_name           TEXT NOT NULL DEFAULT '',
  prompt_snapshot       TEXT NOT NULL DEFAULT '',
  result_summary        TEXT NOT NULL DEFAULT '',
  error_code            INTEGER,
  error_msg             TEXT,
  queued_at             INTEGER NOT NULL,
  started_at            INTEGER,
  ended_at              INTEGER
);
-- Guard: at most one queued task per (issue, agent) and at most one active task per issue.
CREATE UNIQUE INDEX issue_task_pending_unique
  ON issue_task (issue_id, agent_id)
  WHERE status = 'queued';
CREATE UNIQUE INDEX issue_task_active_unique
  ON issue_task (issue_id)
  WHERE status IN ('preparing', 'running');
CREATE INDEX issue_task_by_issue        ON issue_task (issue_id, queued_at DESC);
CREATE INDEX issue_task_active_by_issue ON issue_task (issue_id, status) WHERE status IN ('queued','preparing','running');
CREATE INDEX issue_task_queue           ON issue_task (status, queued_at ASC);
CREATE INDEX issue_task_by_agent        ON issue_task (agent_id, status, queued_at ASC);
CREATE INDEX issue_task_by_session      ON issue_task (session_id) WHERE session_id IS NOT NULL;
CREATE INDEX issue_task_by_turn         ON issue_task (turn_id) WHERE turn_id IS NOT NULL;

CREATE TABLE issue_comment (
  id             TEXT PRIMARY KEY,
  issue_id       TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  parent_id      TEXT REFERENCES issue_comment(id) ON DELETE SET NULL,
  author_kind    TEXT NOT NULL CHECK (author_kind IN ('user','agent','system')),
  author_id      TEXT NOT NULL DEFAULT '',
  source_task_id TEXT,
  content        TEXT NOT NULL,
  paths          TEXT NOT NULL DEFAULT '[]',
  resolved_at    INTEGER,
  deleted_at     INTEGER,
  revision       INTEGER NOT NULL DEFAULT 1,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX issue_comment_by_issue ON issue_comment (issue_id, created_at ASC);

CREATE TABLE issue_comment_file (
  comment_id TEXT NOT NULL REFERENCES issue_comment(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, file_id)
);
CREATE INDEX issue_comment_file_order ON issue_comment_file (comment_id, position, created_at);

CREATE TABLE issue_activity (
  id         TEXT PRIMARY KEY,
  issue_id   TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('user','agent','system')),
  actor_id   TEXT NOT NULL DEFAULT '',
  action     TEXT NOT NULL,
  details    TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX issue_activity_by_issue ON issue_activity (issue_id, created_at ASC);

CREATE TABLE issue_label (
  id          TEXT PRIMARY KEY,
  project_id  TEXT,
  name        TEXT NOT NULL,
  color       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX issue_label_global_name  ON issue_label (name) WHERE project_id IS NULL;
CREATE UNIQUE INDEX issue_label_project_name ON issue_label (project_id, name) WHERE project_id IS NOT NULL;

CREATE TABLE issue_to_label (
  issue_id TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES issue_label(id) ON DELETE CASCADE,
  PRIMARY KEY (issue_id, label_id)
);
CREATE INDEX issue_to_label_by_label ON issue_to_label (label_id);
```

> **模块自治说明**：`issue.project_id` 与 `issue_label.project_id` 不建跨模块外键（纯 `TEXT`），避免 `modules/project` 删除项目时通过 SQLite 级联绕过 `modules/issue` 静默改表导致 `list_seq`/WS 失同步。删除项目时由 `modules/project` 在同一写事务内回调 `modules/issue` 注册的 `OnProjectDelete` 钩子，原子解绑 Issue、清理项目标签、递增 `issue.list_seq` 并在 `AfterCommit` 推 WS。
> **排序精度说明**：`issue.position` 采用 `ORDER BY position ASC, id ASC`；当相邻卡片间距 `< 1e-6` 时，在同一写事务内重排整列 `position` 为 `1000, 2000, 3000...`。

### 3.3 `GO-SQL-OWNER` 表归属矩阵

| 模块              | 独占数据表                                                                                                                                                     |
| :---------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules/project` | `project`、`project_resource`、`project_list_counter`                                                                                                          |
| `modules/issue`   | `issue_status`、`issue`、`issue_counter`、`issue_file`、`issue_task`、`issue_comment`、`issue_comment_file`、`issue_activity`、`issue_label`、`issue_to_label` |
| `infra/filestore` | `file`、`file_ref`（`modules/issue` 通过 `filestore.Service.Retain/Release` 协作，不直接读写表）                                                               |
| `infra/agentrun`  | `session`、`turn`、`message`、`event`、`interaction`、`message_file`（通过 `agentrun.Service` 协作）                                                           |

---

## 4. 底座设计：`daemon/internal/infra/worktree/`

### 4.1 职责与约束

- 属于有状态、直接驱动外部 OS 子进程的底座能力，沿用 `infra/<能力>/` 规范：`worktree.go`（契约）+ `worktreeimpl/`（实现）+ `worktreetest/`（mock）。
- **严格遵守 `.golangci.yml` 子进程禁令**：所有 `git` 命令通过注入的 `infra/process.Manager` 启动并收集 stdout/stderr，单条 `git` 命令默认 2 分钟超时；**禁止**在 `store.InWriteTx(ctx) == true` 时调用（入口统一校验 `store.InWriteTx(ctx)` 返回 `store.ErrInWriteTx`）。
- **路径布局**（扩展 `daemon/internal/shared/home/home.go`）：
  - `Paths.Worktrees()` → `<root>/worktrees`（`~/.baton/worktrees/` 或 `~/.baton-dev/worktrees/`），单 Issue 目录为 `<root>/worktrees/<issue_id>`；
  - `Paths.IssueWorkspaces()` → `<root>/workspaces/issues`，供无项目/无目录的纯任务使用，单 Issue 目录为 `<root>/workspaces/issues/<issue_id>`。

### 4.2 契约接口（`worktree.go`）

```go
type RepoProbe struct {
    IsGitRepo bool
    GitRoot   string // symlink-resolved repo top-level
    CommonDir string // symlink-resolved git-common-dir (lock key)
    RelPath   string // offset of queried dir inside GitRoot ("." when at root)
    HasHead   bool
    HeadSHA   string
}

type EnsureSpec struct {
    RepoPath   string // configured local_directory path (repo root or subdirectory)
    OwnerID    string // issue_id (determines ~/.baton/worktrees/<owner_id>)
    BranchName string // e.g. "baton/issue-42"
}

type Workspace struct {
    GitRoot      string
    WorktreeRoot string // ~/.baton/worktrees/<owner_id>
    WorkDir      string // WorktreeRoot + RelPath (actual agent cwd)
    BranchName   string
    BaseCommit   string
    Reused       bool
}

type Status struct {
    Exists     bool
    BranchName string
    DirtyFiles int
}

type Service interface {
    Probe(ctx context.Context, dir string) (RepoProbe, error)
    Ensure(ctx context.Context, spec EnsureSpec) (Workspace, error)
    Remove(ctx context.Context, repoPath, worktreePath string) error
    Inspect(ctx context.Context, worktreePath string) (Status, error)
}
```

### 4.3 简洁基线版行为细节

1. **Per-Repo Common-Dir 锁**：`worktreeimpl` 内部维护 `map[string]*sync.Mutex`（key 为 `EvalSymlinks` 规范化后的 `git-common-dir`），串行化同一仓库的 `git worktree add/remove/prune`，避免多 Issue 并发创建 worktree 时争抢 `.git/worktrees/` 与 `packed-refs.lock`。
2. **Fail-Closed 校验**：`Ensure` 先调 `Probe(ctx, spec.RepoPath)`：
   - `!probe.IsGitRepo` → 返回 `ErrNotGitRepo`（`209001`）；
   - `!probe.HasHead` → 返回 `ErrNoHeadCommit`（`209002`）；
   - 绝不静默退化回 `spec.RepoPath`。
3. **复用与创建**：
   - 执行 `git worktree prune` 自愈异常退出遗留的死注册项；
   - 若 `<worktrees>/<owner_id>` 已存在且其 `git-common-dir` 匹配当前仓库、当前分支为 `spec.BranchName` → 直接复用（`Reused: true`）；
   - 若目录不存在：检查 `refs/heads/<BranchName>` 是否存在：
     - 存在（例如上次 worktree 被清理但分支还在）→ `git worktree add <path> <BranchName>`；
     - 不存在 → `git worktree add -b <BranchName> <path> HEAD`（简洁基线：直接从当前 `HEAD` 切出，不触碰、不拷贝用户未提交改动）；
   - 返回 `WorkDir = filepath.Join(worktreeRoot, probe.RelPath)`，确保当 Project 绑定到 monorepo 子目录时，Agent 仍落在对应子目录内。
4. **安全清理与路径校验**：
   - `OwnerID` 严格匹配 `^[a-zA-Z0-9_-]{1,128}$`（否则返回 `ErrInvalidOwnerID` `209005`）；`BranchName` 禁止以 `-` 开头或包含 `..` / `@{` / 控制字符；
   - `Remove` 必须校验 `EvalSymlinks(worktreePath)` 是 `EvalSymlinks(paths.Worktrees())` 的直接子目录（否则返回 `ErrPathOutsideRepo` `209004`），仅移除 worktree 目录并 `git worktree prune`，**保留 `BranchName` 分支**，防止丢失 Agent 已提交的成果；
   - 所有 `git` 子进程剥离继承的 `GIT_*` 环境变量，显式设置 `GIT_OPTIONAL_LOCKS=0`、`GIT_TERMINAL_PROMPT=0`、`LC_ALL=C`。

---

## 5. 业务模块 1：`daemon/internal/modules/project/`

### 5.1 模块边界与目录树

`project` 是高于 `issue` 的隔离容器，完全独立于 `agentconversation` 的 `conversation_project`。单向依赖 `modules/agent/contract`（校验 `lead_id` 为 agent 时存在且未归档）与 `infra/worktree`（绑定 `local_directory` 时探测 Git 仓库状态）。

```text
daemon/internal/modules/project/
├── module.go                    # Deps / Module / New(Deps)：自组装并暴露 ProjectService、ConnectRoutes
├── contract/
│   ├── project.go               # ProjectService、Project/Resource/Patch DTO、错误码(208xxx)、TopicProjects
│   └── project.md               # 词汇与行为契约
└── internal/
    ├── service/
    │   └── project_service.go   # Connect Handler：Project CRUD、Archive/Restore、Resource CRUD、ProbeDirectory
    ├── biz/
    │   └── project/
    │       ├── project.go       # ProjectManager：生命周期、字段校验、归档/恢复
    │       ├── resource.go      # ResourceManager：本地路径规范化、Git 探测与 execution_mode 校验
    │       └── project_test.go  # 毫秒级纯内存单测
    └── data/
        ├── persistence/         # queries.sql + sqlc + tx.go + project_repo.go
        ├── downstream/          # ACL 适配 modules/agent/contract.DefinitionService
        └── runtime/             # 适配 infra/worktree.Service(Probe) + infra/stream.Hub
```

### 5.2 `ProjectService` 核心契约与 Proto（`proto/batonai/daemon/v1/project.proto`）

- `ListProjects(ctx, includeArchived, afterListSeq)` → `(ProjectList{ListSeq, Projects})`
- `GetProject(ctx, projectID)` → `(Project)`（包含 `Resources`）
- `CreateProject(ctx, CreateProjectInput)` → `(Project)`
- `UpdateProject(ctx, projectID, ProjectPatch)` → `(Project)`
- `ArchiveProject(ctx, projectID)` / `RestoreProject(ctx, projectID)` → `(Project)`
- `DeleteProject(ctx, projectID)` → `error`（同写事务内调用已注册的 `OnProjectDelete` 回调，由 `modules/issue` 原子解绑 Issue、清理项目标签、递增 `issue.list_seq` 并在 `AfterCommit` 推送 WS；并同步递增 `project.list_seq` 推送 `{project_id, list_seq}`）
- `AddProjectResource(ctx, projectID, ResourceInput)` / `UpdateProjectResource(ctx, projectID, resourceID, ResourcePatch)` / `DeleteProjectResource(ctx, projectID, resourceID)`
  - 规则：**进入 `InTx` 前**先通过 `filepath.EvalSymlinks` + `os.Stat` 规范化并校验路径（必须为已存在的本机绝对目录，且不得位于 `home.Paths.Root` 私有目录下）；再调用 `worktree.Probe`：
    - 若未显式传 `execution_mode`：是带 `HEAD` 的 Git 仓库时默认 `worktree`，否则默认 `in_place`；
    - 若显式传 `execution_mode = "worktree"` 但 `!IsGitRepo || !HasHead`：直接返回 `ErrWorktreeRequiresGit`（`208009`）。
- `ProbeDirectory(ctx, path)` → 返回目录是否为 Git 仓库、是否支持 `worktree`（供前端绑定目录前即时提示）。

---

## 6. 业务模块 2：`daemon/internal/modules/issue/`

### 6.1 目录结构（5 个高内聚子领域）

```text
daemon/internal/modules/issue/
├── module.go                      # Deps / Module / New(Deps)：注册 agentrun.Observe("issue")、暴露 Routes、RecoverUnit、DispatchUnit
├── mcp.go                         # RunIssueMCP(ctx, cfg)：stdio MCP 入口供 cmd/daemon `mcp issue` 子命令调用
├── contract/
│   ├── issue.go                   # IssueService、Issue/Status/Label/FileRef/PathRef/Stats DTO、错误码(207xxx)、推送常量
│   ├── comment.go                 # CommentService、Comment/Activity DTO
│   ├── task.go                    # TaskService、IssueTask/ExecutionSnapshot DTO
│   └── issue.md                   # 状态机、触发规则、issue_activity.action 与词汇说明
└── internal/
    ├── service/
    │   ├── issue_service.go       # IssueService Connect Handler（CRUD、Move/Reorder、Batch、Statuses、Labels、Stats）
    │   ├── comment_service.go     # CommentService Connect Handler（评论 CRUD、Resolve、Activity 列表）
    │   ├── task_service.go        # TaskService Connect Handler（Run/Rerun/Cancel、ListTasks、Turn/Event/Change 读取、AnswerInteraction、RemoveIssueWorktree）
    │   ├── issue_tool_service.go  # IssueToolService Connect Handler（ToolRoutes，会话级凭据+活任务双重鉴权，服务 Issue MCP）
    │   └── issuemcp/              # stdio MCP Server（最小 6 工具集，server 名 "batonai_issue"）
    ├── biz/                       # 零 SQL、零 proto、零 infra，注入 clock.Clock 与 idgen.Generator，全部配纯内存单测
    │   ├── board/                 # Issue CRUD、Revision 乐观锁、position 排序与重排、状态目录校验、父子防环、输入文件保留/释放
    │   ├── label/                 # 全局/项目级标签 CRUD 与绑定
    │   ├── comment/               # 评论线程、附件保留/释放、有子回复软删占位、活动日志
    │   ├── trigger/               # 纯函数化 Multica 触发规则引擎（WillEnqueue / ResolveCommentTrigger）
    │   └── execution/             # 调度器、max_concurrent_tasks 并发控制、in_place 路径锁与等待者队列、Worktree 准备、Session 续用、Observer 回调、RecoverAll/DispatchQueued
    └── data/
        ├── persistence/           # queries.sql + sqlc + tx.go + issue_repo.go / comment_repo.go / task_repo.go / label_repo.go
        ├── downstream/            # ACL 适配 modules/project/contract 与 modules/agent/contract
        ├── runtime/               # 适配 infra/{agentrun,worktree,asyncjobqueue,credential,httpserver,stream} + home.Paths
        └── storage/               # 适配 infra/filestore（issue & issue_comment 附件全量 Release+Retain）
```

### 6.2 输入文件 / 附件处理细节（对齐 Multica + BatonAI `filestore`）

- **创建 / 更新 Issue** 支持传入 `file_ids []string`（先经 `modules/file` 上传或导入）和 `paths []PathRef`（校验非空绝对路径、合法 `kind` 且数量受限）：
  - 事务外先通过 `filestore.Get(ctx, fileID)` 校验每个文件存在并取回 `{Name, MimeType, Size}`；同时若传入 `cwd` 则通过 `EvalSymlinks` + `os.Stat` 校验为已存在目录且不得位于 `home.Paths.Root` 内；
  - 事务内写入 `issue_file`；由于 `filestore.Service.Release(ctx, Owner)` 按 `Owner` 全量释放，更新附件列表时在同写事务内采用 **`filestore.Release(ctx, owner)` 后逐一 `filestore.Retain(ctx, fileID, owner)`**（原子替换，避免误删残留引用），并递增 `issue.revision`；
  - 删除 Issue 时在同写事务内：先查出所有评论 ID（含软删评论）和 `issue_task` 下所有去重非空 `session_id`，逐一调用 `filestore.Release`（Issue 自身 + 每条评论）和 `agentrun.Delete(ctx, sessionID)` 收集 `Followup`，再删 Issue；`AfterCommit` 中先执行全部 `agentrun` `Followup` 关闭活进程，**最后**再执行 `worktree.Remove`。
- **创建 / 更新 / 删除 Comment** 同理维护 `issue_comment_file` 与 `{Kind: "issue_comment", ID: comment.ID}`；当有子回复的评论被软删（设 `deleted_at`）时，立即删除其 `issue_comment_file` 并调用 `filestore.Release`，防止已删评论长期持有文件引用。
- **执行期注入**：
  - 首次执行或非评论触发时：将 Issue 的 `issue_file` + `paths` 组装进 `agentrun.SessionInput{Files, Paths}`，并在 Prompt Brief 列出每个附件文件名、MIME 和本地路径；
  - 评论触发或 Steer 时：将触发评论（及合并评论 `coalesced_comment_ids`）的 `issue_comment_file` + `paths` 一并传入 `agentrun.SessionInput{Files, Paths}`；
  - 同时 `Issue MCP` 提供 `list_issue_files`，允许 Agent 在多轮执行中随时查询整个 Issue 与未软删评论的全部附件路径。

### 6.3 Issue MCP 工具集（`<executable> mcp issue`，server 名 `"batonai_issue"`）

参照 `memorymcp` / `delegationmcp` 模式，命令为 `<executable> mcp issue`（`os.Args[1] == "mcp" && os.Args[2] == "issue"`）。为保证同一 Session 复用时不破坏 `agentrun` 的 `launchFingerprint` 热复用，同时防止静态 HMAC 凭据长期有效：

- 凭据绑定 `(issue_id, session_id)`：`subject = "issue-tool:" + issueID + ":" + sessionID`；
- **每次 `IssueToolService` RPC 调用均做双重校验**：① `credential.Verify(subject, token)`；② 查库确认当前存在 `status = 'running' && session_id = sessionID && issue_id = issueID && issue.active_task_id = task.id && issue.archived_at IS NULL` 的活跃任务（并动态解析当前 `task_id`），否则拒绝并返回 `ErrInvalidIssueToolToken`（`207016`）；
- `Launch.AllowedTools` 显式放行全部 6 个 `mcp__batonai_issue__*` 工具名，并禁止用户自定义 `MCPConfig` 覆盖保留名 `"batonai_issue"`。

| MCP Tool              | 能力                                                          | 校验边界                                                                                                                                      |
| :-------------------- | :------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_issue`           | 读取当前 Issue 详情（标题、描述、状态、项目、附件、最近评论） | 仅限当前 `issue_id`                                                                                                                           |
| `list_issue_files`    | 列出当前 Issue 及其未软删评论的全部附件路径与元信息           | 仅限当前 `issue_id`，排除 `deleted_at IS NOT NULL` 评论，不接受外部 `file_id`                                                                 |
| `update_issue_status` | 更新当前 Issue 状态（如切 `in_review` / `blocked` / `done`）  | 校验状态在 `issue_status` 目录且未归档，写 `issue_activity(actor_kind="agent")`；透传 `callerTaskID` 防止切 `done` 时自杀中断当前轮次         |
| `add_comment`         | 以当前 Agent 身份发表评论或回复指定 `parent_id`               | 校验 `parent_id` 必属当前 `issue_id`；自动填入 `author_kind="agent"`、`source_task_id=task_id`                                                |
| `list_sub_issues`     | 查看当前 Issue 下的子 Issue 列表与状态                        | 仅限 `parent_issue_id = current`                                                                                                              |
| `create_sub_issue`    | 在同 Project 下创建子 Issue（支持指定状态、优先级、描述）     | 强制继承当前 `project_id` 与 `parent_issue_id`，`creator_kind="agent"`；禁止通过 MCP 自动指派 Agent；限制单次任务最多创建 10 个且父子深度 ≤ 3 |

### 6.4 Proto 协议规划（`proto/batonai/daemon/v1/issue.proto`）

全部遵循统一返回体 `{code, msg, trace_id, data}`，复用 `batonai/daemon/v1/file.proto`（`FileRef`）与 `batonai/daemon/v1/agent_conversation.proto`（`PathRef`/`Turn`/`Message`/`Interaction`/`Reason`/`FileChange` 等，不重复定义），划分为 4 个 Connect Service：

1. **`IssueService`**：`ListStatuses`、`ListIssues`（支持 `project_id` / `parent_issue_id` / `status` / `priority` / `assignee_id` / `label_ids` / `include_archived` / `after_list_seq`；当 `after_list_seq > 0` 时忽略筛选条件全量返回增量行以防跨列/移出漏同步）、`GetIssue`、`CreateIssue`、`UpdateIssue`（带可选 `expected_revision`）、`MoveIssue`（改状态 + 拖拽 `position`）、`BatchUpdateIssues`（单写事务原子提交，上限 100 条，逐条运行自动触发规则）、`ArchiveIssue` / `RestoreIssue` / `DeleteIssue`、`GetProjectIssueStats`、`ListLabels` / `CreateLabel` / `UpdateLabel` / `DeleteLabel` / `SetIssueLabels`。
2. **`IssueCommentService`**：`ListComments`、`CreateComment`、`UpdateComment`、`DeleteComment`、`ResolveComment`（含 `bool resolved` 支持解除解决）、`ListActivities`。
3. **`IssueTaskService`**：`ListIssueTasks`、`GetIssueTask`、`RunIssue`（手动触发）、`RerunIssue`（支持 `fresh_session`）、`CancelIssueTask`、`ListTaskTurns`、`ListTaskEvents`、`ReadTaskTurn`、`ReadTaskChange`、`AnswerIssueInteraction`（支持恢复 detached interaction）、`InspectIssueWorktree`、`RemoveIssueWorktree`。
4. **`IssueToolService`**（挂在 `ToolRoutes`，仅本机 MCP 内部调用）：RPC 统一加 `Tool` 前缀避免与 `IssueService` 同包 `GetIssueRequest` 冲突：`ToolGetIssue`、`ToolListIssueFiles`、`ToolUpdateIssueStatus`、`ToolAddComment`、`ToolListSubIssues`、`ToolCreateSubIssue`。

---

## 7. 整体 Daemon 集成与执行状态机

### 7.1 组合根装配与启动顺序（`daemon/cmd/daemon/composition.go`）

```text
lifecycle.Unit 启动顺序（停止时自动逆序）：
  1. store
  2. process
  3. stream
  4. agentrun
  5. infra/asyncjobqueue     ← 全局并发槽位提升至 32（对齐 DefaultMaxRunningTurns = 30）
  6. modules/agentconversation
  7. infra/agentmemory
  8. infra/credential
  9. modules/agent
 10. modules/issue-recover   ← 新增（仅调用 execution.RecoverAll 结算重启残留的 preparing/running 行，不投递队列）
 11. httpserver              ← 放开流量并初始化 Addr()/Certificate()
 12. modules/issue-dispatch  ← 新增（httpserver 就绪后，调用 execution.DispatchQueued 唤醒所有 queued 任务，杜绝 Addr()/Certificate() 数据竞态）
```

> 注：`infra/worktree` 与 `modules/project` 无后台协程与启动期恢复需求，作为普通 Wire provider 注入，不额外占位 `lifecycle.Unit`；`modules/issue` 拆成 `RecoverUnit` 与 `DispatchUnit` 两个 `lifecycle.Starter`（遵守 `GO-LAYER-07`，不在 `modules/*` 使用 `lifecycle.Runner`）。

### 7.2 自动触发与状态流转规则（忠实对齐 Multica）

| 场景                                                    | 触发条件                                                                                      | 动作                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :------------------------------------------------------ | :-------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **创建 Issue**                                          | `assignee_kind='agent'`、Agent 未归档、`status != 'backlog'` 且 `category` 非 `done`/`closed` | 同事务插入 `issue_task(status='queued', trigger_kind='assign')`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **创建/指派到 `backlog`**                               | `status == 'backlog'`                                                                         | 停泊，不触发任务                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **变更指派人**                                          | 改为未归档 Agent 且 `status != 'backlog'` 且非终态                                            | 事务内检查 `(issue_id, agent_id)` 是否已有 `queued` 任务（`SELECT`+`INSERT` 去重），无则插入 `queued` 任务                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **变更状态（移出 `backlog`）**                          | `prev == 'backlog'` 且 `next` 为非 `backlog` 非终态、且已指派 Agent                           | 同上插入 `issue_task(status='queued', trigger_kind='status')`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **变更状态（进入 `done`/`cancelled`/`backlog`）或归档** | 移入终态/停泊区或 `ArchiveIssue`                                                              | 取消该 Issue 下所有 `queued` 与 `preparing` 任务；若存在 `running` 任务且 `task.id != callerTaskID`（防止 Agent 经 MCP 切 `done` 时自杀中断），则调用 `agentrun.Interrupt(sessionID, turnID)` 中断                                                                                                                                                                                                                                                                                                                                                                                        |
| **用户发表评论**                                        | Issue 已指派未归档 Agent（任意状态均触发，不因 `backlog` 阻塞）                               | ① 目标 Agent 正在 `running` 本 Issue → 事务提交后调 `agentrun.Steer(sessionID, turnID, ...)` 注入运行中的 Turn；若 `Steer` 返回 `ErrNoRunningTurn`/`ErrUnknownSession`（Turn 刚启动或刚结束的竞态窗），自动回退执行短写事务入队/合并为 `comment` 任务并唤醒队列；<br>② 目标 Agent 已有 `queued` 任务（或正在 `preparing`）→ 若有 `queued` 则将 `comment_id` 追加到 `coalesced_comment_ids` 合并；否则新插入 `queued` 任务（待 `preparing` 任务结算后自动接续）；<br>③ 否则新插入 `issue_task(status='queued', trigger_kind='comment')`，默认续用同 Agent 在本 Issue 的上一个 `session_id` |
| **手动 Run / Rerun**                                    | 用户显式触发                                                                                  | `Rerun` 先取消该 Issue 的 `queued`/`preparing` 任务并中断 `running` 任务，再按 `fresh_session` 标志入队                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### 7.3 三段式无写事务内 IO 执行链路

```text
Step 0 [写入路径 WriteTx]
  落库 issue / comment / activity + 插入 issue_task(queued) + 递增 list_seq
  └─ AfterCommit(WithoutTx): 推 stream.Hub + asyncjobqueue.Enqueue("issue-agent:" + agentID)

Step 1 [Agent 分发器 "issue-agent:" + agentID — 快速短 WriteTx 循环]
  - 查 agent.Config.MaxConcurrentTasks（默认 6）与当前 status IN ('preparing','running') 数量
  - 计算可用名额 slots = maxConcurrent - activeCount；<= 0 则直接返回
  - 按 queued_at ASC 扫描该 agent 的 queued 任务，跳过其 issue_id 已存在 preparing/running 任务的条目（由唯一索引 issue_task_active_unique 兜底）
  - 一次抢占至多 slots 条任务，原子 CAS: status = 'queued' → 'preparing'
  └─ 事务外对每条已抢占任务投递独立并发作业 asyncjobqueue.Enqueue("issue-task:" + taskID)（避免单任务 git worktree add 阻塞同 Agent 其他任务）

Step 2 [单任务准备 "issue-task:" + taskID — 零 DB 锁，允许外部 IO]
  1) 读 Agent 定义、Skills（agent.Skills.SkillsForLaunch）、只读记忆索引（agent.Memory.GetMemoryIndex）
  2) 解析工作目录与模式：
     - 优先取 issue.cwd（若指定：先 worktree.Probe，带 HEAD 的 Git 仓走 worktree，否则走 in_place）；为空则取 project 的第一个 project_resource 及其 execution_mode
     - 若 execution_mode == 'worktree'：
         调 infra/worktree.Ensure(repoPath, issue.ID, "baton/issue-" + strconv.Itoa(issue.Number))
         （非 Git 或无 HEAD → Fail-Closed 失败结算该 task）
     - 若 execution_mode == 'in_place'：
         向执行层 inPlaceLocks[realPath] 尝试获取槽位；若已被其他任务占用，将 task.AgentID 注册进 waiters 集合，并进入短 WriteTx 回退：若同 (issue_id, agent_id) 已有更新的 queued 行则把 coalesced_comment_ids 合并过去并将当前 task 标为 cancelled，否则安全回退为 queued
     - 若均为空：确保创建 ~/.baton/workspaces/issues/<issue_id>/
  3) 确定/复用的 session_id（首次可先分配 session 决策或在 Step 3 创建），构造 Launch：
     - CreateInput.Home = filepath.Join(paths.Data(), "agents", agentID, "home", string(provider))
     - CustomArgs 仅在 session.Provider == agent.Config.Provider 时透传
     - 注入 MCP server "batonai_issue"（Command: executable, Args: ["mcp", "issue"]，拒绝用户 MCPConfig 覆盖该名），凭据 subject = "issue-tool:" + issueID + ":" + sessionID，Launch.AllowedTools 自动放行全部 6 个 mcp__batonai_issue__*
  4) 拼装 Prompt Brief（Issue 编号/标题/描述、项目与 Worktree 分支说明、附件清单、记忆索引、触发/合并评论内容）
  ※ Step 2 任一步出错：Short WriteTx 标记 issue_task 为 failed(error_code, error_msg)、释放路径槽并唤醒 waiters、记 issue_activity、推 WS 并唤醒 "issue-agent:" + agentID。

Step 3 [原子启动 WriteTx + Followup]
  - 二次原子校检（CAS 防僵尸启动）：确认 task.status == 'preparing'、issue.archived_at IS NULL、issue.status 对该 trigger_kind 仍可执行、assign/status 触发时 issue.assignee_id == task.agent_id；任一不满足则中止、标为 cancelled（若已取消则不覆写）并释放 in_place 槽位
  - 决定 session：若 !force_fresh_session 且本 Issue 存在同 agent + 同 provider + 同 cwd 的历史 session_id → 复用；否则调 agentrun.Create(Owner{Kind:"issue", ID:issue.ID}, Home: ..., ...)（并在拿到最终 sessionID 后签发对应 MCP token 注入 Launch）
  - 调 agentrun.Send(ctx, sessionID, SessionInput{Text, Files, Paths, Launch, Context})，拿到 SendResult{Turn, Events, Followup}
  - 同事务更新：
      issue_task: status='running', session_id, turn_id=sent.Turn.ID, start_seq, cwd, worktree_path, branch_name, started_at
      issue:      active_task_id=task.ID, worktree_path, branch_name, list_seq++
      若 issue.status == 'todo' → 自动更新为 'in_progress'，revision++，status_revision++，写 issue_activity
      若此时 issue.status == 'in_progress'（无论是刚流转还是原本已在 in_progress）→ 写入 issue_task.status_owned_revision = issue.status_revision
  └─ AfterCommit(WithoutTx):
      推 WS（含将 sent.Events 推往 issue_task:<task_id>，因 agentrun.Send notify=false）+ 执行 sent.Followup 拉起 Claude/Codex 进程（启动期异步失败通过 Observer.OnEvents 的 TurnFailed 回调结算）
```

### 7.4 `agentrun.Observer("issue")` 回调与收尾不变量

`agentrun` 在自身写事务内同步调用 `modules/issue` 注册的 Observer（若对应 Issue/Task 已被删除返回 `sql.ErrNoRows`，记录日志并安全返回 `nil` 不触发 `recoverCallback`）：

- **`interaction.requested` / `interaction.resolved`**：同事务同步 `issue.pending_interactions` 与 `list_seq` → `AfterCommit` 推 WS。
- **`turn.completed`**：通过 `turn_id`（优先）或 `issue.active_task_id` 精确匹配对应 `issue_task`，同事务内完成结算：
  1. 根据 Turn 终态写入 `issue_task.status`（`completed` / `failed` / `cancelled`）、`ended_at`、`error_code` / `error_msg`、`result_summary`；清空 `issue.active_task_id` 与同步 `pending_interactions`；
  2. **兜底评论不变量**：若 `completed` 且 `issue_comment` 中不存在 `source_task_id = task.id` 的记录，则调用 `agentrun.ReadTurn(ctx, sessionID, turnID)` 提取最终助手文本；仅当文本非空时自动落一条 `issue_comment`（`author_kind='agent'`, `source_task_id=task.id`；若为评论触发则挂 `parent_id = COALESCE(trigger.parent_id, trigger.id)` 保持单层线程）；
  3. **防覆盖自动流转**：若 `completed` 且 `issue.status == 'in_progress'` 且 `issue.status_revision == task.status_owned_revision`（编辑标题/描述/标签/附件只增 `revision` 不增 `status_revision`，不受误伤；仅当用户或 Agent MCP 改过状态才放弃自动流转），自动流转到 `in_review` 并写 `issue_activity`；
  4. **`AfterCommit`**：释放 `in_place` 路径槽位并取出所有 `waiters` → 若 `issue.archived_at != nil && issue.worktree_path != ""` 则顺带延迟清理 worktree → 推 WS → 唤醒 `"issue-agent:" + agentID` 及每个 `waiterAgentID`。

### 7.5 重启恢复与 Worktree 回收

- **`execution.RecoverAll`（Daemon 启动时，位于 `httpserver` 之前）**：
  1. 扫描 `issue_task` 中遗留的 `preparing` / `running` 行，结合 `agentrun.ListRecoverable("issue")` + `agentrun.Recover` 将未完成 Turn 结算；
  2. 遗留 `issue_task` 标为 `failed`（`error_code = agent_daemon_restarted`），清空 `issue.active_task_id`，将 `issue.pending_interactions` 与 `agentrun.Recover` 后实际的 `session.PendingInteractions` 保持同步（不再盲清，且 `AnswerIssueInteraction` 支持处理 `DetachedInteractions` 续跑），记一条 `issue_activity(actor_kind="system", action="task.failed")`；
  3. 若 Issue 仍停在 `in_progress` 且 `status_revision == status_owned_revision`，保持现状并在活动流标明可重跑。
- **`execution.DispatchQueued`（Daemon 启动时，位于 `httpserver` 之后）**：
  - 查询所有 `status = 'queued'` 的去重 `agent_id`，在 `httpserver` 初始化完成 `Addr()`/`Certificate()` 后安全投递至 `asyncjobqueue`。
- **Worktree 清理时机**：
  - 单轮执行完**保留 worktree**（方便用户 review diff、评论追问直接续跑）；
  - 显式调用 `RemoveIssueWorktree` 时，若该 Issue 存在 `preparing`/`running` 任务则返回 `ErrTaskActive`（`207019`）；
  - `ArchiveIssue` 先取消 `queued`/`preparing` 并中断 `running` 任务：若无正在停止的 `running` 任务则立即在 `AfterCommit` 中调用 `worktree.Remove`，若有则由 `turn.completed` 回调延迟清理；
  - `DeleteIssue` 在 `AfterCommit` 中先执行 `agentrun.Delete` 的 `Followup` 关闭进程，再执行 `worktree.Remove`；所有清理均**保留本地 git 分支**。

---

## 8. 分阶段实施计划与验收门槛（执行 B 时按此推进）

每阶段独立闭环、全部通过 `make check`（`wire-check`、`sqlc-check`、`goarch`、`arch-check`、`index-check`、`codes-check`、`golangci-lint`、`go test -race`、`deadcode`）与 `pnpm gen:proto`：

| 阶段                                                       | 核心交付物                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 关键测试验收                                                                                                                                                                                                                                                                                                                                                                                                        |
| :--------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Phase 1：底座与 Project 模块**                           | 1. `shared/home` 增加 `Worktrees()` / `IssueWorkspaces()`；`asyncjobqueueimpl` 全局槽位提至 32<br>2. `shared/errs/prefixes.json` 登记 `207`/`208`/`209` 并运行 `make gen-codes`<br>3. `modules/agent` 全链路透出 `MaxConcurrentTasks`（`contract`、`agent.proto`、`queries.sql`、`agent_repo.go`、`definition.go`、`service/mapping.go`）<br>4. 实现 `infra/worktree`（`worktree.go` + `worktreeimpl/` + `worktreetest/`）<br>5. 新增 `0025_project.sql`、`proto/batonai/daemon/v1/project.proto`、实现 `modules/project`；更新 `rules_sql.go`、`daemon/sqlc.yaml`、`wire.go`、`composition.go` 并运行 `pnpm gen:proto` / `make sqlc` / `make wire` / `make gen-index` | 1. `worktreeimpl` 真实临时 Git 仓库集成测试（普通仓、子目录、并发锁、非 Git Fail-Closed、无 HEAD Fail-Closed、路径越界/非法 OwnerID 拦截、分支保留清理）<br>2. `modules/project` 纯内存单测 + Daemon 级 Connect 集成测试<br>3. `make check` 全绿                                                                                                                                                                    |
| **Phase 2：Issue 看板、状态目录、评论与附件**              | 1. 新增 `0026_issue.sql` 与 `proto/batonai/daemon/v1/issue.proto`（复用 `file.proto`/`agent_conversation.proto`，`IssueToolService` 加 `Tool` 前缀）<br>2. 实现 `modules/issue` 的 `board` / `label` / `comment` / `storage`（`filestore` 事务内 `Release+Retain` 联动、软删释放）与 `IssueService` / `IssueCommentService`<br>3. 注册 `OnProjectDelete` 回调解绑 Issue 与项目标签；接入 `stream.Hub` 增量推送（含删除 `list_seq`）与 `GetProjectIssueStats`；更新 `rules_sql.go`、`daemon/sqlc.yaml`、`wire.go`、`composition.go`                                                                                                                                     | 1. `board` / `label` / `comment` 纯内存单测（乐观锁冲突、`status_revision`、拖拽 `position` 重排、7 内置状态校验、父子防环、有回复软删占位、附件 `Release+Retain`）<br>2. Daemon 级 CRUD / Batch / 附件持久化 / `DeleteProject` 联动集成测试<br>3. `make check` 全绿                                                                                                                                                |
| **Phase 3：自动触发、执行引擎、Worktree 联动与 Issue MCP** | 1. 实现 `biz/trigger`（Multica 触发矩阵）与 `biz/execution`（双层分发器、`max_concurrent_tasks`、`in_place` 路径锁与等待者唤醒、`preparing` 并发保护与 Step 3 二次 CAS、Worktree 准备、Session 热复用 + `Home` 隔离、`Steer` 失败回退、`Observer` 回调与 `source_task_id` 兜底评论、`RecoverAll` + `DispatchQueued`）<br>2. 实现 `IssueTaskService`、`IssueToolService`、`issuemcp` 及 `cmd/daemon` `mcp issue` 子命令<br>3. 挂载 `agentrun.Observe("issue")` 与双 `lifecycle.Unit`（`RecoverUnit` / `DispatchUnit`）                                                                                                                                                  | 1. `trigger` 与 `execution` 纯内存单测（`backlog` 停泊、移出触发、评论 Steer/回退/合并/续跑、`in_place` 互斥唤醒、MCP 切 `done` 不自杀、兜底评论、`status_revision` 防覆盖流转）<br>2. 使用 `scripted` provider 的 Daemon 端到端集成测试（真实 Worktree 创建、Issue MCP 反控更新状态/发评论、审批卡 Interaction、`max_concurrent_tasks` 排队、`DeleteIssue` 清理 Session、Daemon 重启恢复）<br>3. `make check` 全绿 |
