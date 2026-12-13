# 业务层重做：进度与交接

> 本目录是实施过程中的工作文档，不是正式设计。合回 `main`（第 7 步）之前删除整个目录。

设计文档是 `docs/business-layer-design.md`，在分支 `codex/t3-design-lessons`（PR #120）上，§11 第 1、2、4、13 项已标为已决定。设计文档很长，本目录的简报已经按步骤提炼过，先读简报；只有简报说不清时再回到设计文档查对应小节。

## 1. 流程

- **集成分支**：`codex/business-layer`。每一步一个 PR 合进集成分支，第 7 步才整体合回 `main`。新旧实现的包路径、表名和 proto 服务名相同，不能在 `main` 上共存。
- **分支**：每步一个 `codex/bl-step<N>-<summary>`，基于上一步的分支堆叠，直到上一步的 PR 合进集成分支。
- **旧测试**：第 1 步给 `daemon/cmd/daemon` 下的旧测试加了 `//go:build legacy`。哪一步重建了对应能力，就在哪一步改写这些测试并去掉标签。对应的旧测试全部改写并通过，这一步才算完成。
- **每步的检查**：`make fmt` → `make check`（wire、sqlc、lint、goarch、test）；改了 TS 跑 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；改了 proto 跑 `pnpm gen:proto`、`pnpm breaking:proto`（这次是有意破坏兼容，PR 里写明）；新增契约跑 `make gen-index`；新增状态码跑 `make gen-codes`。
- **实机验证**：`make build-daemon build-devtools` 后用 `bin/batonctl up` 起隔离实例，`call` / `watch` → `logs --trace` → `db` → `down`（见 `docs/architecture.md` §9.7）。
- **做法**：每步先写简报（表、契约、流程、要保留的旧行为和旧代码位置、状态码），再分阶段实现。每个阶段结束时在计划文件的 Progress log 里写下做了什么、偏离了什么、下一阶段要知道什么。旧代码在提交 `787a1bb6`，用 `git show 787a1bb6:<path>` 读。

## 2. 进度

| 步  | 内容                                                                         | 状态                                   | 分支 / PR                              |
| --- | ---------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------- |
| 1   | 新基线迁移 `0100`、删除旧业务模块和 im/issue、agentrun 收缩为只调度 provider | 完成，PR 待合并                        | `codex/bl-step1-foundation`，PR #123   |
| 2   | `modules/agentconversation`（12 张表）                                       | 完成，PR 待合并                        | `codex/bl-step2-conversation`，PR #125 |
| 3   | `modules/agent`（定义、技能、router、创建钩子、定义 TurnSource）             | 完成，PR 待合并                        | `codex/bl-step3-agent`，PR #126        |
| 4   | `modules/memory`（dreaming 之前的行为）                                      | 完成，PR 待合并                        | `codex/bl-step4-memory`，PR #128       |
| 5   | `modules/delegation`                                                         | 完成，全部检查通过并已用 batonctl 验证 | `codex/bl-step5-delegation`            |
| 6   | 前端                                                                         | 未开始                                 | —                                      |
| 7   | 切换：合回 `main`，按设计 §12.4 清库                                         | 未开始                                 | —                                      |

依赖顺序：2 → 3 → 4 和 5（可并行）→ 6 → 7。

### 第 2 步的现状

计划和每阶段的记录在 [step2-plan.md](step2-plan.md)，规格在 [step2-brief.md](step2-brief.md)。

- 阶段 1：契约、`queries.sql` + sqlc、纯 biz 包（`session`、`queue`、`interaction`、`turn`、`list`）。
- 阶段 2：工作单元、提交与派发、事件接收、打断 / steer / 回答。随后做了一次分层重构：编排在 `internal/biz/conversation`，biz 通过 `ports.go`、`repository.go` 里的接口依赖存储和运行时，`internal/data/repository`、`internal/data/runtime` 实现这些接口。
- 阶段 3：创建、列表与搜索、各类读取、压缩、归档 / 置顶 / 改名、已读、设置、provider 权限、删除、树操作、给其他模块的读取、`VerifyToken`、标题任务、启动恢复（lifecycle Starter）、事件清理（infra scheduler 每日触发）。`module.go` 已有 `agentconversation.New(*Deps) *Module`。
- 阶段 4：proto 更新与生成（删 `agent_session.proto`）、`internal/service/` Connect 服务与 DTO 映射、更新样例、`cmd/daemon` 接线（Recovery 先于网关与 scheduler 启动，传入真实 credential/httpserver/executable）、TS data-service 与 sandboxes/devtools 适配、改写并启用 `cmd/daemon` 下的 `conversation_*_test.go` 与 `dev_enabled_test.go`（删除 fork/side/workspace/import 测试与旧 `agent_runtime_mock_test.go`）、全部检查通过并用 `batonctl` 完成重启接回原生会话的端到端验证。

### 第 2 步阶段 4（下一件事）

1. proto：按 step2-brief §6 改 `proto/batonai/daemon/v1/agent_conversation.proto`，删除 `agent_session.proto`，保持 `delegation.proto` 引用的消息兼容，`pnpm gen:proto`。
2. `internal/service/`：Connect 服务和 DTO 映射，返回体 `{code, msg, trace_id, data}`。
3. 接线：`daemon/cmd/daemon/composition.go`、`wire.go`、`wire_gen.go`。`Recovery` 单元要在网关和任何会发 provider 工作的单元之前启动；其他模块的创建钩子、TurnSource、删除钩子和事件观察者要在 `Recovery` 启动前注册。给 Runtime 传真实的 `credential`、`httpserver` 和 daemon 可执行文件路径。
4. TS：按 proto 变化修 data-service 的映射，让 `pnpm typecheck` 通过。
5. 旧测试：改写并启用 `daemon/cmd/daemon/conversation_*_test.go` 和 `agent_runtime_mock_test.go`；fork、side、workspace、import 这些能力已删除，对应测试直接删。
6. `make gen-index`、`make check`、pnpm 四项检查、`pnpm breaking:proto`。
7. batonctl：用 scripted provider 让一个主会话完成完整对话，重启 daemon 后能接回原生会话。
8. 整理提交，开 PR（base 为 `codex/bl-step1-foundation`，#123 合并后改为 `codex/business-layer`）。

### 第 3–5 步

规格在 [steps345-brief.md](steps345-brief.md)，A 节 agent、B 节 memory、C 节 delegation。D 节的问题已全部决定，见下面 §3。第 2 步已经按这些决定提供了所需的接口（`RegisterCreation`、`RegisterTurnSource(slot, src)`、`BeforeDelete(fn(ctx, Session))`、`VerifyToken`、`DispatchHeld`、`RecentChildCwds`、`GetMany`、`ListInteractions` 等），以 `modules/agentconversation/contract` 为准。

## 3. 已决定事项

- 2026-12-13：用集成分支；删除 im 和 issue 的代码；保留 `infra/providers/*` 和 `infra/agentrun/adapterkit`；新词汇表整体接受。
- 2026-12-13，第 3–5 步：
  - 记忆模块先不做 dreaming，按 dreaming 之前的行为（提交 `c40b4650^`）重建，dreaming 以后再加。
  - 审批范围 `parent_session` 改为 `root_session`。
  - router 只允许编辑 `instructions`，其他字段返回 `100002`。
  - `RestoreAgent` 恢复定义后，重新派发删除/归档期间挂起的队列（通过 `Sessions.DispatchHeld(ctx, agentID)`）。
  - 214001、214003 的文案可以改写，状态码不变。
  - 第 2 步补充：`BeforeDelete` 拿到完整的 `Session`（含 `agent_id`）；TurnSource 按固定槽位 定义 → 记忆 → 委派 合并；`TurnInput.Submission` 带 `mentions`；新增 `RecentChildCwds`。
- 第 2 步实现中定下的：`VerifyToken` 失败用新码 `201017 invalid_session_token`（201015 保留不用）；token 主体为 `session/<id>`，每个会话一个；容量准入在写事务里统计运行中的 turn，每次 turn 结束、删除和取消归档时补位；`session.failed` 由会话模块把运行中的 turn 标为失败；事件清理永远保留 `completion_seq` 指向的事件；`LaunchPart` 暂不加 `WritableDirs`、`DisableNativeMemory`（第 4 步再定）。

## 4. 待确认和风险

- `devtools/internal/archcheck/rules_sql.go`：把 12 张会话表的归属从 `infra/agentrun` 改到 `modules/agentconversation`。这是登记归属，不是放宽规则，但规则文件改动需要用户确认。
- 第 1 步与设计不同的三点（已写在 PR #123）：旧迁移文件保留不删，只嵌入 `01*.sql`；前端入口没有屏蔽，启动任务把错误留在 model 上；容量通知改由会话模块自己统计。
- 第 2 步各阶段的偏离和未决问题见 step2-plan.md 的 Progress log，主要是：编排放在 `biz/conversation`；`contract/provider.go` 转出 biz 需要的 agentrun 类型；压缩除归档外的前置条件都返回 201011；`ListResources` 的 limit 按来源计数。
- 查询目前由模块内集成测试覆盖，还没有经过 RPC 和真实 provider 的端到端验证（阶段 4 的 batonctl 验证）。

## 5. 本目录的文件

- [step1-overview-brief.md](step1-overview-brief.md)：整体实施方式和第 1 步简报。
- [step2-brief.md](step2-brief.md)：第 2 步规格（表、契约、流程、旧行为清单、proto、状态码、缺口）。
- [step2-plan.md](step2-plan.md)：第 2 步的决定、阶段划分和各阶段记录。
- [step3-plan.md](step3-plan.md)：第 3 步 `modules/agent` 的实现记录。
- [step4-plan.md](step4-plan.md)：第 4 步 `modules/memory` 的实现记录。
- [step5-plan.md](step5-plan.md)：第 5 步 `modules/delegation` 的实现记录。
- [steps345-brief.md](steps345-brief.md)：第 3、4、5 步的规格和对第 2 步的需求。
