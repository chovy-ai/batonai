# modules/agent

[agent.go](agent.go) 定义智能体定义与技能目录模块（`modules/agent`）的契约。本模块拥有 `agent`、`skill`、`skill_file`、`agent_skill` 4 张表，不持有会话数据，也不依赖 `memory` 或 `delegation`。

- **内置助理 `router`**：固定 ID `router`（由 `0101_agent_router.sql` 写入），`provider` 为 `NULL`。不可归档或恢复（返回 `100002`），`UpdateAgent("router")` 只允许修改 `instructions`，修改其他字段或技能配置返回 `100002`。`ListAgents(false)` 包含它，供设置页编辑；委派模块将其排除出目标列表。
- **预设工作智能体**：有固定 `provider`、`model`、`reasoning_effort`、`speed`、`instructions`、`custom_env`、`custom_args`、`mcp_config` 与技能挂载。只能归档、不能删除；归档后既有子会话仍可读可回答可删除，新委派拒绝（`206002`），新轮次挂起（`Hold`），恢复后经 `Sessions.DispatchHeld` 重新派发挂起的队列。
- **Home 与会话钩子**：`module.go` 在组装期向 `modules/agentconversation` 注册创建钩子（`RegisterCreation`）与定义槽位 `TurnSource`（`SlotDefinition`）。一期主会话 `Home` 为空（由 `routerHome` 开关控制）；预设工作智能体使用 `<data>/agents/<agentID>/home/<provider>`；通用工作智能体无定义、无 `Home`。
- **MCP 保留名**：`batonai_memory` 与 `batonai_delegation` 为 daemon 内置工具名，禁止在 `mcp_config` 中声明（`206008`）。

## 校验规则与查询口径

- **Agent 校验**：
  - `Name`：去除首尾空白后非空、合法 UTF-8、不含 NUL（`ErrInvalidAgentName` `206009`）；全库唯一（`ErrAgentNameUsed` `206003`）。
  - `Description`：合法 UTF-8 且 rune 数 `<= 255`（`ErrInvalidAgentDescription` `206024`）。
  - `Avatar`：空值、已存储文件 ID，或 `emoji:<单个 emoji>`（支持符号 emoji、国旗、键帽、ZWJ 序列，非法返回 `ErrInvalidAgentAvatar` `206010`）。
  - `Provider`：必须为 `claude`、`codex`、`antigravity`、`scripted` 之一（否则返回 `ErrInvalidArgument` `100002`）。
  - `CustomArgs` / `CustomEnv` / `MCPConfig`：通过 `agentrun.ValidateLaunch` 校验且不得覆盖保留 MCP 名（`ErrInvalidAgentLaunch` `206008`）。
- **Skill 校验**：
  - `Name`：长度 `1..64`，仅允许小写 `[a-z0-9-]`（`ErrInvalidSkillName` `206006`）；全库唯一（`ErrSkillNameUsed` `206005`）。
  - 附属文件 `Files`：每个路径必须为合法本地相对路径（不含 `.`、`..`、`\`、`:`、NUL），首段不能为 `SKILL.md`（大小写不敏感），不允许大小写不敏感重名，也不允许文件与目录前缀冲突（`ErrInvalidSkillPath` `206007`）。`UpdateSkill` 传入非 nil `Files` 时整组替换。
- **查询排序与过滤**：
  - `ListAgents(archived)` 按 `(archived_at IS NOT NULL) = archived` 过滤，按 `(name, id)` 升序返回。
  - `ListSkills` 返回全部技能，按 `(name, id)` 升序，每条附带所有挂载它的智能体（包含 `enabled=false` 的暂停挂载）。
  - `SkillsForLaunch(agentID)` 仅返回该智能体 `enabled=true` 的挂载技能及其附属文件。
