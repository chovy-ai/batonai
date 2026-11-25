# 子文档 05：核心业务模块 `agent` 迁移方案

> 对应总方案 Phase 3。目标：将当前由 14 个文件堆砌在一个大 `agentimpl.Service` 下的 `agent` 模块，重构为标准的微服务式纵切模块 `daemon/internal/modules/agent/`，按子领域拆出 4 个独立业务对象与 5 个面向对象接入服务，收口 `memorymcp` 子命令并补齐纯内存单测。

---

## 1. 模块边界与资产盘点

| 维度                   | 现状                                                                                                                                                | 目标                                                                                                                                                         |
| :--------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **对外契约**           | `internal/biz/agent/{agent.go,agent.md,agenttest/}`                                                                                                 | `internal/modules/agent/contract/{agent.go,memory.go,session.go,agent.md,agenttest/}`                                                                        |
| **接入协议**           | 5 个 Connect 服务（`AgentService`、`SkillService`、`AgentMemoryService`、`AgentSessionService`、`MemoryToolService`）+ stdio MCP（`app/memorymcp`） | `internal/service/` 下 5 个独立 OO `*Service` + `internal/service/memorymcp/`；`mcp.go` 暴露 `RunMemoryMCP`                                                  |
| **专属数据表（6 张）** | `store/agent/queries.sql` 操作 `agent`、`skill`、`skill_file`、`agent_skill`、`agent_session`、`agent_session_list_counter`                         | `internal/data/persistence/{queries.sql,*.go}`，`GO-SQL-OWNER` 强守卫                                                                                        |
| **底座依赖**           | `store`、`agentrun`、`agentmemory`、`filestore`、`credential`、`httpserver`、`stream`                                                               | 全部收口到 `internal/data/` 适配器，通过 `module.go` 的 `Deps` 注入                                                                                          |
| **跨模块依赖**         | 零（不依赖其他 `modules/*`）                                                                                                                        | 保持零依赖（DAG 根节点）                                                                                                                                     |
| **生命周期**           | `agentimpl.Service` 实现 `lifecycle.Starter`（启动恢复未完成 runtime session）与 `agentrun.Observer`                                                | `module.go` 返回 `Unit: &lifecycle.Unit{Name: "agent", Service: lifecycle.StarterFunc(sess.RecoverAll)}`，并在装配时向 `agentrun` 注册轻量 `Observer` 适配器 |
| **状态码前缀**         | `206`（`206001` ~ `206024`）                                                                                                                        | `shared/errs/prefixes.json` 更新为 `daemon/internal/modules/agent/contract`                                                                                  |

---

## 2. 目标目录结构

```text
daemon/internal/modules/agent/
├── module.go                             # Deps、Module、New(Deps)：自组装 data → biz → service，挂载路由与 lifecycle.Unit
├── mcp.go                                # 暴露 RunMemoryMCP(ctx, cfg) 供 cmd/daemon/main.go 子命令调用
├── contract/                             # 唯一对外契约包（无 internal 依赖）
│   ├── agent.go                          # Service 组合接口、Definition/Skill 类型与错误码（206001~206011, 206023~206024）
│   ├── memory.go                         # MemoryService 接口、MemoryEntry/Hit/Write/Access 与错误码（206012~206017, 206020）
│   ├── session.go                        # SessionService 接口、Session/Turn/Event、推送常量与错误码（206018~206019, 206021~206022）
│   ├── agent.md                          # 词汇与行为契约说明
│   └── agenttest/mock.go                 # mockgen 生成的 contract.Service mock
└── internal/                             # Go 编译器强隔离区
    ├── service/                          # 面向对象接入层（仅做 proto ↔ biz 映射 + 参数基础校验）
    │   ├── agent_service.go              # AgentService（实现 AgentServiceHandler，持有 *definition.AgentDefinition）
    │   ├── skill_service.go              # SkillService（实现 SkillServiceHandler，持有 *skill.SkillCatalog 与 *definition.AgentDefinition）
    │   ├── memory_service.go             # MemoryService（实现 AgentMemoryServiceHandler，持有 *memory.MemoryManager）
    │   ├── memory_tool_service.go        # MemoryToolService（实现 MemoryToolServiceHandler，持有 *memory.MemoryManager）
    │   ├── session_service.go            # SessionService（实现 AgentSessionServiceHandler，持有 *session.AgentSession）
    │   ├── mapping.go                    # Agent/Skill proto 转换辅助
    │   ├── memory_view.go                # Memory proto 转换辅助
    │   ├── session_view.go               # Session/Turn/Event proto 转换辅助
    │   └── memorymcp/                    # stdio MCP 桥接（从 app/memorymcp 迁入，改引 shared/rpc/daemonclient）
    │       ├── tools.go
    │       └── transport.go
    ├── biz/                              # 纯领域逻辑层（零 SQL、零 proto、零 infra、零 shared/rpc）
    │   ├── definition/                   # 子领域 1：智能体定义与技能绑定
    │   │   ├── definition.go             # AgentDefinition 对象 + 所需 Repo/AvatarStore（Get/Retain/Release）/Tx/Clock/ID 接口
    │   │   ├── validation.go             # 名称、描述、Emoji/图片头像、ConversationStarter、Launch 校验
    │   │   └── definition_test.go        # 纯内存单测（命名冲突、归档态写保护、技能差异替换、头像引用计数）
    │   ├── skill/                        # 子领域 2：技能库与文件管理
    │   │   ├── skill.go                  # SkillCatalog 对象 + SkillRepo/RuntimeSkillProbe 接口 + 启动期启用技能拼装
    │   │   └── skill_test.go             # 纯内存单测（路径防穿越/冲突校验、文件 diff 更新、删除级联）
    │   ├── memory/                       # 子领域 3：智能体长期记忆与上下文注入
    │   │   ├── memory.go                 # MemoryManager 对象 + MemoryStore/TokenVerifier/SessionLookup/AgentLookup 接口
    │   │   ├── document.go               # Markdown frontmatter 解析与文档整写（WriteMemoryDocument）
    │   │   ├── context.go                # 首轮索引冻结（memoryInstructions）与增量 <system-reminder> 计算
    │   │   ├── memory_test.go            # 纯内存单测（路径规范、8KB 上限、Token 校验、归档写拦截、冲突码映射）
    │   │   └── context_test.go           # 迁入原 memory-context_test.go 并扩充
    │   └── session/                      # 子领域 4：托管会话、Turn 调度与启动恢复
    │       ├── session.go                # AgentSession 对象（Create/List/Get/Update/Settings/Directory/Delete）
    │       ├── commands.go               # Send/Steer/Interrupt/AnswerInteraction + Launch 组装（注入 Memory MCP）
    │       ├── events.go                 # OnEvents 摘要推进、Push 通知与 RecoverAll 启动恢复
    │       └── session_test.go           # 纯内存单测（目录锁定、并发忙态拒绝、首轮标题截取、事件摘要推进、恢复）
    └── data/                             # 基础设施适配层（实现 biz 定义的全部接口）
        ├── persistence/                  # 本模块专属 SQLite 持久化
        │   ├── queries.sql               # 仅操作 6 张专属表（由原 store/agent/queries.sql 迁入）
        │   ├── db.go / models.go / querier.go / queries.sql.go   # sqlc 生成代码
        │   ├── tx.go                     # 适配 infra/store.Store（InTx / InReadTx / AfterCommit，自动剥离 txKey）
        │   ├── agent_repo.go             # 实现 definition.Repo 与 memory/session 的 AgentLookup
        │   ├── skill_repo.go             # 实现 skill.Repo
        │   └── session_repo.go           # 实现 session.Repo 与 memory.SessionLookup
        ├── memory/                       # 适配 infra/agentmemory.Service（映射 ErrNotFound/ErrExists/ErrConflict/ErrPath + Snapshot 读写）
        │   └── store.go
        ├── storage/                      # 适配 infra/filestore.Service（头像 Get/Retain/Release）
        │   └── avatar.go
        └── runtime/                      # 适配 infra/agentrun + infra/credential + infra/httpserver + infra/stream
            ├── runtime.go                # 封装 agentrun.Service（翻译 ErrBusy/事件常量与 Followup 闭包，组装 MCP 凭据）
            ├── observer.go               # 实现 agentrun.Observer，将 OnEvents 委托给 *session.AgentSession
            └── publisher.go              # 封装 stream.Hub 推送（使用 store.WithoutTx 后的无事务 ctx）
```

---

## 3. 核心重构要点与防坑细节

### 3.1 拆分 God Object：从 1 个 `agentimpl.Service` 到 4 个高内聚业务对象

现状 `agentimpl.Service` 同时持有 12 个依赖字段、覆盖 4 个领域。拆分后每个领域对象只持有自己真正需要的最小接口：

- `definition.AgentDefinition`：只依赖 `AgentRepo`、`SkillRepo`（校验技能存在）、`AvatarStore`（`Get`/`Retain`/`Release`）、`Tx`、`Clock`、`IDs`；
- `skill.SkillCatalog`：只依赖 `SkillRepo`、`RuntimeSkillProbe`、`Tx`、`Clock`、`IDs`；
- `memory.MemoryManager`：只依赖 `MemoryStore`、`TokenVerifier`、`SessionLookup`、`AgentLookup`；
- `session.AgentSession`：只依赖 `SessionRepo`、`AgentLookup`、`SkillLoader`（直接由 `skill.SkillCatalog` 实现）、`MemoryContext`（由 `memory.MemoryManager` 实现）、`RuntimeGateway`、`EventPublisher`、`Tx`、`Clock`、`IDs`。

### 3.2 修复 `AfterCommit` 中 `txCtx` 泄漏隐患

`data/persistence/tx.go` 在包装 `AfterCommit(ctx, fn func(context.Context))` 时，内部自动向回调传入 `store.WithoutTx(context.WithoutCancel(ctx))`（再叠加子文档 01 的 `writeTx.closed = true` 兜底），彻底消除该类 Bug。

### 3.3 不保留巨型 `contract.Service` 门面（按子领域暴露窄契约）

不保留向后兼容的巨型 26 方法 `contract.Service` + `facade` 与旧 `agenttest/mock.go`：`contract/` 按子领域暴露 4 个窄契约接口（`DefinitionService`、`SkillService`、`MemoryService`、`SessionService`），`Module` 直接按字段暴露这 4 个窄契约；`cmd/daemon/agent_*_test.go` 直接使用新 `Module` 窄契约或 `ConnectRoutes`。

### 3.4 Shared Kernel 约定与 `infra` 错误隔离

- `contract/` 复用 `infra/agentrun`（`Provider`、`Settings`、`SettingsPatch`、`Turn`、`TurnPage`、`EventPage`、`SessionEvent`、`Message`、`FileRef`、`PathRef`、`RuntimeSkill`）与 `infra/agentmemory`（`Entry`、`Hit`、`TrashEntry`）纯值类型；
- `data/runtime/` 与 `data/memory/` 负责翻译 `agentrun.ErrBusy`、`agentrun.Event*`、`agentrun.Followup` 及 `agentmemory.Err*` 为 `contract` 或 `biz` 端口语义，确保 `internal/biz/**` 零 `infra/**` import（严格通过 `GO-LAYER-04`）。

---

## 4. `module.go` 自组装形态

```go
package agent

type Deps struct {
    Store       store.Store
    Clock       clock.Clock
    IDs         idgen.Generator
    Files       filestore.Service
    Runtime     agentrun.Service
    Memory      agentmemory.Service
    Credentials credential.Service
    Listener    httpserver.Server
    Paths       home.Paths
    Stream      stream.Hub
    Logger      *slog.Logger
    Executable  string
}

type Module struct {
    Definitions   contract.DefinitionService
    Skills        contract.SkillService
    Memory        contract.MemoryService
    Sessions      contract.SessionService
    ConnectRoutes []route.Connect
    ToolRoutes    []route.Connect
    Unit          *lifecycle.Unit
}
```
在 `New(deps Deps) *Module` 中：

1. 组装 `persistence`、`memoryStore`、`avatarStore`、`runtimeGateway`、`publisher`；
2. 组装 4 个 `biz` 对象：`def`、`skills`、`mem`、`sess`；
3. 调用 `deps.Runtime.Observe("agent", runtime.NewObserver(sess))`；
4. 组装 5 个 `service` 对象（其中 `SkillService` 同时持有 `skills` 与 `def`），输出到 `ConnectRoutes`（4 个）与 `ToolRoutes`（1 个 `MemoryToolService`）；
5. 构造 `Unit: &lifecycle.Unit{Name: "agent", Service: lifecycle.StarterFunc(sess.RecoverAll)}`。

---

## 5. 阶段验证清单

- [ ] `internal/biz/{definition,skill,memory,session}` 全部拥有纯内存 `*_test.go` 且 `go test -race ./daemon/internal/modules/agent/...` 毫秒级全绿；
- [ ] `daemon/cmd/daemon/agent_definitions_test.go`、`agent_sessions_test.go`、`agent_memory_document_test.go`、`agent_starters_test.go` 全绿；
- [ ] `daemon/internal/biz/agent`、`daemon/internal/app/agent`、`daemon/internal/app/memorymcp`、`daemon/internal/infra/store/agent` 全部清理完毕；
- [ ] `make sqlc-check`、`make wire-check`、`make codes-check`、`make goarch-check` 全绿。
