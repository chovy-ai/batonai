# 子文档 06：核心业务模块 `agentconversation` 迁移方案

> 对应总方案 Phase 4。目标：将当前最庞大、承载 27 个实现文件与 36 个接口方法的 `agentconversationimpl.Service`，拆解为 6 个高内聚子领域对象与 2 个面向对象接入服务，收口 `delegationmcp` 子命令，并在全部模块迁完后彻底上线纯新架构 `devtools/cmd/goarch` 与移除旧目录及旧 JS Go 检测脚本。

---

## 1. 模块边界与资产盘点

| 维度                   | 现状                                                                                                                                                                                                                                                             | 目标                                                                                                                                         |
| :--------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| **对外契约**           | `internal/biz/agentconversation/{agentconversation.go,agentconversation.md}`                                                                                                                                                                                     | `internal/modules/agentconversation/contract/{conversation.go,queue.go,delegation.go,workspace.go,import.go,agentconversation.md}`           |
| **接入协议**           | 2 个 Connect 服务（`AgentConversationService`、`DelegationToolService`）+ stdio MCP（`app/delegationmcp`）                                                                                                                                                       | `internal/service/` 下 `ConversationService` + `DelegationToolService` + `internal/service/delegationmcp/`；`mcp.go` 暴露 `RunDelegationMCP` |
| **专属数据表（8 张）** | `store/agentconversation/queries.sql` 操作 `conversation`、`conversation_creation_receipt`、`conversation_list_counter`、`conversation_project`、`conversation_provider_permission`、`conversation_compaction`、`conversation_import`、`workspace_preview_grant` | `internal/data/persistence/{queries.sql,*.go}`，`GO-SQL-OWNER` 强守卫                                                                        |
| **底座依赖**           | `store`、`agentrun`、`credential`、`httpserver`、`stream` + 本地文件系统（工作区浏览/项目图标）                                                                                                                                                                  | 全部收口到 `internal/data/` 适配器，通过 `module.go` 的 `Deps` 注入                                                                          |
| **跨模块依赖**         | 零（暂不依赖 `modules/agent`；未来如需在对话中引用 Agent 定义，仅单向依赖 `modules/agent/contract`）                                                                                                                                                             | 零依赖（满足 DAG）                                                                                                                           |
| **生命周期**           | `agentconversationimpl.Service` 实现 `lifecycle.Starter`（恢复会话与暂停队列、结算委派）与 `agentrun.Observer`                                                                                                                                                   | `module.go` 返回 `Unit: &lifecycle.Unit{Name: "agentconversation", Service: lifecycle.StarterFunc(...)}`，并在装配时注册轻量 `Observer`      |
| **状态码前缀**         | `201`（`201001` ~ `201040`）                                                                                                                                                                                                                                     | `shared/errs/prefixes.json` 更新为 `daemon/internal/modules/agentconversation/contract`                                                      |

---

## 2. 目标目录结构

```text
daemon/internal/modules/agentconversation/
├── module.go                             # Deps、Module、New(Deps)：自组装 data → biz → service，挂载路由与 lifecycle.Unit
├── mcp.go                                # 暴露 RunDelegationMCP(ctx, cfg) 供 cmd/daemon/main.go 子命令调用
├── contract/                             # 唯一对外契约包（按主题分文件，保持同一 package contract）
│   ├── conversation.go                   # Service 组合接口、Conversation/Snapshot/Patch/Usage、推送常量与核心错误码
│   ├── queue.go                          # SubmitInput/SubmitResult 与 agentrun 队列值类型、错误的别名
│   ├── delegation.go                     # DelegationCaller/Input/Target/Delegation 与委派错误码
│   ├── workspace.go                      # WorkspaceAccess/Directory/File/Location/Grant、FolderProject、ProviderPermission
│   ├── import.go                         # ImportPage/Candidate/Batch/Outcome 与导入错误码
│   └── agentconversation.md              # 词汇与行为契约说明
└── internal/                             # Go 编译器强隔离区
    ├── service/                          # 面向对象接入层（仅做 proto ↔ biz 映射，直接持有所属 *biz 对象）
    │   ├── conversation_service.go       # ConversationService（实现 AgentConversationServiceHandler，持有 6 个子领域对象）
    │   ├── delegation_tool_service.go    # DelegationToolService（实现 DelegationToolServiceHandler，持有 *delegation.DelegationManager）
    │   ├── resources.go                  # proto 视图映射辅助
    │   ├── samples_test.go               # 迁入原 app/agentconversation/samples_test.go
    │   └── delegationmcp/                # stdio MCP 桥接（从 app/delegationmcp 迁入，改引 shared/rpc/daemonclient）
    │       └── delegationmcp.go
    ├── biz/                              # 纯领域逻辑层（零 SQL、零 proto、零 infra、零 OS 文件系统、零 shared/rpc）
    │   ├── conversation/                 # 子领域 1：会话主体、读视图、设置、完成度、资源/用量与自动标题
    │   │   ├── manager.go                # ConversationManager（Create/List/Get/Update/Settings/SetDir/Delete/ReadCompletion/Usage/Resources）
    │   │   ├── unit.go                   # 领域写变更单元（抽象原 service.go 的 change/commit 摘要推进与 AfterCommit 编排）
    │   │   ├── references.go             # 历史对话引用解析与指纹/幂等收据校验（原 references.go + request-receipt.go）
    │   │   ├── title.go                  # 自动标题触发条件判断与调度委托（原 titles.go）
    │   │   └── manager_test.go           # 纯内存单测（创建幂等收据、目录锁定、归档约束、子会话删除拦截、完成度推进）
    │   ├── queue/                        # 子领域 2：用户校验、只读轮次准备、交互应答、事件投影与启动恢复
    │   │   ├── queue.go                  # SubmissionQueue（Submit/Steer/Interrupt/AnswerInteraction/UpdateQueue）
    │   │   ├── prepare.go                # TurnPreparer：读取业务上下文，返回设置、展示事件与 launch 配置
    │   │   ├── callback.go               # ApplyEvents 事件投影（完成位置、标题、预览、queue_count、父会话唤醒）与 RecoverAll
    │   │   └── queue_test.go             # 纯内存单测（命令校验、只读准备、摘要投影；排队规则在 agentrunimpl 的真实 SQLite 测试）
    │   ├── branch/                       # 子领域 3：会话分支（Fork / Side）与上下文压缩（Compact）
    │   │   ├── branch.go                 # BranchManager（ForkConversation / CreateSideConversation / CompactConversation）
    │   │   └── branch_test.go            # 纯内存单测（并发 Fork 串行保护、Side 队列转移 Revision 校验、Compact 幂等）
    │   ├── delegation/                   # 子领域 4：跨会话委派与父会话唤醒
    │   │   ├── delegation.go             # DelegationManager（ListTargets/Create/Read/Cancel/WakeParent）
    │   │   └── delegation_test.go        # 纯内存单测（Token 鉴权、禁止嵌套委派、启动期唤醒入暂停队列、归档拦截）
    │   ├── workspace/                    # 子领域 5：工作区安全浏览、预览授权、项目目录与权限偏好
    │   │   ├── explorer.go               # WorkspaceExplorer（目录遍历规则、路径安全校验、资源定位、预览 Grant）
    │   │   ├── project.go                # ProjectCatalog（AddFolderProject、ProviderPermission）
    │   │   └── workspace_test.go         # 纯内存单测（路径逃逸拦截、Grant 匹配优先级、默认权限持久化）
    │   └── importer/                     # 子领域 6：原生历史会话导入
    │       ├── importer.go               # HistoryImporter（ListNativeHistory / ImportNativeHistory + 互斥防并发导入）
    │       └── importer_test.go          # 纯内存单测（并发导入返回 ErrImportRunning、重复源去重、单条失败隔离）
    └── data/                             # 基础设施适配层（实现 6 个 biz 子领域所需的全部端口）
        ├── persistence/                  # 本模块专属 SQLite 持久化
        │   ├── queries.sql               # 仅操作 8 张专属表（由原 store/agentconversation/queries.sql 迁入）
        │   ├── db.go / models.go / querier.go / queries.sql.go   # sqlc 生成代码
        │   ├── tx.go                     # 适配 infra/store.Store（AfterCommit 自动剥离 txKey）
        │   ├── conversation_repo.go      # 会话、收据、ListSeq、子会话查询
        │   ├── workspace_repo.go         # workspace_preview_grant、conversation_project、provider_permission
        │   └── history_repo.go           # conversation_compaction、conversation_import
        ├── runtime/                      # 适配 infra/agentrun + credential + httpserver + stream
        │   ├── runtime.go                # 封装 agentrun.Service（含 Delegation MCP 凭据签发与 Followup 调度）
        │   ├── observer.go               # 实现 agentrun.Observer，将 OnEvents 路由到 *queue.SubmissionQueue
        │   └── publisher.go              # 封装 stream.Hub 推送（使用 store.WithoutTx 后的无事务 ctx）
        └── workspace/                    # 适配本地 OS 文件系统（os.OpenRoot / syscall.Stat_t / x/sys/unix / http.DetectContentType / os.Stat）
            ├── fs.go                     # 沙箱目录枚举、安全读文件、inode identity 校验、MIME 探测、路径合法性检查
            └── icon_reader.go            # 项目图标读取与 sync.Map 内存缓存（原 project_icon.go + project_icon_test.go）
```

---

## 3. 核心重构要点与关键解耦

### 3.1 27 个文件 → 6 个子领域的映射与零环依赖设计

模块内部子领域之间维持清晰的单向依赖关系（严禁循环）：

- `biz/conversation` 处于最底层，提供 `ConversationUnit`（事务内读/写会话行、分配 `ListSeq`、收集 `AfterCommit` 动作）与基础读取能力；通过极小 `ChildCleaner` 端口（由 `biz/delegation` 实现并在 `module.go` 注入）支持 `DeleteConversation` 级联清理子会话；
- `biz/queue` 依赖 `biz/conversation`，持有共享恢复态标志（`starting *atomic.Bool` 或 `RecoveryState` 端口）与极小 `DelegationWaker` 端口（由 `biz/delegation` 实现并在 `module.go` 注入），彻底打破“队列折叠事件 ↔ 委派唤醒父会话”的潜在循环；
- `biz/delegation` 依赖 `biz/conversation` 与 `biz/queue`（通过 runtime 的 Submit/HoldQueue 向父会话排入唤醒消息，以极小事件投影端口复用当前 ChangeUnit 并感知恢复态）；
- `biz/branch` 依赖 `biz/conversation` 与 `biz/queue`（Side 会话创建时同事务转移源队列项）；
- `biz/workspace` 与 `biz/importer` 相互独立，仅依赖自身端口和 `biz/conversation` 基础类型。

### 3.2 剥离 OS 文件系统 I/O：让 `biz/workspace` 回归纯领域层

原 `workspace-files.go`、`workspace-grants.go`、`workspace-location.go`、`projects.go`、`project_icon.go` 将业务规则（白名单匹配、Grant 优先级、路径规范）与 `os.OpenRoot`、`os.Stat`、`syscall.Stat_t`、`golang.org/x/sys/unix`、`http.DetectContentType` 混写在一起。重构后：

- `data/workspace/fs.go` 封装所有 OS / syscall / MIME 探测细节；
- `data/workspace/icon_reader.go` 负责图标文件探测与 `sync.Map` 缓存（原 `project_icon_test.go` 随其迁入）；
- 排队附件的引用统一由 `infra/agentrun` 以 session 身份持有，业务模块不再管理文件引用；
- `biz/workspace/` 仅通过 `WorkspaceFS` 接口操作抽象文件系统，单测零磁盘触碰、毫秒级完成。

### 3.3 彻底根除 `AfterCommit` 事务上下文泄漏与 Shared Kernel 边界

- `data/persistence/tx.go` 暴露 `AfterCommit(ctx, func(detachedCtx context.Context))`，在提交后回调触发时统一注入 `store.WithoutTx(context.WithoutCancel(ctx))`；
- `contract/` 复用 `infra/agentrun` 纯值类型（`Provider`、`Model`、`Settings`、`Turn`、`Message`、`NativeCandidate` 等）；`data/runtime/` 负责翻译 `agentrun.Err*`、`Event*`、`Interaction*`、`Item*` 与 `Followup`，确保 `internal/biz/**` 零 `infra/**` import（严格通过 `GO-LAYER-04`）。

### 3.4 砍掉巨型 36 方法 `contract.Service` 门面

`ConversationService` 直接按子领域持有 6 个领域对象；`contract/` 拆分为窄契约接口（`ConversationService`、`QueueService`、`BranchService`、`DelegationService`、`WorkspaceService`、`ImporterService`），`Module` 直接按字段暴露，不再维护 36 方法巨型 `Service` 门面；`cmd/daemon/conversation_test.go` 直接切到新 `Module` 窄契约或 `ConnectRoutes`。

---

## 4. Phase 4 收尾清理清单（全仓切入纯粹新架构）

当 `modules/agentconversation` 迁移并通过全部回归测试后，执行全仓收尾：

1. **删除旧目录**：确认旧 `daemon/internal/app/`、`daemon/internal/biz/`、`daemon/internal/platform/` 均已清空并彻底移除（保留新的四区 `modules/`、`gateway/`、`infra/`、`shared/`）；
2. **上线纯净 `devtools/cmd/goarch`**：按最终四区架构直接启用全部 18 条规则（无过渡兼容分支）；
3. **移除旧 JS Go 架构检测脚本**：删除 `scripts/arch/{go-imports,go-layers,go-migrations,go-layer-fixtures}.mjs` 与 `scripts/arch/goscan/`，更新 `scripts/arch-check.mjs` 与 `scripts/arch-check-test.mjs`；
4. **同步工程脚本与索引**：
   - 更新 `scripts/new-module.mjs` 支持 `LAYER=module` 与 `LAYER=infra`；
   - 更新 `scripts/gen-index.mjs` 并运行 `make gen-index` 刷新 `AGENTS.md` 模块索引表；
   - 运行 `make gen-codes` 刷新 `docs/status-codes.md`；
   - 运行 `make sqlc`、`make wire`、`make mock` 确认零漂移；
   - 更新 `deadcode.yaml` 清理旧路径豁免；
5. **全量门禁验证**：运行 `make check`（涵盖 `goarch-check`、TS/UI `arch-check`、`sqlc-check`、`wire-check`、`codes-check`、`index-check`、全量 Go `-race` 测试、`golangci-lint`、`deadcode`）。

---

## 5. 阶段验证清单

- [ ] `internal/biz/{conversation,queue,branch,delegation,workspace,importer}` 均具备纯内存 `*_test.go` 且全绿；
- [ ] `daemon/cmd/daemon/conversation_test.go`、10 个 `conversation_*_test.go`（共 11 个）与 `delegation_test.go` 全绿；
- [ ] `daemon/internal/{app,biz,platform}` 已彻底清空移除；
- [ ] `make check` 全绿，且 `make goarch-check` 耗时显著低于旧 Node 链路。

## 2026-11-29：队列下沉后的边界

以[daemon 下沉方案](../session-sink-daemon-design.md)和 [agentrun 契约](../../daemon/internal/infra/agentrun/agentrun.go)为当前实现。原 `biz/queue` 只保留用户检查、PrepareTurn 和 ApplyEvents；队列规则及原 submission 仓储移入 `infra/agentrun`，存入独立的 `agentrun_queue` / `agentrun_submission`。业务表只保留 queue_count 投影。普通会话 RPC、ID、事件载荷与顺序保持不变。

委派仍是本模块业务：叫醒和子对话首轮调用 Submit，恢复叫醒 Deferred 后 HoldQueue；旁支 TakeQueued 后校验用户输入再 Submit。配置准备回调只读当前 session、已入库业务行和引用内容。文件统一由 session 持有，删除对话不另释放旧 owner。agent 只改用 ResumeText；issue 和 IM 排队不变。
