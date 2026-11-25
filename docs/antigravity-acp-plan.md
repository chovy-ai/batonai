# Antigravity ACP 接入方案

本文档定义 BatonAI 接入 Antigravity ACP（`agy acp --stdio`）的全链路架构、协议映射、边界策略、代码目录及运行时目录设计。

方案基线为 `origin/main`（`3497731`，含 daemon 业务模块微服务纵切重构），实测目标 CLI 为本机 `agy` `1.5.17`。参考 [架构文档](architecture.md) §9.3.2、§9.3.14–9.3.16、§9.3.19、§9.3.24、§9.3.26–9.3.27、§9.8、§9.9–9.10。

---

## 1. 目标与范围

- **接入范围**：Daemon + 前端全链路（普通对话、智能体定义与运行、委派子任务、UI 图标与筛选）。
- **命名规范（对齐 §9.8 词汇表）**：
  - Provider 常量：`ProviderAntigravity Provider = "antigravity"`
  - `daemon.json` 配置键：`agents.antigravity.path`
  - `ListProviders` 展示命令：`agy acp`
  - 前端展示名：`Antigravity`
  - 共享图标组件：`AntigravityLogo`（位于 `@batonai/ui/icons`）
- **明确不做**：
  - 原生历史导入（Import）一期暂不开放 `antigravity`（因 ACP `1.5.17` 暂不支持 `session/fork`，无法在不污染原会话的前提下创建独立历史分支）。
  - 不新增或修改任何 SQLite 数据库表结构与迁移文件。

---

## 2. 本机 `agy acp --stdio` 协议实测基线（v1.5.17）

| 能力           | ACP 方法 / 字段                                               | 实测结果                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 握手           | `initialize`                                                  | `protocolVersion: 1`，`promptCapabilities: { image: true, audio: false, embeddedContext: true }`，`sessionCapabilities: { resume, close, load, list, additionalDirectories }`，`_meta.antigravity: { tier: true, systemPrompt: { append: true } }` |
| 模型与推理强度 | `session/new` 返回 `configOptions` + `models.availableModels` | `configOptions` 原生拆分 `model` 与 `thought_level`（`low` / `medium` / `high` / `xhigh`），`availableModels` 列出完整 `model-effort` 组合；`session/set_config_option` 切换模型后 `thought_level` 动态更新                                        |
| 权限模式       | `modes` / `session/set_config_option(mode)`                   | `default`、`accept-edits`、`auto`、`plan`                                                                                                                                                                                                          |
| 权限审批       | 服务端请求 `session/request_permission`                       | 携带 `toolCall` 与 `options`（`allow_once` / `reject_once`），客户端回复 `{ outcome: { outcome: "selected", optionId } }` 或 `{ outcome: { outcome: "cancelled" } }`                                                                               |
| 执行与流式事件 | `session/prompt` + `session/update`                           | 推送 `agent_message_chunk`、`agent_thought_chunk`、`tool_call`、`tool_call_update`、`usage_update`（`used` / `size`）、`session_info_update`（`title`）；返回 `{ stopReason, usage }`                                                              |
| 取消           | `session/cancel`                                              | 通知取消当前进行中的 `session/prompt`                                                                                                                                                                                                              |
| 恢复           | `session/resume`                                              | 静默恢复会话（不回放历史），支持透传 `mcpServers` 与 `_meta.antigravity.systemPrompt.append`                                                                                                                                                       |
| 独立技能目录   | 启动参数 `--gemini-dir <dir>`                                 | 隔离技能目录同时保持默认 `--app-data-dir`，自动复用本机 Google 登录态                                                                                                                                                                              |
| 原生分叉       | `session/fork`                                                | 返回 `-32601 Method not found`（不支持）                                                                                                                                                                                                           |

---

## 3. Daemon 架构与协议映射

### 3.1 分层约束

- 业务模块（`modules/provider`、`modules/agent`、`modules/agentconversation`）只依赖 `infra/agentrun` 契约，不引用 `agentrunimpl/antigravity`。
- 只有组合根 `cmd/daemon`（`dev_disabled.go`、`dev_enabled.go`）装配 `antigravity.New(...)`。
- 所有子进程经 `infra/process` + `adapter.Child` 启动；所有 goroutine 经 `shared/safego`；时间与 ID 注入 `clock.Clock` / `idgen.Generator`；日志与 stderr 经 `adapter.ProviderRedactor` 脱敏。

### 3.2 `agentrunimpl/antigravity` Adapter 设计

#### 进程与连接模型

- **普通对话**：复用全局共享常驻 `agy acp --stdio` 进程（对标 `codex app-server`），实现 `adapter.Stopper` 随 daemon 优雅退出。进程意外退出后，活跃轮次先结轮次再发 `session.failed`，下次发送经 `NativeRef` 自动 `session/resume` 恢复。
- **智能体会话**（`spec.Home != ""` 或进程级 `Launch` 配置）：启独占 `agy acp --stdio --gemini-dir <home>` 进程，经 `adapter.Homes` 串行准备目录与落盘技能，空闲随连接回收。

#### 探测与模型目录

- `Probe`：经 `adapter.Executable` 按 `daemon.json` → `PATH` → login shell 查找 `agy`，执行 `agy --version` 并校验最低版本 `1.5.0`。
- `Models`：经共享 ACP 进程打开临时 `session/new`，读取 `configOptions`（`model` / `thought_level`）与 `models.availableModels`，为每个模型精确组装 `ReasoningEfforts` 与 `DefaultReasoningEffort`，随即 `session/close`。

#### 会话生命周期与轮次成对保证（§9.3.15 / §9.3.16）

- `Open`：新建调用 `session/new`，恢复调用 `session/resume`（均透传 `cwd`、`mcpServers`、`_meta.antigravity.systemPrompt.append`）；完成后发 `EventSessionUpdated` 持久化 `NativeRef`。
- `Send`：
  1. 先**同步**校验并经 `session/set_config_option` 应用本轮 `Model`、`ReasoningEffort`（非法参数直接返回错误、不发 `turn.started`）；
  2. 发出 `EventTurnStarted`（含单调递增的合法 `TurnRef`，供 Fork 边界校验）；
  3. 经 `safego.Go` 异步发起 `session/prompt`（支持文本、图片块以及 `Input.Compact` → `/compact`），结果返回或进程崩溃时保证成对发出 `EventTurnCompleted`（绝不留下悬空 running turn）。
- `Interrupt`：对未决审批回复 `{ outcome: { outcome: "cancelled" } }`，发送 `session/cancel` 通知；超时后由 `Manager` 升级 SIGTERM / SIGKILL。
- `Steer`：返回不支持错误（ACP `session/prompt` 为单轮同步执行模型）。

#### 权限模式与免确认工具（§9.3.16 / §9.3.26 / §9.3.27）

| BatonAI `PermissionMode` | ACP `mode` | `session/request_permission` 处理                                                                  |
| ------------------------ | ---------- | -------------------------------------------------------------------------------------------------- |
| `default`                | `default`  | 命中 `Launch.AllowedTools` 自动放行，其余转为 `EventInteractionRequested`（`InteractionApproval`） |
| `auto`                   | `auto`     | 同上                                                                                               |
| `full_access`            | `auto`     | adapter 直接自动选择 `allow_once`，支持会话中途动态 `SetPermissionMode` 无需重启进程               |

- `Launch.AllowedTools` 匹配规则覆盖智能体记忆工具（`batonai_memory`）与委派工具（`batonai_delegation`），确保无需用户重复弹窗确认。

#### 事件与条目映射

| ACP 通知 / 字段                                         | BatonAI 事件 / 条目                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `agent_message_chunk`                                   | `ItemAssistantText`（`item.started` / `item.delta` / `item.completed`）          |
| `agent_thought_chunk`                                   | `ItemReasoning`（`item.started` / `item.delta` / `item.completed`）              |
| `tool_call` / `tool_call_update`（`kind == "execute"`） | `ItemCommand`（提取命令、`rawOutput`、`exit_code`）                              |
| `tool_call` / `tool_call_update`（`kind == "edit"`）    | `ItemFileChange`（提取改动文件与 diff）                                          |
| `tool_call` / `tool_call_update`（其他 `kind`）         | `ItemToolCall`（工具名、输入、输出、状态）                                       |
| `session/request_permission`                            | `EventInteractionRequested`（`InteractionApproval`），`Respond` 回写 ACP outcome |
| `usage_update` + prompt `usage`                         | `EventTurnCompleted.Usage` 与 `ContextUsage{UsedTokens, LimitTokens}`            |

#### 辅助可选接口

- `adapter.RuntimeSkillLister`：扫描 `~/.gemini/skills` 与 `~/.agents/skills`。
- `adapter.TitleGenerator`：隔离临时工作区调用轻量 `agy -p`（对齐 `claude/title.go` / `codex/title.go`）。
- `adapter.UsageReader`：读取 `_meta.antigravity.tier` 返回 `AccountUsage{Plan, Unavailable: true}`（前端自动优雅降级为仅显示上下文环）。

### 3.3 Fork 通用兜底方案（Provider 中性，§9.3.2 / §9.3.24）

- **Side 对话**：沿用 `modules/agentconversation` 现有 `ReferenceMessages` 机制，Antigravity 原生支持。
- **Fork 兜底**：
  - `antigravity` adapter 不实现业务提示词拼装，只通过 `adapter.ErrNativeForkUnsupported`（或能力探测）表明不支持原生 `session/fork`。
  - `agentrunimpl` 的 `Sessions.Fork` 收到原生 fork 不支持标记时，走 provider 中性兜底流程：
    1. 校验来源会话与目标轮次边界（使用 `antigravity` 产出的 `TurnRef`）；
    2. 调用 `ReferenceMessages` 截取有界历史快照，格式化为引用上下文；
    3. 以新独立原生会话开启（不共享源会话 `NativeRef`，不污染原会话），将引用上下文作为新会话的 `Instructions`（或首轮一次性上下文）保存，并照常通过 `copyForkHistory` 在 SQLite 复制完整前端展示历史；
    4. 后续重连或跨 daemon 重启时，上下文与历史均保持完整。

### 3.4 委派子任务（§9.3.27）

- `modules/agentconversation/internal/biz/delegation/delegation.go` 将 `ProviderAntigravity` 加入委派可用 provider 列表。
- `modules/agentconversation/internal/data/runtime/runtime.go` 的委派工具系统提示词加入 `"antigravity"` 说明。
- `antigravity` adapter 支持注入 `batonai_delegation` MCP 并对 `Launch.AllowedTools` 自动放行，支持 Antigravity 与 Claude / Codex 双向委派。

---

## 4. 前端全链路适配

- **`packages/data-service`**：`Provider` 联合类型与 zod schema（`providerSchema`、`agentProvider`、draft、presentation）加入 `'antigravity'`。
- **`packages/ui`**：新增纯展示组件 `AntigravityLogo` 并导出至 `@batonai/ui/icons`，接入 `conversation-composer-presets.tsx` 与 `icons.stories.tsx`；严格保持零业务逻辑。
- **`packages/features/agent-conversation`**：
  - 重构 `conversation-composer-options.ts`、`new-conversation-manager.ts`、`conversation-list-row-marks.tsx` 等处原有的二元三目判断，统一改为以 `Provider` 为键的映射表/列表遍历；
  - 列表筛选工具栏、委派卡片、文案展示与 i18n（中英文）补齐 `antigravity`。
- **`packages/features/agent`**：`agent-presentation.ts` 与智能体创建/编辑/运行时选择纳入 `antigravity`。

---

## 5. 整体工作目录设计

### 5.1 代码仓目录结构

```text
daemon/
├── cmd/daemon/
│   ├── dev_disabled.go                        # 注册 antigravity adapter
│   └── dev_enabled.go                         # 注册 antigravity adapter（dev 构建）
└── internal/
    ├── shared/config/
    │   └── config.go                          # Agents 增加 Antigravity AgentCLI + daemon.json 键校验
    ├── infra/agentrun/
    │   ├── agentrun.go                        # 新增 ProviderAntigravity = "antigravity"
    │   ├── agentrun.md                        # 词汇表与启动说明补充 antigravity
    │   └── agentrunimpl/
    │       ├── session-fork.go                # provider 中性的无原生 Fork 兜底路径
    │       ├── adapter/
    │       │   ├── adapter.go                 # ErrNativeForkUnsupported 等内部契约
    │       │   └── launch.go                  # antigravity 保留参数与环境变量校验
    │       └── antigravity/                   # 【新增】Antigravity ACP adapter 子包
    │           ├── antigravity.go             # Adapter 入口：Probe / Models / Open / Stop
    │           ├── rpc.go                     # 共享/独占 `agy acp --stdio` JSON-RPC 客户端与分发
    │           ├── conn.go                    # 单会话 Conn：Send / Respond / SetPermissionMode / Interrupt / Close
    │           ├── events.go                  # session/update 与 request_permission → 中性 agentrun.Event
    │           ├── launch.go                  # 独占进程 Home 准备、--gemini-dir 技能隔离、RuntimeSkills、MCP 转换
    │           ├── title.go                   # TitleGenerator（隔离 `agy -p`）
    │           ├── usage.go                   # UsageReader（tier 信息）
    │           └── *_test.go                  # 单测（mock ACP stdio server 覆盖全链路）
    └── modules/
        ├── provider/
        │   ├── contract/provider.go           # 导出 ProviderAntigravity
        │   └── internal/biz/provider/catalog.go
        ├── agent/
        │   ├── contract/agent.go              # 导出 ProviderAntigravity
        │   └── internal/biz/definition/validation.go
        └── agentconversation/
            ├── contract/conversation.go       # 导出 ProviderAntigravity
            ├── internal/biz/
            │   ├── conversation/unit.go       # ValidProvider
            │   ├── workspace/project.go       # 项目权限校验
            │   └── delegation/delegation.go   # 委派可用 provider 列表
            └── internal/data/runtime/runtime.go

packages/
├── data-service/src/
│   ├── agent-conversation-data/agent-conversation-data.interface.ts
│   ├── common/{daemon-response.ts,agent-response.ts}
│   ├── conversation-draft-data/impl/conversation-draft-data-service.ts
│   └── conversation-presentation-data/impl/conversation-presentation-data-service.ts
├── ui/
│   ├── src/
│   │   ├── icons.ts
│   │   ├── icons/antigravity-logo.tsx         # 【新增】AntigravityLogo 品牌图标
│   │   └── components/conversation-composer/conversation-composer-presets.tsx
│   └── stories/icons.stories.tsx
└── features/
    ├── agent-conversation/src/
    │   ├── agent-conversation/impl/new-conversation-manager.ts
    │   └── views/
    │       ├── conversation-presentation.ts
    │       ├── composer/conversation-composer-options.ts
    │       ├── list/{conversation-list-entries.ts,conversation-list-row-marks.tsx,conversation-list-toolbar.tsx}
    │       └── transcript/conversation-delegation-entry.tsx
    └── agent/src/views/shared/agent-presentation.ts

docs/
├── antigravity-acp-plan.md                    # 本文档
└── architecture.md                            # §9.8 词汇表与 §9.3.26 智能体目录说明补充 antigravity
```

### 5.2 运行时本地工作目录结构（对齐 §9.3.11、§9.3.26）

```text
用户本机目录（daemon 不修改系统 $HOME，只读继承登录态与全局技能）：
~/.gemini/
├── antigravity-cli/                           # 本机 agy 默认 app-data-dir（登录态、普通对话原生会话）
└── skills/                                    # 本机 Gemini 全局技能（供 RuntimeSkills 扫描）
~/.agents/
└── skills/                                    # 系统通用全局技能（供 RuntimeSkills 扫描）

BatonAI 数据目录（<data>）：
<data>/
├── daemon.json                                # 可选配置 agents.antigravity.path
└── agents/
    └── <agent_id>/
        ├── home/
        │   ├── claude/                        # Claude Code 智能体独立 HOME
        │   ├── codex/                         # Codex 智能体独立 HOME
        │   └── antigravity/                   # 【新增】Antigravity 智能体独立 --gemini-dir
        │       └── skills/                    # adapter.InstallSkills 原子落盘：
        │                                      #   - 智能体自有技能（重名优先）
        │                                      #   - 未被禁用的本机全局技能软链接
        ├── memory/                            # 智能体记忆（经 batonai_memory MCP 注入）
        └── sessions/<agent_session_id>/       # 对话记忆快照
```

---

## 6. 验证计划

1. **Daemon 单测与集成测试**：基于 mock ACP stdio server 覆盖 `Probe`、`Models`、`Open`/`Resume`、流式输出与思考、`ItemCommand`/`ItemFileChange`/`ItemToolCall`、`session/request_permission` 同意/拒绝/自动放行、`SetPermissionMode`、`Interrupt`、`Compact`、进程崩溃恢复、Fork 兜底、`RuntimeSkills`、`TitleGenerator`、`UsageReader` 以及各业务模块白名单测试。
2. **前端检查与测试**：`pnpm typecheck`、`pnpm lint`、受影响包的单元测试，以及 `packages/ui` 变更的 Storybook / UI 验证。
3. **真机冒烟验证**：对本机真实 `agy acp --stdio` 跑通探测、拉模型、发起对话、工具执行审批、恢复会话端到端验证。
