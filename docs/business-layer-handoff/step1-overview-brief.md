# 业务层重做实施简报

来源：`docs/business-layer-design.md`（分支 `codex/t3-design-lessons`，PR #120）；现状对照 `codex/provider-modules`（PR #122）。

## 1. 实施方式和清库（B13、B12）

- **B13**：新旧实现不放在同一份代码里。`main` 保持旧实现、可以发布；新实现在集成分支 `codex/business-layer` 上做，每步一个 PR 合进集成分支，全部完成后合回 `main`，这次合并就是切换。原因：新旧的包路径、表名和 proto 服务名都相同。`main` 定期合入集成分支，`main` 上对旧模块的修复要对照 §9 判断新实现里要不要重做。
- **旧测试**：`daemon/cmd/daemon/*_test.go`（约 6000 行，经由 RPC 测）和旧模块内部的测试（约 4100 行）在第 1 步只停用、不删除。对应能力重建的那一步把它们改写到新实现上并重新启用。**这一步对应的旧测试全部改写并通过，这一步才算完成。**
- **B12 清库**：整个库换一条新的基线迁移（编号和旧序列分开，例如从 `0100` 起），旧迁移文件从仓库删除。启动时发现库的版本属于旧序列，就先清理再建库。直接删除，不做备份，不可恢复，切换版本的说明里要写明。
  - 清掉：`~/.baton/data` 下的全部内容（数据库、迁移备份、`files/`、`agents/` 下各定义的 `Home`、记忆、会话快照），`~/.baton/worktrees`，`~/.baton/workspaces/issues`。
  - 保留：`~/.baton/workspace`（默认目录）、`tls`、`logs`、`run`、配置文件。用户选的工作目录不动。
  - 基线里没有 `im_*`、`issue_*`、`project*`，所以 `im`、`issue` 的代码只能一起删除（B11）。

## 2. 实施步骤（§10）

每步之后跑 `make check`；改了 proto 的步骤再跑 `pnpm gen:proto`、`pnpm breaking:proto`。

| 步  | 改什么                                                                                                                                                                                                                                                                                                                                                            | 依赖                                        | 验证                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | 清场和下层：建新基线迁移（表按 §12）；从组合根摘掉并删除旧的 `agentconversation`、`agent`、`delegation`、`im`、`issue`；前端屏蔽对应入口；`agentrun` 收缩为只调度 provider（去掉存储、队列和回调）；三个 provider 拆成 `infra/providers/*`，共用工具移到 `adapterkit`（B19）                                                                                      | 无（provider 拆分已由 PR #122 完成，见 §7） | `make check`；用脚本化的假 provider 测 `agentrun` 的打开、恢复、收发、打断、进程退出、并发上限 |
| 2   | `agentconversation`：12 张表和存储（按 §12.1 重写原 `agentrunimpl` 的会话、轮次、事件、队列、交互、后台任务，含 B16、B17、B18、B20、B21）；创建、建子会话（含子会话再建子会话）、提交、队列、回答、停止、读取、推送、列表、置顶、归档、删除、启动恢复；创建时的钩子和准备一轮的钩子（此时还没有登记方）；上下文压缩、引用；原 `sessioncontext` 的读会话和可靠提交 | 1                                           | §9 清单逐条有测试；`batonctl` 实例里主会话能完整对话，重启后接着原生会话继续                   |
| 3   | `agent`：定义（含内置助理 `router`）、技能、`Home`；登记创建时的钩子和“定义”这一部分（`TurnSource`）                                                                                                                                                                                                                                                              | 2                                           | 主会话带上助理的说明；预设 worker 的会话带上定义的技能；定义归档后这一轮暂停                   |
| 4   | `memory`：条目、索引、回收站、记忆工具、每个会话的记忆状态；登记“记忆”部分                                                                                                                                                                                                                                                                                        | 2、3（查定义是否存在、是否归档）            | 主会话能读写助理的记忆；第二个会话下一轮收到新条目的提醒                                       |
| 5   | `delegation`：先做一层（建子会话、交回、唤醒、提问、授权、卡片），再按方案三放开第 2 层                                                                                                                                                                                                                                                                           | 2、3，以及现有的 `modules/provider`         | 方案三 §10 的验证项                                                                            |
| 6   | 前端：会话只接一个数据来源；主会话列表；子会话面板；设置里的智能体和记忆                                                                                                                                                                                                                                                                                          | 2–5 的契约和 proto                          | 另见前端方案                                                                                   |
| 7   | 切换：集成分支合回 `main`；首次启动按 §12.4 清理旧数据                                                                                                                                                                                                                                                                                                            | 1–6                                         | 用一份旧版本的数据目录启动，确认清理范围和 §12.4 一致，之后能正常新建会话                      |

## 3. 表的清单（§12.3）

基线共 23 张表（文档称已用 SQLite 实际建库验证）。

| 归属                | 表                                                                                                                                                                         | 状态                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `infra/agentrun`    | 无                                                                                                                                                                         | 去掉全部表（B19）                                                                                                       |
| `infra/filestore`   | `file`、`file_ref`                                                                                                                                                         | 保留；去掉 `file.path`、`file_ref.created_at`                                                                           |
| `modules/example`   | `example_records`                                                                                                                                                          | 保留，结构不变                                                                                                          |
| `agentconversation` | `session`、`turn`、`event`、`message`、`message_file`、`interaction`、`session_queue`、`session_submission`、`session_background_task`、`conversation_provider_permission` | 保留：从 `agentrun` 搬上来，改名，去掉 B20 列出的列；`conversation` 和两张回执表并进 `session`、`turn`                  |
| `agentconversation` | `native_session`（B17）、`session_item`（B21）                                                                                                                             | 新增                                                                                                                    |
| `agent`             | `agent`                                                                                                                                                                    | 保留；去掉 `conversation_starters`、`max_concurrent_tasks`、`permission_mode`；`provider` 可以为空；迁移里写入 `router` |
| `agent`             | `skill`、`skill_file`、`agent_skill`                                                                                                                                       | 保留；去掉 `skill.config`、`skill_file` 的两个时间、`agent_skill.created_at`                                            |
| `delegation`        | `delegation_round`、`delegation_question`、`delegation_grant`、`delegation_grant_use`                                                                                      | 保留；去掉 B20 列出的列；不建 `delegation_task`                                                                         |
| `memory`            | 无                                                                                                                                                                         | 文件存储                                                                                                                |
| 去掉                | `conversation`、`conversation_creation_receipt`、`conversation_compaction`、`delegation_task`                                                                              | 并进 `session` / `turn`（B18）                                                                                          |
| 去掉                | `agent_session`、`agent_session_list_counter`、`conversation_list_counter`、`conversation_import`、`conversation_project`、`workspace_preview_grant`                       | 智能体会话并入同一种会话；版本号改用 `session.last_seq`；导入、项目、预览不做                                           |
| 去掉                | `im_bot`、`im_binding`、`im_inbound_dedup`、`im_interaction_msg`、`im_pending_message`、`im_turn_delivery`                                                                 | IM 一期不做                                                                                                             |
| 去掉                | `issue`、`issue_*`、`project`、`project_list_counter`、`project_resource`                                                                                                  | 任务看板一期不做                                                                                                        |

### 3.1 `agentconversation` 的 12 张表（§12.1）

同一个模块内的表用 `ON DELETE CASCADE`；跨模块、指向 `infra` 的列不加外键。

**`session`**（会话本体；主会话就是 `parent_session_id` 为空）

- `id` TEXT PRIMARY KEY
- `parent_session_id` TEXT REFERENCES session(id) ON DELETE CASCADE（为空就是主会话）
- `root_session_id` TEXT（主会话为空；创建时写入，之后不变）
- `parent_item_id` TEXT（上级会话里那条入口条目）
- `agent_id` TEXT（助理是 `'router'`，通用 worker 为空；跨模块，不加外键）
- `provider` TEXT NOT NULL（下一轮想用的 provider）
- `cwd` TEXT NOT NULL
- `model` TEXT
- `reasoning_effort` TEXT
- `service_tier` TEXT
- `permission_mode` TEXT NOT NULL
- `active_native_session_id` TEXT（当前原生会话）
- `last_seq` INTEGER NOT NULL DEFAULT 0（事件序号的分配器，也是列表摘要的版本号）
- `title` TEXT NOT NULL DEFAULT ''
- `title_state` TEXT NOT NULL DEFAULT '' CHECK IN ('', 'initial', 'manual', 'generated', 'failed')
- `pinned` INTEGER NOT NULL DEFAULT 0（只用于主会话）
- `archived` INTEGER NOT NULL DEFAULT 0（只记在主会话上）
- `last_turn_sent_at` INTEGER NOT NULL（列表排序键；创建时写创建时间）
- `completion_seq` INTEGER NOT NULL DEFAULT 0（最近一次成功结束那一轮的结束事件序号）
- `read_completion_seq` INTEGER NOT NULL DEFAULT 0
- `client_request_id` TEXT（新建主会话的请求 ID，B16）
- `request_fingerprint` TEXT
- `created_at` INTEGER NOT NULL
- 索引：`session_parent (parent_session_id, created_at) WHERE parent_session_id IS NOT NULL`；`session_root (root_session_id) WHERE NOT NULL`；UNIQUE `session_request (client_request_id) WHERE NOT NULL`；`session_list (archived, pinned, last_turn_sent_at DESC, id DESC) WHERE parent_session_id IS NULL`

**`native_session`**（实际绑在哪个原生会话，B17）

- `id` TEXT PRIMARY KEY
- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `provider` TEXT NOT NULL
- `home` TEXT（为空表示用户自己的 provider 目录）
- `native_ref` TEXT（adapter 给的不透明引用；真正开始前为空）
- `status` TEXT NOT NULL CHECK IN ('pending', 'active', 'retired')
- `reason` TEXT NOT NULL CHECK IN ('initial', 'fresh_context', 'recovery', 'config_change')
- `created_at` INTEGER NOT NULL
- 索引：`native_session_by_session (session_id, provider, created_at)`

**`turn`**

- `id` TEXT PRIMARY KEY
- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `seq` INTEGER NOT NULL；UNIQUE (session_id, seq)
- `native_session_id` TEXT（这一轮在哪个原生会话里跑）
- `status` TEXT NOT NULL CHECK IN ('running', 'completed', 'interrupted', 'failed')
- `error_code` INTEGER
- `error_msg` TEXT
- `interrupt_requested_at` INTEGER
- `interrupt_code` INTEGER
- `input_tokens` INTEGER
- `cached_input_tokens` INTEGER
- `output_tokens` INTEGER
- `reasoning_tokens` INTEGER
- `cost_usd` REAL
- `context_tokens` INTEGER
- `context_limit` INTEGER
- `context_model` TEXT
- `client_request_id` TEXT（上下文压缩的请求 ID；普通的一轮为空）
- `started_at` INTEGER NOT NULL
- `ended_at` INTEGER
- 索引：`turn_native_session (session_id, native_session_id, seq)`；UNIQUE `turn_request (session_id, client_request_id) WHERE NOT NULL`；UNIQUE `turn_running (session_id) WHERE status = 'running'`（同一个会话最多一轮在跑）

**`session_item`**（一个条目一行，原地更新，B21）

- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `item_id` TEXT NOT NULL；PRIMARY KEY (session_id, item_id)
- `turn_id` TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE
- `seq` INTEGER NOT NULL（第一次出现时的事件序号，用来排序）
- `kind` TEXT NOT NULL（`assistant_text`、`reasoning`、`command`、`file_change`、`tool_call` 等）
- `status` TEXT NOT NULL（进行中、已完成、失败）
- `payload` TEXT NOT NULL（当前状态；流式输出按时间合并后再写）
- `updated_at` INTEGER NOT NULL
- 索引：`session_item_turn (session_id, turn_id, seq)`

**`event`**（短期流水：推送排序、断线补读、提交后通知；不存增量，先留一天）

- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `seq` INTEGER NOT NULL；PRIMARY KEY (session_id, seq)
- `turn_id` TEXT REFERENCES turn(id) ON DELETE CASCADE
- `item_id` TEXT
- `type` TEXT NOT NULL
- `payload` TEXT NOT NULL
- `created_at` INTEGER NOT NULL
- 索引：`event_created (created_at)`

**`message`**（只存用户发出的消息，含系统代发的唤醒、接续；B22）

- `id` TEXT PRIMARY KEY
- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `turn_id` TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE
- `kind` TEXT NOT NULL DEFAULT ''
- `text` TEXT NOT NULL
- `paths` TEXT NOT NULL DEFAULT '[]'
- `steered` INTEGER NOT NULL DEFAULT 0
- `submission_id` TEXT（来自哪条排队记录）
- `created_at` INTEGER NOT NULL
- 索引：`message_turn (session_id, turn_id)`；`message_submission (submission_id) WHERE NOT NULL`

**`message_file`**

- `message_id` TEXT NOT NULL REFERENCES message(id) ON DELETE CASCADE
- `file_id` TEXT NOT NULL（指向 `file`，不加外键）；PRIMARY KEY (message_id, file_id)
- `name` TEXT NOT NULL（附上时的文件名；类型和大小读 `file`）
- `position` INTEGER NOT NULL

**`interaction`**

- `id` TEXT PRIMARY KEY
- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `turn_id` TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE
- `item_id` TEXT
- `kind` TEXT NOT NULL CHECK IN ('approval', 'question')
- `payload` TEXT NOT NULL
- `status` TEXT NOT NULL CHECK IN ('pending', 'approved', 'declined', 'answered', 'cancelled')
- `detached` INTEGER NOT NULL DEFAULT 0（原生会话已断开，重启后仍可回答）
- `answer` TEXT
- `created_at` INTEGER NOT NULL
- `resolved_at` INTEGER
- 索引：`interaction_open (session_id, status)`

**`session_queue`**

- `session_id` TEXT PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE
- `revision` INTEGER NOT NULL DEFAULT 0（防止并发改队列）
- `paused` INTEGER NOT NULL DEFAULT 0
- `error_code` INTEGER
- `error_msg` TEXT
- `priority_target` TEXT（这一列和下面三列是“立即发送”的状态）
- `priority_turn` TEXT
- `priority_ready` INTEGER NOT NULL DEFAULT 0
- `priority_resume` INTEGER NOT NULL DEFAULT 0

**`session_submission`**

- `id` TEXT PRIMARY KEY
- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `position` INTEGER NOT NULL
- `item` TEXT NOT NULL
- `context` TEXT NOT NULL DEFAULT ''
- `system` INTEGER NOT NULL DEFAULT 0（系统发的唤醒、接续，不算用户的排队条数）
- `status` TEXT NOT NULL CHECK IN ('queued', 'attached', 'removed')
- `client_request_id` TEXT
- `request_fingerprint` TEXT
- `created_at` INTEGER NOT NULL
- 索引：`session_submission_queue (session_id, status, position)`；UNIQUE `session_submission_request (session_id, client_request_id) WHERE NOT NULL`

**`session_background_task`**

- `session_id` TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE
- `task_ref` TEXT NOT NULL（provider 给的任务标识）；PRIMARY KEY (session_id, task_ref)
- `turn_id` TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE
- `item_id` TEXT NOT NULL
- `description` TEXT NOT NULL
- `summary` TEXT NOT NULL
- `status` TEXT NOT NULL CHECK IN ('in_progress', 'completed', 'failed', 'cancelled')
- 索引：`session_background_task_turn (turn_id)`；`session_background_task_open (session_id, status)`

**`conversation_provider_permission`**（STRICT）

- `provider` TEXT PRIMARY KEY（在代码里按已登记的 provider 校验）
- `permission_mode` TEXT NOT NULL CHECK IN ('default', 'auto', 'full_access')

## 4. 契约（§12.5）

| 模块                | 契约里有什么                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 相对现有契约去掉的                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `infra/agentrun`    | 只调度 provider：登记 adapter；打开原生会话或用原生引用恢复、发送、插话、回答交互、打断、关闭；向一个接收方推归一化事件（每个原生会话内有序）和进程退出；并发上限和空位通知；模型目录、探测、技能和 MCP 列表、生成标题、用量                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 全部存储和查询（会话、轮次、事件、消息、交互、队列、后台任务），`TurnPreparation` 和 `Owner` 回调，子会话、分支、导入、`ReferencePrefix`、工作区观察                                                                                |
| `agentconversation` | 会话：`ListConversations`（按段分页）、`SearchConversations`（按标题分页）、`GetConversation`、`ListTurns`、`GetTurnNavigation`、`ListEvents`、`CreateConversation`（可以带第一条消息）、`UpdateConversation`（标题、置顶、归档）、`MarkCompletionRead`、`UpdateSettings`、`DeleteConversation`、`ListResources`、`ReadUsage`、`StopBackgroundTasks`、`ReadChange`、`CompactConversation`。队列：`GetQueue`、`Submit`、`Steer`、`InterruptTurn`、`AnswerInteraction`、`UpdateQueue`。权限：`SaveProviderPermission`。给其他模块：读会话和可靠提交（原 `sessioncontext`）、`CreateChild`、`CancelChild`、`DeleteChild`、`VerifyToken`（返回会话 ID、种类、`agent_id`）、`State`（根会话是否归档、是否在跑、队列是否暂停、是否被重启打断）、`ObserveEvents`（提交后）、`BeforeDelete`、登记创建时的钩子和 `TurnSource` | `CreateSideConversation`、`ForkConversation`、导入原生历史、`AddFolderProject`、`SetDirectory`、工作区的四个接口（`ListWorkspaceDirectory`、`ReadWorkspaceFile`、`LocateWorkspaceResource`、`GrantWorkspacePreview`）、`ToolLaunch` |
| `agent`             | 现有的定义和技能接口；新增：内置助理的 ID、某条定义在某个 provider 下的 `Home`、定义的 `TurnSource`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 全部会话接口（`SessionService`）、记忆接口                                                                                                                                                                                          |
| `memory`            | 现有的记忆管理和记忆工具接口，按定义 ID 存取；新增：记忆的 `TurnSource`、会话删除前的清理。记忆工具用会话模块签的令牌，按 `agent_id` 找记忆，并确认会话仍然存在                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | —                                                                                                                                                                                                                                   |
| `delegation`        | 现有 `Service`（`Targets`、`Create`、`Send`、`Read`、`Cancel`、`Answer`、`GetTasks`、`ListSummaries`、`AnswerQuestion`、`AnswerApproval`、`ListGrantUses`），按方案三扩展；新增委派的 `TurnSource`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 按所属模块分支的 `Owner` 种类                                                                                                                                                                                                       |

proto：`AgentConversationService` 保留，去掉分支、旁支、导入的方法；`AgentSessionService` 去掉；`AgentService`、`SkillService`、`AgentMemoryService`、`MemoryToolService` 和委派的两个服务保留。删方法是破坏性改动，`pnpm breaking:proto` 按“不保留历史、前端同步改”处理。

## 5. 重写时要对照的现有行为（§9）

新实现要逐条保留，并用测试覆盖：

- 提交：校验内容、重复附件、路径和设置；请求回执；立即发送的优先级；队列的替换、移除、恢复。
- 交互：先到的回答生效，后到的得到“已关闭”；已脱离的提问在恢复后仍可回答。
- 事件：标题的生成规则；批次过大时客户端按游标补读；推送只在提交后发出。
- 归档：归档后不能提交，准备一轮时暂停，不生成标题。
- 恢复：启动时逐个恢复被打断的会话；被重启打断的主会话等用户点“继续”。
- 钩子失败的影响面：钩子也跑在 provider 回调的事务和容量补位的任务里，登记方出错会让普通对话暂停，所以登记的实现只能读，且不能返回可恢复的错误。
- 业务状态码：已登记的 `201xxx`、`206xxx`、`214xxx` 编号不改、不复用，模块重做后沿用。

## 6. 阻塞实施步骤的待确认项（§11）

AGENTS.md 要求新增词汇之前先确认，所以第 4 项挡住第 1–5 步。

| §11 项                                  | 内容                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 阻塞的步骤                            |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| 1 并存的形式（B13）                     | 讨论时说的是“新模块放在旧模块旁边”，正文写成了“分支上并存”。这一项没定，集成分支的做法就定不下来                                                                                                                                                                                                                                                                                                                                                       | 第 1 步开始之前（因而全部步骤）       |
| 2 删除 `im`、`issue` 的代码（B11、B12） | 原先定的是屏蔽入口，换基线之后只能删除                                                                                                                                                                                                                                                                                                                                                                                                                 | 第 1 步                               |
| 4 新词                                  | `infra/providers`、`adapterkit` 目录名和新表名、列名、取值进第 1 步的基线；`native_session.status`/`reason` 的取值、`session` 的新列、`session_submission.system`，以及 `session.updated` 改作“会话摘要变了”的词冲突在第 2 步；内置定义 ID `router` 在第 3 步；模块名 `memory` 在第 4 步；`delegation_round.cancelled`/`reported`，以及取代 `Profile`、`ToolProfile` 的 `TurnSource`、`TurnInput`、`TurnPart`、`LaunchPart`、`LaunchTool` 在第 2、5 步 | 第 1–5 步                             |
| 13 provider 模块的目录名（B19）         | 如果改叫 `infra/runtimes/*` 之类的名字，PR #122 的目录要重做                                                                                                                                                                                                                                                                                                                                                                                           | 第 1 步                               |
| 7 记忆的业务状态码                      | 沿用 `agent` 的 `206` 段，还是另登记一段                                                                                                                                                                                                                                                                                                                                                                                                               | 第 4 步（要先在 `shared/errs` 登记）  |
| 9 插话是否带请求 ID（B16）              | 决定 `Steer` 的契约和 proto；前端是否也走发件箱                                                                                                                                                                                                                                                                                                                                                                                                        | 软阻塞第 2 步的 `Steer` 契约和第 6 步 |

不阻塞的项：3（钥匙串，只影响以后把主会话切到 `Home`）；5 和 12（文档写“实现时定”，分别在第 2、5 步内定）；6、8、11（一期不做）；10（已定）。

## 7. 现有表和新表的对应（PR #122 的工作树）

工作树是 `/Users/vision004/batonai-provider-modules`，以下路径都相对 `daemon/internal/`。PR #122 只搬了 provider：`infra/providers/{claude,codex,antigravity,scripted}`（`scripted` 是 dev 构建下回放场景文件的假 provider，可用于第 1 步的验证）和 `infra/agentrun/adapterkit/`。`agentrunimpl` 里仍然保留全部存储、队列和回调，`infra/sessioncontext/` 也还在，所以第 1 步的“`agentrun` 收缩”还没做。

- `agentrunimpl` 的 sqlc：`infra/agentrun/agentrunimpl/persistence/{queries.sql,models.go}`，读写 `session`、`turn`、`event`、`message`、`message_file`、`interaction`、`agentrun_queue`、`agentrun_submission`、`agent_background_task`。
- `conversation*` 的 sqlc：`modules/agentconversation/internal/data/persistence/queries.sql`。
- 迁移在 `infra/store/migrations/` 下，用 `//go:embed *.sql` 打包，所以 `pending/0004_agent_session.sql` 不会被执行。

| 新表                               | 现有的表（迁移文件 → sqlc 所在）                                                                                                                                                                                                                                                                                                                      | 主要差异                                                                                                                                                                                                                                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session`                          | `session`（`0004_agent_session.sql`；`0005` 加 `home`，`0019` 加 `background_tasks`，`0023` 加 `kind`、`parent_*`，`0030` 删 `running_delegations`）→ agentrunimpl；`conversation`（`0004`，后续改动在 `0007`、`0008`、`0011`、`0012`、`0014`、`0016`、`0020`、`0024`、`0029`、`0033`）→ agentconversation；`conversation_creation_receipt`（`0010`） | 合并成一张表。去掉 `owner_kind`、`owner_id`、`kind`、`instructions`、`create_*`、`active_turn_id`、`pending_interactions`、`background_tasks`、`updated_at`，以及 `conversation` 的 `queue_count`、`list_seq`、`last_message_preview`、side/fork/project 列；`native_ref`、`handle`、`home` 移到 `native_session` |
| `native_session`                   | 无独立的表；现在是 `session.native_ref`、`handle`、`home`                                                                                                                                                                                                                                                                                             | 新增                                                                                                                                                                                                                                                                                                              |
| `turn`                             | `turn`（`0004`；`0017` 加 context 列，`0023` 加 `interrupt_code`）→ agentrunimpl；`conversation_compaction`（`0015`）                                                                                                                                                                                                                                 | 去掉 `native_turn_ref`、`last_turn_seq`；加 `native_session_id`、`client_request_id` 和 `turn_running` 唯一索引                                                                                                                                                                                                   |
| `session_item`                     | 无；条目状态现在靠 `event`（`item_id` + `final`）回放得出                                                                                                                                                                                                                                                                                             | 新增                                                                                                                                                                                                                                                                                                              |
| `event`                            | `event`（`0004`）→ agentrunimpl                                                                                                                                                                                                                                                                                                                       | 去掉 `turn_seq`、`final`；改为短期流水，按时间清理                                                                                                                                                                                                                                                                |
| `message`                          | `message`（`0004`；`0023` 加 `kind`）→ agentrunimpl                                                                                                                                                                                                                                                                                                   | 去掉 `role`；`submission_id` 改为可以为空并加索引                                                                                                                                                                                                                                                                 |
| `message_file`                     | `message_file`（`0004`）→ agentrunimpl                                                                                                                                                                                                                                                                                                                | 去掉 `mime_type`、`size`                                                                                                                                                                                                                                                                                          |
| `interaction`                      | `interaction`（`0004`）→ agentrunimpl                                                                                                                                                                                                                                                                                                                 | 去掉 `resume_turn_id`                                                                                                                                                                                                                                                                                             |
| `session_queue`                    | `agentrun_queue`（`0029_agentrun_queue.sql`；`0030` 加 `hidden_count`）→ agentrunimpl                                                                                                                                                                                                                                                                 | 改名；去掉 `queued_count`、`hidden_count`                                                                                                                                                                                                                                                                         |
| `session_submission`               | `agentrun_submission`（`0029`；`0030` 加 `context`）→ agentrunimpl                                                                                                                                                                                                                                                                                    | 改名；去掉 `message_id`，加 `system`                                                                                                                                                                                                                                                                              |
| `session_background_task`          | `agent_background_task`（`0019_agent_background_tasks.sql`）→ agentrunimpl                                                                                                                                                                                                                                                                            | 改名；`native_id` 改叫 `task_ref`                                                                                                                                                                                                                                                                                 |
| `conversation_provider_permission` | 同名表（`0013`）→ agentconversation                                                                                                                                                                                                                                                                                                                   | 去掉写死 provider 名字的 CHECK                                                                                                                                                                                                                                                                                    |
| `delegation_*` 四张                | `0032_delegation.sql` → `modules/delegation/internal/data/persistence/`                                                                                                                                                                                                                                                                               | `delegation_task` 不建；去掉 B20 列出的列                                                                                                                                                                                                                                                                         |
| `agent`、`skill*`                  | `0006_agent.sql`（`0022` 加 `conversation_starters`）→ `modules/agent/internal/data/persistence/`                                                                                                                                                                                                                                                     | 见第 3 节                                                                                                                                                                                                                                                                                                         |
| `file`、`file_ref`                 | `0002_file.sql` → `infra/filestore/filestoreimpl/persistence/`                                                                                                                                                                                                                                                                                        | 去掉 `file.path`、`file_ref.created_at`                                                                                                                                                                                                                                                                           |

文档自身的不一致：B19 正文写“10 张会话表加 `conversation_provider_permission` 共 11 张”，§1、§3、§12.1 是 12 张（B21 后来加了 `session_item`），以 12 张为准。B3、B17、B18 里“`agentrun` 改几处”的说法已被 B19 改为在会话模块里实现。
