# 子文档 03：Go 原生架构检测工具（`devtools/cmd/goarch`）与工程脚手架方案

> 对应总方案 Phase 4（不保留向后兼容双轨，直接按最终四区架构落地并移除旧 JS Go 检测脚本）。目标：用原生并发 Go 程序取代“Node 调 6 次 `go list` + `go run goscan`”的慢链路，同时补齐新架构的全部边界与表归属守卫。

---

## 1. 为什么将 Go 侧检测迁为原生 Go 工具

现状链路（[scripts/arch/go-imports.mjs](file:///Users/zhengweibin/Desktop/new-multica/.claude/worktrees/codex+daemon-microservices/scripts/arch/go-imports.mjs) + `go-layers.mjs` + `goscan/main.go`）的性能瓶颈：

1. Node 串行调用 `go list -json` 6 次（`shared`、`daemon`、`daemon -tags dev`、`server`、`devtools`、`devtools -tags dev`）；
2. Node 再次调用 `go run scripts/arch/goscan/main.go`（每次编译+启动）并通过 stdin/stdout 传大段 JSON；
3. JS 端做字符串解析和规则匹配，每次修改 Go 规则还要维护两套语言（Go 扫描 + JS 规则 + JS fixtures）。

**新方案（`devtools/cmd/goarch` + `devtools/internal/archcheck`）**：

- **单进程零子进程（除迁移 git diff 检查外）**：直接 `filepath.WalkDir` 遍历 `shared/`、`daemon/`、`server/`、`devtools/`（跳过 `testdata/` 与隐藏目录），用固定 worker pool（`runtime.GOMAXPROCS(0)`）并发调用标准库 `go/parser.ParseFile` 解析全部 `.go` 文件（自动包含 `//go:build dev` 等所有 build tag 文件，无需分两次扫描！）；
- **直接解析 `queries.sql`**：同进程读取各 `persistence/queries.sql` 检查 SQL 表归属；
- **耗时预期**：全仓数百个 Go 文件在 Apple Silicon 上全量扫描 + 规则校验预计 **< 80ms**；
- **测试体验**：正反样例直接写成标准 Go `go test ./devtools/internal/archcheck/...`，无需通过 Node 启动临时目录和 `go run`。

---

## 2. `devtools/internal/archcheck` 目录与检查规则设计

```text
devtools/
├── cmd/goarch/
│   └── main.go                     # CLI 入口：支持 --root、退出码 0/1（纯最终四区规则，无 legacy 兼容分支）
└── internal/archcheck/
    ├── archcheck.go                # 入口 Run(root) []Violation，并发扫描与规则调度
    ├── scan.go                     # 并发 AST 扫描：imports（含 dot-import）、selectors、go 语句、lifecycle.Runner、sqlc 头注释
    ├── rules_workspace.go          # 跨 Go module 规则：daemon↔server、shared 隔离、GO-DEVTOOLS、GO-IMPORT(*impl & module 顶层)
    ├── rules_daemon.go             # daemon 新四区规则：GO-LAYER-01~07、GO-MODEL-01~02、GO-DIR-01~02、GO-COMMON、GO-ERR、GO-TIME
    ├── rules_dag.go                # modules 间依赖 DAG 校验（显式检测并打印环路径，双保险于 Go 编译器）
    ├── rules_sql.go                # GO-SQL-OWNER（解析各 queries.sql 校验表归属，正确处理 CTE 与 ON CONFLICT DO UPDATE）+ GO-MIGRATE
    └── archcheck_test.go           # 全规则正反样例单测（使用 t.TempDir）
```

### 全量规则清单（与 `docs/architecture.md` §9.3.13 严格一一对应；`GO-GLOBAL`/`GO-EXEC` 由 golangci-lint 承担）

| 规则编号       | 检查内容                                                                                                                                                                                                                                | 实现方式                                                                                                                                       |
| :------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| `GO-LAYER-01`  | `shared/**` 禁引 `gateway/**`、`modules/**`、`infra/**`                                                                                                                                                                                 | AST import 校验                                                                                                                                |
| `GO-LAYER-02`  | `infra/**` 禁引 `gateway/**`、`modules/**`                                                                                                                                                                                              | AST import 校验                                                                                                                                |
| `GO-LAYER-03`  | `modules/<A>` 只能经 `module.go` 与 `internal/data` 引用 `modules/<B>/contract`（DAG 禁环）；禁引 `modules/<B>` 顶层装配包                                                                                                              | AST import + 模块依赖图 DFS 判环                                                                                                               |
| `GO-LAYER-04`  | `modules/*/internal/biz/**` 禁引 `internal/service`、`internal/data`、`infra/**`、`gateway/**`、`shared/rpc/**`、`shared/gen`、`database/sql`、`modernc.org/sqlite`、`connectrpc.com/connect`、其他 `modules/**`                        | AST import 校验                                                                                                                                |
| `GO-LAYER-05`  | `gateway/**` 只能引 `modules/*/contract`、`shared/**` 与传输类 `infra/{native,stream,ticket}`                                                                                                                                           | AST import 校验                                                                                                                                |
| `GO-LAYER-06`  | 只有 `modules/*/internal/service/**`、`shared/rpc/**` 和 `gateway/**` 可引 `shared/gen` 或 `connectrpc.com/connect`                                                                                                                     | AST import 校验                                                                                                                                |
| `GO-LAYER-07`  | 只有 `infra/**` 可实现 `lifecycle.Runner` 或写 `go` 语句；豁免 `gateway/ws.(*Handler).serveConnection`、`shared/lifecycle`（含 `lifecycle_test.go`）、`shared/safego`                                                                   | AST `GoStmt` / `FuncDecl` / 嵌入字段校验                                                                                                       |
| `GO-MODEL-01`  | `modules/*/contract/**` 禁引 `shared/gen`、`database/sql`、`modernc.org/sqlite`、sqlc 生成包、`infra/store` 或任何 `infra/*impl`（允许 Shared Kernel 引用 `infra/agentrun`、`infra/agentmemory` 纯值类型）                              | AST import 校验                                                                                                                                |
| `GO-MODEL-02`  | sqlc 生成代码与行结构仅允许存在于 `modules/<mod>/internal/data/persistence/` 或 `infra/<cap>/<cap>impl/persistence/`，且仅限同模块 `internal/data` 或同底座 `impl` 引用                                                                 | 识别 `// Code generated by sqlc` + import 校验                                                                                                 |
| `GO-SQL-OWNER` | 每个 `queries.sql` 只能操作表归属清单中属于本模块/本底座的表（防跨模块偷查表）                                                                                                                                                          | 词法扫描剥离注释/CTE/`ON CONFLICT DO UPDATE` 后提取 `FROM/JOIN/INTO/UPDATE` 表名比对                                                           |
| `GO-IMPORT`    | `modules/<mod>` 顶层装配包仅允许 `cmd/daemon` 引用；`infra/<cap>impl` 与 `server/*impl` 仅允许 `cmd/` 或其自身引用；`daemon`↔`server` 禁互引；顶层 `shared` 仅引自身                                                                    | AST import 校验                                                                                                                                |
| `GO-DIR-01`    | `daemon/internal/` 顶层仅允许 `modules`、`gateway`、`infra`、`shared`；`modules/<mod>/` 仅允许 `contract/`、`module.go`（及可选 `mcp.go`）、`internal/{service,biz,data}`；`infra/<cap>/` 仅允许 `<cap>.go`、`<cap>impl/`、`<cap>test/` | 目录扫描校验                                                                                                                                   |
| `GO-DIR-02`    | `*test/`（mock 包）只能被 `*_test.go` 引用                                                                                                                                                                                              | AST import 校验                                                                                                                                |
| `GO-COMMON`    | `common/**` 不能引用同区普通模块                                                                                                                                                                                                        | AST import 校验                                                                                                                                |
| `GO-MIGRATE`   | 已提交的 `daemon/internal/infra/store/migrations/*.sql` 不可修改或删除                                                                                                                                                                  | 对 `merge-base HEAD origin/main` 与 `HEAD` 执行 `git diff --no-renames --diff-filter=DMRT -- <migrations>`（`origin/main` 缺失时 fail-closed） |
| `GO-ERR`       | 仅限 `daemon/internal/**` 非测试文件：`connect.NewError` 仅允许出现在 `shared/rpc/errmap`；`envelope.Fill` 仅允许出现在 `shared/rpc/reply`；禁止对上述包使用 dot-import                                                                 | AST SelectorExpr + dot-import 校验                                                                                                             |
| `GO-TIME`      | `modules/*/internal/biz/**` 非测试文件禁调 `time.Now`/`time.Since`/`time.Until`/`uuid.New*`，且禁止对 `time`/`uuid` 使用 dot-import                                                                                                     | AST SelectorExpr + dot-import 校验                                                                                                             |
| `GO-DEVTOOLS`  | `daemon/cmd/**` 非测试文件禁引 `devtools/**`                                                                                                                                                                                            | AST import 校验                                                                                                                                |

---

## 3. 配套脚本与 Makefile 改造清单

### 3.1 `Makefile`

- 将 `goarch-check` 加入 `.PHONY`，按需缓存构建 `.tools/bin/goarch`（依赖 `devtools/cmd/goarch`、`devtools/internal/archcheck` 源文件），日常直接跑编译产物：

  ```makefile
  .tools/bin/goarch: $(wildcard devtools/cmd/goarch/*.go devtools/internal/archcheck/*.go)
  	@mkdir -p .tools/bin
  	go build -C devtools -o ../.tools/bin/goarch ./cmd/goarch
  goarch-check: .tools/bin/goarch
  	.tools/bin/goarch --root .
  arch-check: goarch-check
  	node scripts/arch-check.mjs
  ```
- `scripts/arch-check.mjs` 移除 `checkGoModules` 和 `checkGoMigrations` 调用，只保留 `checkLintSuppressions`、`checkTypeScript`、`checkUi`。
- 直接清理删除：`scripts/arch/{go-imports,go-layers,go-migrations,go-layer-fixtures}.mjs` 与 `scripts/arch/goscan/`，以及 `scripts/arch-check-test.mjs` 中的 Go 测试段。

### 3.2 `scripts/generated-check.mjs`（修复多目录 `sqlc` 检测）

- 检查 `sqlc` 时，直接解析 `daemon/sqlc.yaml` 中的所有 `out:` 路径，逐目录做前后快照比对。

### 3.3 `scripts/gen-index.mjs`（更新 `AGENTS.md` 模块索引扫描）

- 扫描 `daemon/internal/modules/<mod>/contract/` 中带 `// Package contract` 注释的任意 `.go` 文件（不要求固定文件名 `contract/<mod>.go`），登记为 `| daemon/modules/<mod> | daemon/internal/modules/<mod>/contract/ | daemon/internal/modules/<mod>/internal/ | <职责> |`；
- 扫描 `daemon/internal/infra/<cap>/<cap>.go`：提取包注释，登记为 `| daemon/infra/<cap> | daemon/internal/infra/<cap>/<cap>.go | daemon/internal/infra/<cap>/<cap>impl/ | <职责> |`；
- 跳过 `gateway/` 与 `shared/`。

### 3.4 `scripts/new-module.mjs`（升级脚手架）

改为支持两种类型：

- `make new-module LAYER=module NAME=<名称>`：生成标准逻辑微服务骨架（`contract/<name>.go`、`module.go`、`internal/service/<name>_service.go`、`internal/biz/<name>/<name>.go` + `_test.go`、`internal/data/data.go`），自动插入 `daemon/cmd/daemon/wire.go`、`composition.go` 标记位并更新模块索引；
- `make new-module LAYER=infra NAME=<名称>`：沿用 `<name>.go` + `<name>impl/` 底座模板。

### 3.5 `scripts/codes/main.go` & `shared/errs/prefixes.json`

- `scripts/codes/main.go` 本身逻辑无需大改（已走目录前缀匹配），只需同步更新 `shared/errs/prefixes.json` 指向新的 `modules/*/contract`、`infra/*`、`shared`、`gateway` 目录，并重新运行 `make gen-codes` 更新 `docs/status-codes.md` 中的 Package 列。
- **可选增强**：`codes/main.go` 增加校验——业务模块的 `errs.New` 只允许定义在 `modules/*/contract` 内，防止错误码散落到 `internal/`。

---

## 4. 阶段验证清单

- [ ] `go test -race ./devtools/internal/archcheck/...` 覆盖全部 18 条规则的正反样例并 100% 通过；
- [ ] `make goarch-check` 实测执行时间显著快于原 Node + `go list` ×6 链路；
- [ ] `make sqlc-check`、`make index-check`、`make codes-check`、`make check` 全绿。
