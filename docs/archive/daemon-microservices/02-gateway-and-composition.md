# 子文档 02：`gateway` 公共接入壳与 `cmd/daemon` 组合根方案

> 对应总方案 Phase 2。目标：将原 `app/` 中的全局传输/启动基础设施收口为 `internal/gateway/`，把 MCP 子命令收口到各自业务模块，并改造 `cmd/daemon` 以支持 Go `internal/` 编译期隔离的模块自组装模式。

---

## 1. `internal/gateway/` 职责与文件映射

`gateway/` 只承载**跨模块的公共接入壳与全局生命周期启动编排**，不含任何业务规则，也不再存放具体业务模块的 Connect Handler：

| 原路径                    | 新路径                        | 职责                                                                    | 允许依赖                                    |
| :------------------------ | :---------------------------- | :---------------------------------------------------------------------- | :------------------------------------------ |
| `internal/app/server/`    | `internal/gateway/server/`    | HTTP/Connect 路由总装、CORS、Bearer/Host 鉴权、Trace 与访问日志拦截器   | `shared/**`（含 `shared/rpc/*`）            |
| `internal/app/ws/`        | `internal/gateway/ws/`        | WebSocket 帧适配与推送连接循环（保留 `GO-LAYER-07` 连接读写 `go` 豁免） | `shared/**`、`infra/{native,stream,ticket}` |
| `internal/app/system/`    | `internal/gateway/system/`    | `DaemonService`（健康/版本/WS 票据签发）                                | `shared/**`、`infra/ticket`                 |
| `internal/app/bootstrap/` | `internal/gateway/bootstrap/` | 接收 `[]lifecycle.Unit` 执行统一启动/停机编排                           | `shared/{clock,lifecycle}`                  |

### 原 `app/` 其他目录的去向（零遗留）

- `app/common/{reply,errmap,daemonclient}` → 迁入 `internal/shared/rpc/`（见子文档 01）
- `app/example` → 迁入 `internal/modules/example/internal/service/`（见子文档 04）
- `app/provider` → 迁入 `internal/modules/provider/internal/service/`（见子文档 04）
- `app/file` → 迁入 `internal/modules/file/internal/service/`（见子文档 04）
- `app/agent` + `app/memorymcp` → 迁入 `internal/modules/agent/`（见子文档 05）
- `app/agentconversation` + `app/delegationmcp` → 迁入 `internal/modules/agentconversation/`（见子文档 06）

> **未来跨模块聚合（BFF）归属**：若后续出现不属于单一模块的聚合接口（如全局仪表盘），可在 `gateway/` 下新增对应聚合 handler，只调用多个 `modules/*/contract` 接口，绝不触碰任何 `modules/*/internal/*`。

---

## 2. MCP 子命令的模块归属

当前 [cmd/daemon/main.go:48-53](file:///Users/zhengweibin/Desktop/new-multica/.claude/worktrees/codex+daemon-microservices/daemon/cmd/daemon/main.go#L48-L53) 直接调用 `memorymcp.Run` 和 `delegationmcp.Run`：

- `memorymcp` 只服务于 `agent` 的 `MemoryToolService`；
- `delegationmcp` 只服务于 `agentconversation` 的 `DelegationToolService`。

**改造方案**：

- 将 stdio MCP 桥接代码收入各自模块的 `internal/service/memorymcp/` 和 `internal/service/delegationmcp/`；
- 在各自模块的顶层装配包（`modules/agent/mcp.go`、`modules/agentconversation/mcp.go`）暴露薄入口函数 `RunMemoryMCP(ctx, cfg)` / `RunDelegationMCP(ctx, cfg)` 供 `cmd/daemon/main.go` 调用；
- 这样每个模块的“Connect 服务端 + stdio MCP 客户端桥接 + 业务规则”完全内聚在同一模块目录内，修改工具参数不再跨目录跳转。

---

## 3. `cmd/daemon` 组合根改造（解决 Wire 与 Go `internal/` 冲突）

### 3.1 为什么必须改造 `wire.go`

采用 `modules/<name>/internal/{service,biz,data}` 后，Go 编译器禁止 `cmd/daemon/wire_gen.go` 导入任何 `modules/<name>/internal/*`。若在 `modules/<name>` 导出包含内部构造函数的 `wire.NewSet`，Wire 展开代码生成到 `cmd/daemon/wire_gen.go` 时会直接触发 Go 编译错误。

### 3.2 模块自组装标准契约（`module.go`）

每个 `modules/<name>/module.go` 统一提供**显式结构体入参 `Deps`** 与**自组装构造函数 `New(Deps)`**（返回 `*Module`）：

```go
// 示例：daemon/internal/modules/agent/module.go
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
    // 若未来依赖其他业务模块，此处只声明下游 contract 接口，如 SkillReader skillcontract.Reader
}

type Module struct {
    // 1. 对外契约（向上转型为 contract 接口，供组合根注入给其他依赖它的模块）
    Service contract.Service

    // 2. 接入路由（供 gateway/server 统一挂载）
    ConnectRoutes []route.Connect
    ToolRoutes    []route.Connect
    HTTPRoutes    []route.HTTP

    // 3. 生命周期单元（若模块需要启动恢复 Starter，否则可为 nil）
    Unit *lifecycle.Unit
}

// New 在模块内部完成 data -> biz -> service 三层装配，外部完全不可见 internal/*
func New(deps Deps) *Module { ... }
```

### 3.3 `cmd/daemon/wire.go` 与 `composition.go` 的形态

全局 `cmd/daemon/wire.go` 依然保留 Wire 自动依赖解析（负责组装 `infra/*` 与 `gateway/*` 以及各 `modules/<name>`），但不再直接 import 任何业务模块的 `*impl`：

- 为每个模块提供显式薄 provider（如 `func provideAgentModule(...) *modagent.Module { return modagent.New(modagent.Deps{...}) }`），避免 `wire.Struct` 对裸 `string`（`Executable`）产生隐式冲突；
- **跨模块插线**：当上游模块依赖下游 `modules/<B>/contract` 窄接口时，通过 `wire.FieldsOf(new(*modB.Module), "<Field>")` 自动将窄契约接口注入上游模块；
- **路由汇总（`provideRoutes`）**：从各 `*Module` 收集 `ConnectRoutes`、`ToolRoutes`、`HTTPRoutes`，拼入 `server.Routes`；
- **生命周期汇总（`provideUnits`）**：从 `infra/*` 与各 `*Module`（`Unit != nil`）按依赖顺序组装 `[]lifecycle.Unit`。

### 3.4 `dev_enabled.go` / `dev_disabled.go` 适配

- `devRoutes()` 中的 `grpcreflect.NewStaticReflector` 服务名列表完全不变（proto 协议零破坏）；
- `provideAdapters` 仅更新 `shared/*` 和 `infra/agentrun`、`infra/process` 的 import 路径。

---

## 4. `cmd/daemon/*_test.go` 集成测试迁移清单

不保留旧大接口门面与过渡兼容壳，直接重写 6 个引用旧 `app/*` 或 `*impl` 的测试夹具，其余黑盒测试仅替换 import 路径：

- `storage_test.go`：改用 `modules/example.New(...)`；
- `agent_definitions_test.go`、`agent_sessions_test.go`、`agent_memory_document_test.go`、`agent_starters_test.go`：改用 `modules/agent.New(...)` 暴露的窄契约字段或 `ConnectRoutes`；
- `conversation_test.go`：改用 `modules/agentconversation.New(...)` 暴露的窄契约字段或 `ConnectRoutes`；
- 其余 10+ 个 `conversation_*_test.go`、`delegation_test.go`、`filestore_test.go`、`main_test.go`：更新 `contract` / `infra` import 路径即可。

---

## 5. 阶段验证清单

- [ ] `daemon/cmd/daemon/wire_gen.go` 中不再出现任何 `modules/*/internal/*` import；
- [ ] `daemon/internal/gateway/**` 不 import 任何 `modules/*/internal/*`；
- [ ] `daemon mcp memory` 与 `daemon mcp delegation` 子命令测试全绿；
- [ ] `go test -race ./daemon/cmd/daemon/...` 与 `go test -race -tags dev -run TestDevBuild ./daemon/cmd/daemon` 全绿。
