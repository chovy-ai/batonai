# 子文档 01：`shared` 与 `infra` 底座迁移及跨模块事务防呆

> 对应总方案 Phase 1。目标：完成基础层语义重命名（`infra → shared`、`platform → infra`）、抽离 `shared/rpc` 消除模块对 `gateway` 的反向依赖，并在 `infra/store` 落地跨模块事务三重防呆。

---

## 1. `internal/infra` → `internal/shared` 迁移清单

`daemon/internal/shared/` 定位为**纯无状态、无生命周期、免 DI 直接使用**的基础库，不拆契约/实现。

| 原路径                                | 新路径                                 | 说明                                          |
| :------------------------------------ | :------------------------------------- | :-------------------------------------------- |
| `daemon/internal/infra/auth`          | `daemon/internal/shared/auth`          | Bearer Token 与 Host 校验中间件               |
| `daemon/internal/infra/clock`         | `daemon/internal/shared/clock`         | `Clock` 接口与 `System{}`                     |
| `daemon/internal/infra/config`        | `daemon/internal/shared/config`        | 命令行与配置文件解析                          |
| `daemon/internal/infra/home`          | `daemon/internal/shared/home`          | 数据目录解析与文件锁                          |
| `daemon/internal/infra/idgen`         | `daemon/internal/shared/idgen`         | `Generator` 接口与 `UUIDv7{}`                 |
| `daemon/internal/infra/info`          | `daemon/internal/shared/info`          | 构建与进程元信息                              |
| `daemon/internal/infra/lifecycle`     | `daemon/internal/shared/lifecycle`     | `Starter` / `Runner` / `Stopper` 与启动编排器 |
| `daemon/internal/infra/proc`          | `daemon/internal/shared/proc`          | 子进程底层工具函数（保留 `os/exec` 豁免）     |
| `daemon/internal/infra/safego`        | `daemon/internal/shared/safego`        | 带 panic recover 的 goroutine 封装            |
| `daemon/internal/infra/store/sqlite`  | `daemon/internal/shared/store/sqlite`  | SQLite 打开参数、Busy/Corrupt 判定与备份      |
| `daemon/internal/infra/store/migrate` | `daemon/internal/shared/store/migrate` | SQL 迁移读取与版本管理                        |
| `daemon/internal/infra/tlscert`       | `daemon/internal/shared/tlscert`       | 本地自签证书生成与持久化                      |
| `daemon/internal/infra/trace`         | `daemon/internal/shared/trace`         | W3C `traceparent` 与 context 传递             |

### 新增 `daemon/internal/shared/rpc/`（原 `app/common/*` + 路由类型）

经核查，以下 4 个组件完全无状态、不依赖任何业务模块或 `infra`，迁入 `shared/rpc/` 后，`modules/*/internal/service` 无需反向依赖 `gateway/`：

| 原路径                                        | 新路径                                    | 职责与边界约束                                                                                                                                                                 |
| :-------------------------------------------- | :---------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `daemon/internal/app/common/errmap`           | `daemon/internal/shared/rpc/errmap`       | 业务错误分类与 `connect.NewError` 唯一允许位置（`GO-ERR`）；原 `errmap_test.go` 中引用 `biz/agent`/`biz/example` 的测试迁至对应模块，保持 `shared` 零业务依赖（`GO-LAYER-01`） |
| `daemon/internal/app/common/reply`            | `daemon/internal/shared/rpc/reply`        | 统一返回体 `{code, msg, trace_id, data}` 封装唯一允许位置（`GO-ERR`）                                                                                                          |
| `daemon/internal/app/common/daemonclient`     | `daemon/internal/shared/rpc/daemonclient` | 回环证书固定（Pinned TLS）HTTPS 客户端，供 `memorymcp`/`delegationmcp` 使用                                                                                                    |
| `daemon/internal/app/server` 中的路由签名类型 | `daemon/internal/shared/rpc/route`        | 纯路由签名类型 `route.Connect` 与 `route.HTTP`，供 `modules/*/module.go` 与 `gateway/server` 共用                                                                              |

此外，在 `daemon/internal/shared/lifecycle` 中补充 `type StarterFunc func(context.Context) error`（实现 `Starter`），供业务模块通过 `&lifecycle.Unit{Name: "...", Service: lifecycle.StarterFunc(...)}` 简洁声明启动恢复钩子。

> **重要边界规则**：`modules/*/internal/biz/**` 严禁 import `daemon/internal/shared/rpc/**`（由 `goarch` 的 `GO-LAYER-04` 强制拦截），确保业务层零 RPC/HTTP 污染。

---

## 2. `internal/platform` → `internal/infra` 迁移清单

`daemon/internal/infra/` 定位为**有状态、有生命周期、走 DI 的本地基础设施底座**，保留 `<能力>.go` + `<能力>impl/` + `<能力>test/` 结构：

| 原路径                   | 新路径                | 特别处理                                                                                                                               |
| :----------------------- | :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| `platform/store`         | `infra/store`         | 仅保留 `store.go`、`storeimpl/`、`storetest/`、`migrations/`；各业务的 `queries.sql` 随各阶段迁回对应模块 `internal/data/persistence/` |
| `platform/agentrun`      | `infra/agentrun`      | 原 `platform/store/agentrun/` 迁至 `infra/agentrun/agentrunimpl/persistence/`（7 张专属表）                                            |
| `platform/filestore`     | `infra/filestore`     | 原 `platform/store/filestore/` 迁至 `infra/filestore/filestoreimpl/persistence/`（2 张专属表）                                         |
| `platform/agentmemory`   | `infra/agentmemory`   | 仅改 import 路径                                                                                                                       |
| `platform/asyncjobqueue` | `infra/asyncjobqueue` | 仅改 import 路径；后续作为 SQLite Outbox 异步执行载体                                                                                  |
| `platform/credential`    | `infra/credential`    | 仅改 import 路径                                                                                                                       |
| `platform/httpserver`    | `infra/httpserver`    | 仅改 import 路径                                                                                                                       |
| `platform/native`        | `infra/native`        | 仅改 import 路径                                                                                                                       |
| `platform/process`       | `infra/process`       | 保留 `os/exec` 豁免；增加 `store.InWriteTx(ctx)` 入口防呆                                                                              |
| `platform/stream`        | `infra/stream`        | 仅改 import 路径                                                                                                                       |
| `platform/ticket`        | `infra/ticket`        | 仅改 import 路径                                                                                                                       |

---

## 3. `infra/store` 跨模块事务三重防呆设计

### 3.1 现状隐患（已从源码验证）

审阅现有 [transaction.go](file:///Users/zhengweibin/Desktop/new-multica/.claude/worktrees/codex+daemon-microservices/daemon/internal/platform/store/storeimpl/transaction.go) 与 [agentconversationimpl/service.go:150-163](file:///Users/zhengweibin/Desktop/new-multica/.claude/worktrees/codex+daemon-microservices/daemon/internal/biz/agentconversation/agentconversationimpl/service.go#L150-L163) 发现三个真实隐患：

1. **已提交 `txCtx` 泄漏进 `AfterCommit` 和异步协程**：`agentconversationimpl` 在 `AfterCommit` 闭包里直接捕获了事务内 `ctx`，并调用 `context.WithoutCancel(ctx)`；`WithoutCancel` **不会剥离 `ctx.Value(txKey{s})`**，若异步任务再次调用 `store.DB(ctx)` 或 `InTx(ctx)`，会拿到已经 `Commit()` 关闭的 `*sql.Tx`（触发 `sql.ErrTxDone`）或误判自己仍在写事务中。
2. **写事务内误触外部 IO 无拦截**：放开 `module → module` 后，上层模块 A 开 `InTx` 调用下游模块 B，若 B 隐式触发了 `process` 或 `agentrun` 外部进程启动，将长时间占住 SQLite 唯一写锁甚至造成死锁。
3. **嵌套 `InTx` 报错被吞导致半提交**：内层 `InTx` 直接复用外层 `*sql.Tx`（无 `SAVEPOINT`），若外层吞掉内层错误继续提交，内层失败前执行的 SQL 会被意外落库。

### 3.2 契约与实现升级方案

在 `daemon/internal/infra/store/store.go` 增加两个纯查询/剥离辅助函数与一个标记接口（不暴露底层 `*sql.Tx`，避免 `store` 与 `storeimpl` 循环依赖）：

```go
// ErrInWriteTx reports an operation (such as external I/O or process spawn) forbidden inside an active write transaction.
var ErrInWriteTx = errors.New("operation forbidden inside an active write transaction")

// TxContextKey marks context keys owned by a store implementation so WithoutTx can strip them without knowing *Store.
type TxContextKey interface{ IsStoreTxKey() }

// WriteTxState is implemented by active write transaction states stored in context.
type WriteTxState interface{ ActiveWriteTx() bool }

// InWriteTx reports whether ctx currently carries an active (unclosed) store write transaction.
func InWriteTx(ctx context.Context) bool

// WithoutTx returns a derived context whose Value returns nil for any TxContextKey (stripping read/write tx handles while preserving trace/logger/cancellation).
func WithoutTx(ctx context.Context) context.Context
```

在 `daemon/internal/infra/store/storeimpl/transaction.go` 实施 4 处改动：

1. **标记接口 + 自定义 `withoutTxContext` 包装**：
   - `txKey{s}`、`readKey{s}` 均实现 `store.TxContextKey`；同时用包内公开槽位（`store.WithWriteTxMarker(ctx, state)`）把 `*writeTx`（实现 `store.WriteTxState`）绑定到 `ctx`，确保跨 `*Store` 实例 `store.InWriteTx(ctx)` 也能准确识别；
   - `store.WithoutTx(ctx)` 返回轻量 `withoutTxContext{Context: ctx}`，对任意 `store.TxContextKey` 返回 `nil`，彻底屏蔽 `txKey{s}`、`readKey{s}` 及写事务标记位（且保留 `trace`、cancellation 与 deadline）。
2. **自动清理已结束事务状态**：
   - `runTx` 在 `tx.Commit()` 成功后（以及 `defer` 回滚后），立即将 `state.closed = true`；
   - 明确 `closed == true` 时的语义：`ActiveWriteTx()` 返回 `false`；`DB(ctx)` 忽略已关闭的 `tx` 回退连接池；`InTx(ctx, fn)` 与 `InReadTx(ctx, fn)` 视作无活跃事务开启新事务；`AfterCommit(ctx, fn)` 视作无活跃事务立即执行 `fn()`；同时所有现有 `AfterCommit` 回调内均显式改用 `store.WithoutTx(context.WithoutCancel(ctx))`（包含 `agentrunimpl/children.go`、`agentimpl/session-commands.go`、`agentconversationimpl/service.go`）。
3. **`poisoned` 防半提交守卫**：

   ```go
   type writeTx struct {
       tx       *sql.Tx
       after    []func()
       poisoned bool
       closed   bool
   }
   ```

   - 嵌套 `InTx` 执行 `fn(ctx)` 返回 `err != nil` 时，立即置 `state.poisoned = true`；
   - 外层 `runTx` 在 `tx.Commit()` 前检查 `if state.poisoned { return errors.New("cannot commit transaction after nested transaction error") }`，走 `defer tx.Rollback()` 彻底回滚。
4. **外部 IO 底座入口守卫（精准区分为“事务内 DB 方法”与“外部 IO 方法”）**：
   - `infra/process/processimpl`：`Start` 与 `Signal` 入口检查 `if store.InWriteTx(ctx) { return ..., fmt.Errorf("...: %w", store.ErrInWriteTx) }`；
   - `infra/agentrun/agentrunimpl`：仅在**非事务外部 IO 入口**（`Steer`、`ApplyPermission`、`Fork`、`Import`、`ListHistory`、`StopBackgroundTasks`、`ReadUsage`、`Models`、`Probe`、`RuntimeSkills`）以及返回的 **`Followup` 闭包**与内部 `Runtime` 外部 IO 调用入口校验 `store.InWriteTx(ctx)`；
   - **明确放行**：`agentrun.Service` 的 `Create`、`Send`、`Interrupt`、`Answer`、`CancelChild`、`Delete`、`Recover` 本身是加入调用方 SQLite 写事务（并产出 `Followup` 闭包）的 DB 状态写入方法，不得被 `InWriteTx` 拦截；`Observer` 回调同样属于写事务内续写，但回调产出的 `Followup` 必须挂到 `AfterCommit` 并经 `store.WithoutTx(ctx)` 执行。

---

## 4. 配套配置同步（Phase 1 必改）

1. **`.golangci.yml`**：
   - line 56 提示文案更新为 `Start child processes through infra/process; only shared/proc and infra/process use os/exec.`
   - line 109 与 line 112 的 `text:` 匹配串同步更新为 `Start child processes through infra/process`
   - line 110 豁免路径从 `^daemon/internal/(infra/proc|platform/process)/` 更新为 `^daemon/internal/(shared/proc|infra/process)/`
   - line 131 `tlscert/store(_test)?\.go$` 正则保持匹配新路径 `shared/tlscert/store.go`
2. **`deadcode.yaml`**：
   - `exempt.infra` 中的 `daemon/internal/infra` 更新为 `daemon/internal/shared`
   - `exempt.example` 同步指向新路径（最终为 `daemon/internal/modules/example`）
3. **`shared/errs/prefixes.json`**：
   - 直接更新为最终路径：`"200": ["daemon/internal/shared", "daemon/internal/gateway"]`、`"202": ["daemon/internal/infra/agentrun"]`、`"204": ["daemon/internal/infra/filestore"]` 及各 `modules/*/contract`
4. **`daemon/sqlc.yaml`**：
   - `schema` 路径更新为 `internal/infra/store/migrations`
   - `agentrun` 与 `filestore` 的 `queries`/`out` 迁至各自 `impl/persistence/`
5. **9 处 `//go:generate go tool mockgen` 指令**：
   - 同步更新 `infra/{agentmemory,agentrun,agentrun/agentrunimpl,credential,native,process,store,stream,ticket}` 中的 `platform/` 路径为 `infra/` 并重跑 `make mock`。

---

## 5. 阶段验证清单

- [ ] `infra/store/storeimpl` 新增单元测试覆盖：
  - `InWriteTx(ctx)` 在事务内为 `true`、事务外与 `WithoutTx(ctx)` 后为 `false`、`Commit` 之后为 `false`；
  - 嵌套 `InTx` 返回错误后，即使外层忽略该错误并返回 `nil`，外层事务仍被强制回滚并报错；
  - `AfterCommit` 回调内使用 `WithoutTx(ctx)` 可安全开启新写事务而不报错；
  - `infra/process` 在 `InWriteTx(ctx)` 下调用返回 `errors.Is(err, store.ErrInWriteTx)`。
- [ ] `make check` 全量通过。
