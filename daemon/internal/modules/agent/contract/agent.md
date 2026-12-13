# modules/agent

[agent.go](agent.go) 定义智能体定义与技能目录模块（`modules/agent`）的契约。本模块拥有 `agent`、`skill`、`skill_file`、`agent_skill` 4 张表，不持有会话数据，也不依赖 `memory` 或 `delegation`。

- **内置助理 `router`**：固定 ID `router`（由 `0101_agent_router.sql` 写入），`provider` 为 `NULL`。不可归档或恢复（返回 `100002`），`UpdateAgent("router")` 只允许修改 `instructions`，修改其他字段或技能配置返回 `100002`。`ListAgents(false)` 包含它，供设置页编辑；委派模块将其排除出目标列表。
- **预设工作智能体**：有固定 `provider`、`model`、`reasoning_effort`、`service_tier`、`instructions`、`custom_env`、`custom_args`、`mcp_config` 与技能挂载。只能归档、不能删除；归档后既有子会话仍可读可回答可删除，新委派拒绝（`206002`），新轮次挂起（`Hold`），恢复后经 `Sessions.DispatchHeld` 重新派发挂起的队列。
- **Home 与会话钩子**：`module.go` 在组装期向 `modules/agentconversation` 注册创建钩子（`RegisterCreation`）与定义槽位 `TurnSource`（`SlotDefinition`）。一期主会话 `Home` 为空（由 `routerHome` 开关控制）；预设工作智能体使用 `<data>/agents/<agentID>/home/<provider>`；通用工作智能体无定义、无 `Home`。
- **MCP 保留名**：`batonai_memory` 与 `batonai_delegation` 为 daemon 内置工具名，禁止在 `mcp_config` 中声明（`206008`）。
