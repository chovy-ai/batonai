# Daemon 微服务式模块管理技术方案

> 日期：2026-11-25  
> 状态：评审通过并定稿（对齐 `AGENTS.md` 与 `docs/architecture.md` §9.3 2026-11-25 修订；未上线项目，不保留向后兼容过渡层）  
> 目标范围：`daemon/`、`devtools/cmd/goarch`、`shared/errs/prefixes.json`、工程脚本与 CI 边界守卫

---

## 1. 背景与目标

`daemon` 是跑在用户本机 macOS 上服务 Electron 桌面端的**单进程后端**（共享单一 `baton.sqlite3` 本地库）。它**不拆成多个常驻 OS 进程**，而是践行**单进程模块化单体（Modular Monolith / 逻辑微服务）**的代码管理方式：

1. **按业务域纵切目录**：结束“改一个需求横跨 `app/`、`biz/`、`platform/store/` 三个分散目录”的横切组织，把每个业务模块的对外契约、接入层、业务对象、SQL 持久化与下游适配高内聚收口在 `daemon/internal/modules/<模块>/`。
2. **模块内部落地整洁分层 + 依赖倒置（DIP）**：每个模块内部固定为 `service → biz ← data`，`biz` 按子领域拆分为面向对象的小业务对象（杜绝 27 个文件全挂在一个巨型 `*Service` 上的上帝对象），`biz` 零 SQL、零 proto、不直接依赖下游模块与基础设施，全面支持毫秒级纯内存单测。
3. **跨模块只依赖契约接口（DAG 禁环）**：每个业务模块暴露独立 `contract/` 子包与顶层 `module.go` 自组装入口，实现代码放入 Go 原生 `internal/` 获得**编译期硬隔离**；允许模块间通过 `data/downstream` 单向依赖下游 `contract`，禁止循环依赖与跨表查 SQL。
4. **重命名基础层消除语义歧义**：原 `internal/platform/` → `internal/infra/`（有状态、有生命周期、走 DI 的本地底座）；原 `internal/infra/` → `internal/shared/`（纯无状态、免 DI 工具包）；原 `app` 公共壳收口为 `internal/gateway/`。
5. **跨模块事务防呆体系**：利用现有基于 `ctx` 的 SQLite `InTx`/`AfterCommit`，补齐 `InWriteTx`、`WithoutTx`、`writeTx.poisoned` 三重运行时防呆，修复现有 `AfterCommit` 闭包捕获 `txCtx` 泄漏的隐患。
6. **原生 Go 架构检测工具**：将 Go 侧架构边界检查从“Node 调 6 次 `go list` + `go run goscan`”替换为并发 `go/parser` 的原生 Go 工具 `devtools/cmd/goarch`，毫秒级完成全仓扫描与校验。

---

## 2. 顶层目录拓扑与四区职责

```text
daemon/
├── cmd/daemon/                         # 【唯一组合根】main.go、wire.go、composition.go（只认识模块顶层 module.go 与 infra/*impl）
├── sqlc.yaml                           # 多模块 sqlc 独立输出（各模块 persistence/ 与 infra/*impl/persistence/）
└── internal/
    ├── modules/<模块>/                 # 【逻辑微服务区】自治业务模块
    │   ├── contract/                   #   唯一对外契约包：跨模块接口、公开类型、错误码、事件常量（零内部依赖）
    │   ├── module.go                   #   顶层收口与自组装：New(Deps) 返回对外 contract 接口、Routes、Lifecycle Unit（仅 cmd/daemon 引用）
    │   └── internal/                   #   Go 编译器硬隔离（其他 module 与 cmd/daemon 不可引用）
    │       ├── service/                #     面向对象接入层（XxxService）：DTO ↔ 内部类型转换，调用 biz；含本模块 stdio MCP 桥接
    │       ├── biz/<领域>/             #     按子领域拆分的业务对象 + 同名纯内存 *_test.go；定义 Repo/Downstream/Tx 接口
    │       └── data/                   #     实现 biz 接口：persistence/(queries.sql+sqlc+Repo)、downstream/(ACL)、runtime/(infra 适配)
    ├── gateway/                        # 【公共接入壳】server（路由/CORS/拦截器）、ws、system、bootstrap
    ├── infra/<能力>/                   # 【原 platform】有状态、有生命周期、走 DI 的底座（<能力>.go + <能力>impl/ + <能力>test/）
    │   ├── store/                      #   纯 SQLite 连接池、TxRunner(InTx/AfterCommit/InWriteTx/WithoutTx)、全局 migrations/
    │   ├── agentrun/                   #   Claude/Codex 运行时（自有 persistence/，不再放 store/ 下）
    │   ├── filestore/                  #   内容寻址文件存储（自有 persistence/）
    │   └── process/ stream/ httpserver/ asyncjobqueue/ agentmemory/ credential/ native/ ticket/
    └── shared/<包>/                    # 【原 infra】纯无状态、免 DI 工具包（不拆契约/实现）
        ├── rpc/                        #   原 app/common/{reply,errmap,daemonclient} + Route/HTTPRoute 路由类型（消除 modules→gateway 反向依赖）
        └── auth/ clock/ config/ home/ idgen/ info/ lifecycle/ proc/ safego/ store/{sqlite,migrate} tlscert/ trace/
```

### 为什么把 `reply` / `errmap` / `daemonclient` / `Route` 放入 `shared/rpc/`？

原架构中每个业务 handler 都要 import `app/common/reply` 和 `app/server.Route`。纵切后若把它们留在 `gateway/`，会导致 `modules/*/internal/service` 反向依赖 `gateway/`。经检查，这几个包**完全无状态、不依赖任何业务或 `infra`**（只依赖 `shared/trace`、顶层 `shared/envelope`、`shared/errs`、`connectrpc`），放入 `internal/shared/rpc/` 后依赖图成为**100% 严格自上而下的 DAG**：

```text
cmd/daemon
  ├── gateway (server / ws / system / bootstrap)
  ├── modules/<A> (module.go → internal/{service,biz,data} + contract)
  │     └── 经 data/downstream 单向依赖 modules/<B>/contract（DAG 禁环）
  └── infra/<能力> (<能力>.go + <能力>impl)
        └── shared (含 shared/rpc，但 modules/*/internal/biz 禁止引用 shared/rpc)
```

---

## 3. 核心架构机制

### 3.1 跨模块只依赖接口（三层防线）

1. **被调用方**：`modules/<B>/contract/` 仅暴露接口、值对象与错误码；`modules/<B>/module.go` 将内部 `*biz.Xxx` 向上转型为 `contract` 接口字段放进 `*Module`。
2. **调用方**：`modules/<A>/internal/biz/` 按自身业务语言定义窄接口（如 `AgentLookup`）；`modules/<A>/internal/data/downstream/` 持有 `modules/<B>/contract.Reader` 接口并做类型转换（ACL 防腐层）；`modules/<A>/module.go` 的 `Deps` 只接收接口。
3. **唯一插线点**：只有 `cmd/daemon` 组合根调用 `agent.New(...)` 与 `agentconversation.New(...)`，把 `agentMod.Reader` 注入给调用方的 `Deps`。
4. **双重硬防线**：
   - `modules/<B>/internal/*`：Go 编译器原生禁止跨模块引用；
   - `modules/<B>` 顶层装配包：`goarch`（`GO-IMPORT`）强制仅允许 `cmd/daemon` 引用；
   - `modules/<B>/contract`：允许其他模块的 `module.go` 和 `internal/data` 引用，`biz` 禁止直引（`GO-LAYER-04`）。

### 3.2 模块内部分层与面向对象拆分

- `internal/service/`：按业务对象 1:1 拆出 `XxxService`（如 `AgentDefinitionService`、`AgentSkillService`），同模块内直接注入 `*biz.Xxx` 具体结构体，不做无意义的同模块 1:1 接口包装；只负责 DTO 转换、参数校验、调用 `biz` 与 `reply.Of` 封包。
- `internal/biz/<领域>/`：按子领域拆分独立业务对象与同名纯内存 `*_test.go`，每个对象只注入自己需要的最小接口（仓储、下游端口、事务、`clock`/`idgen`），彻底拆解现有的巨型 `Service` 结构体。
- `internal/data/`：统一实现 `biz` 定义的接口，分为 `persistence/`（SQLite + sqlc）、`downstream/`（下游模块 ACL）、`runtime/`（底层 `infra/*` 适配）。

### 3.3 SQL 表所有权（物理单库、逻辑分表）

经扫描全仓 `queries.sql`，现有 24 张表已实现**100% 零重叠归属**，`goarch` 将新增 `GO-SQL-OWNER` 规则硬守卫：

| 归属模块 / 底座             | 专属 SQLite 表（严禁其他模块 SQL 访问）                                                                                                                                                                                             | sqlc 输出路径                                          |
| :-------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------- |
| `modules/example`           | `example_records`                                                                                                                                                                                                                   | `modules/example/internal/data/persistence/`           |
| `modules/agent`             | `agent`, `skill`, `skill_file`, `agent_skill`, `agent_session`, `agent_session_list_counter`                                                                                                                                        | `modules/agent/internal/data/persistence/`             |
| `modules/agentconversation` | `conversation`, `submission`, `conversation_list_counter`, `conversation_project`, `conversation_creation_receipt`, `conversation_provider_permission`, `conversation_compaction`, `conversation_import`, `workspace_preview_grant` | `modules/agentconversation/internal/data/persistence/` |
| `infra/filestore`           | `file`, `file_ref`                                                                                                                                                                                                                  | `infra/filestore/filestoreimpl/persistence/`           |
| `infra/agentrun`            | `session`, `turn`, `message`, `event`, `message_file`, `interaction`, `agent_background_task`                                                                                                                                       | `infra/agentrun/agentrunimpl/persistence/`             |

全局 DDL 迁移文件仍集中保留在 `daemon/internal/infra/store/migrations/`（兼容已提交的 `0001`~`0024` 与 `GO-MIGRATE` 不可篡改规则）。

### 3.4 跨模块事务与三重运行时防呆

- `biz` 通过最小接口 `Transaction{ InTx(ctx, fn) error }`（由 `infra/store.TxRunner` 满足）控制事务，零 SQLite 依赖。
- **两类一致性策略**：本地强一致原子写共享 `InTx(txCtx)`（下游必须为纯 DB 写方法）；弱一致通知走 `AfterCommit`，可靠跨域异步任务走 SQLite Outbox + `infra/asyncjobqueue`。
- **三重防呆**（详述见子文档 01）：
  1. `store.InWriteTx(ctx)`：在 `infra/process`、`infra/agentrun`（启动/发送/取消等外部 IO 入口）做运行时断言，阻止在写事务内触发外部 IO 锁死 SQLite；
  2. `store.WithoutTx(ctx)`：修复现有 `AfterCommit` 回调闭包捕获 `txCtx`（含 `context.WithoutCancel(ctx)` 仍保留 `txKey`）导致事务句柄泄漏到异步协程的隐患；
  3. `writeTx.poisoned`：内层嵌套 `InTx` 返回任何 error 即毒化外层事务，外层若吞错尝试提交则强制拒绝并回滚。

---

## 4. 子文档导航（逐模块处理细则）

| 序号 | 子文档                                                             | 覆盖范围                                                                                                                           |
| :--- | :----------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| 01   | [01-shared-and-infra.md](./01-shared-and-infra.md)                 | `infra → shared`、`platform → infra` 逐包重命名、`shared/rpc` 抽离、`infra/store` 事务三重防呆与 `AfterCommit` 泄漏修复            |
| 02   | [02-gateway-and-composition.md](./02-gateway-and-composition.md)   | `gateway/`（`server`/`ws`/`system`/`bootstrap`）、`cmd/daemon` 组合根与模块自组装、MCP 子命令归属、集成测试迁移                    |
| 03   | [03-goarch-and-tooling.md](./03-goarch-and-tooling.md)             | 原生 Go 架构检测工具 `devtools/cmd/goarch` 全规则设计、过渡期双轨校验、`Makefile`/`sqlc`/`gen-index`/`gen-codes`/`new-module` 改造 |
| 04   | [04-simple-modules.md](./04-simple-modules.md)                     | 简单业务模块迁移：`modules/example`（新参考样板）、`modules/provider`、`modules/file`（含 Connect + Raw HTTP 双路由）              |
| 05   | [05-module-agent.md](./05-module-agent.md)                         | 核心域 1：`modules/agent` 逐文件拆分（4 个业务对象 + 5 个接入服务 + Memory MCP + 6 张表持久化 + 重启恢复）                         |
| 06   | [06-module-agentconversation.md](./06-module-agentconversation.md) | 核心域 2：`modules/agentconversation` 逐文件拆分（27 文件拆解为 6 个子领域对象 + Delegation MCP + 9 张表 + Observer 回调改造）     |

---

## 5. 分阶段迁移路线与验收标准

严禁“一次性大爆炸重写”，拆为 **5 个独立可合入/可回滚阶段**，每阶段结束必须全绿通过 `make check`（`wire-check`、`sqlc-check`、`goarch`、`arch-check`、`index-check`、`codes-check`、`golangci-lint`、`go test -race`）：

| 阶段        | 主要交付物                                                                                                                                                                                   | 对应子文档 | 验收门槛                                                                                                                              |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| **Phase 0** | 架构规范定稿（`AGENTS.md`、`docs/architecture.md`、`docs/daemon-microservices/`）                                                                                                            | 总文档     | subagent 评审全部 15 项意见已清零                                                                                                     |
| **Phase 1** | 底座重命名（`infra→shared`、`platform→infra`）、`shared/rpc`、`shared/lifecycle.StarterFunc`、`infra/store` 三重事务防呆与全部 `mockgen` / 配置文件同步                                      | 01         | 现有全量单测与集成测试 100% 通过                                                                                                      |
| **Phase 2** | `gateway/` 独立 + `modules/{example,provider,file}` 迁入新架构 + `cmd/daemon` 支持模块自组装                                                                                                 | 02, 04     | `sqlc-check`、`wire-check`、`codes-check`、`filestore_test`、`storage_test` 全绿                                                      |
| **Phase 3** | 核心域 1：`modules/agent` 按 `contract/` + `internal/{service,biz/{definition,skill,memory,session},data}` 重构落地 + 4 个业务对象纯内存单测                                                 | 05         | `agent_*_test.go`（含 `agent_starters_test.go`）全绿 + 4 个子领域纯内存单测毫秒级通过                                                 |
| **Phase 4** | 核心域 2：`modules/agentconversation` 拆解落地 + 上线纯新架构原生 `devtools/cmd/goarch`（零 legacy 兼容分支）+ 删除旧 JS Go 检测脚本与旧目录 + 刷新 `new-module`/`gen-index`/`deadcode.yaml` | 06, 03     | 删除 `scripts/arch/{go-imports,go-layers,go-migrations,go-layer-fixtures}.mjs` 与 `goscan/`；全仓 `make check` 全绿且 `goarch` <200ms |

---

## 6. 风险与应对清单

1. **Wire 与 Go `internal/` 冲突**：`cmd/daemon/wire_gen.go` 无法 import `modules/<name>/internal/*`。**应对**：各模块在 `modules/<name>/module.go` 内手写 `New(Deps)` 完成内部三层装配，全局 `cmd/daemon/wire.go` 只调用 `module.New`（并通过具名类型 `ExecutablePath` 或显式 provider 避免裸 `string` 冲突）。
2. **`shared/errs/prefixes.json` 校验**：`make codes-check` 按目录路径校验业务状态码前缀。**应对**：不保留兼容双路径，直接随迁移切换到 `modules/*/contract`、`infra/*`、`shared`、`gateway`。
3. **`scripts/generated-check.mjs` 漏检多目录 sqlc**：原脚本硬编码只扫描 `daemon/internal/platform/store`。**应对**：改为动态解析 `daemon/sqlc.yaml` 中的所有 `out` 目录（详见子文档 03）。
4. **`agentrun` 回调在写事务内触发**：`agentrun` 在自身写事务里同步调用 `Observer`（`docs/architecture.md` §9.3.24），且 `Send`/`Interrupt`/`Answer`/`CancelChild`/`Delete` 本身是加入写事务并返回 `Followup` 闭包的 DB 变更方法。**应对**：`store.InWriteTx` 守卫挂在 `process.Manager.{Start,Signal}`、`agentrun` 外部 IO 入口以及 `Followup` 闭包内；所有 `AfterCommit` 回调统一用 `store.WithoutTx(context.WithoutCancel(ctx))` 剥离事务上下文。
5. **`.golangci.yml`、`deadcode.yaml`、`mockgen` 路径漂移**：`os/exec` 白名单、豁免路径与 9 处 `mockgen` 指令均含旧目录名。**应对**：在 Phase 1 即刻同步更新，最终全部切向目标目录。
