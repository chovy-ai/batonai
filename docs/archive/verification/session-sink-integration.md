# 会话公共能力下沉：集成交付记录

2026-11-29。依据[总方案](../session-sink-plan.md)、[daemon 子方案](../session-sink-daemon-design.md)和 [web 子方案](../session-sink-web-design.md)，仅实现方案一及已确认的 D1–D7。

后续按用户要求补做的真实 Codex 和桌面联调已通过，见[真实 Codex 验证](session-sink-codex.md)。下文保留最初交付时的检查范围与限制。

## 分支与提交

从真正的远端引用 `refs/remotes/origin/main` 的 `cbbe8c0` 创建工作树。仓库还存在同名本地 `origin/main` 分支，不能以短引用替代远端引用。

| 分支                                | 交付代码 HEAD           | 内容                                                             |
| ----------------------------------- | ----------------------- | ---------------------------------------------------------------- |
| `codex/daemon-session-queue-sink`   | `a3e810b`               | daemon 准备、队列原子切换、验证记录和直接 Send 快照修复          |
| `codex/session-base-web`            | `8388750`               | 公共层、D1、普通会话和任务面板接入；已移除继承的 daemon 准备提交 |
| `codex/session-sink-implementation` | `163ff32`（本记录之前） | 两个子方案联合版本，D5 引用已对齐                                |

两个独立分支均基于 `cbbe8c0`，可分别审查。集成分支通过 cherry-pick 汇集实现，提交 ID 与独立分支不同；它是联合验证版本，不应把它和两个独立分支重复合并。所有提交保留 lefthook，未推送或创建 PR。

Web 独立分支依次为 `e019226`、`e807e14`、`14ee766`、`7ed96ec`、`7be6272`、`8388750`。D1 保持独立提交 `e807e14`，在集成分支对应 `d4476d1`。Daemon 独立分支依次为 `b76f1d3`、`9fbd35b`、`626cb2f`、`a3e810b`。

## 能力归属与协议

| 原职责                           | 目标归属和保持的边界                                                        |
| -------------------------------- | --------------------------------------------------------------------------- |
| 普通会话排队状态机、持久化、调度 | `infra/agentrun` 可选队列；直接发送保留；业务配置通过只读 TurnPreparer 取得 |
| 普通会话摘要、委派、叫醒、旁支   | 仍归 `agentconversation`；D3 的 queue_count 投影在同一事务更新              |
| 普通会话及智能体断开回答文字     | 共用 ResumeText；D4 保留任务面板原文字                                      |
| 会话状态、同步、命令、文件管理   | `packages/session-base`；source 只绑定 ID 并转调 data-service               |
| 输入框、草稿、设置、列表         | 仍归普通会话 feature（D2）                                                  |
| 公共记录、交互、队列视图         | `session-base/views`；D6 的业务插槽按实例登记，纯展示继续使用 `@batonai/ui` |
| 任务执行记录模型与同步           | 共用 session-base；任务业务接口和任务详情视图保持原职责                     |

D1 仅对齐 `issue.proto` 的 `has_older_turns`、快照 `last_seq` 和推送 `from_seq/to_seq`。turns 与 lastSeq 在同一读事务获取；ListTaskTurns 保留全 session 范围，ListTaskEvents 保留 StartSeq-1 下界。普通会话 RPC、业务 ID、事件名称和顺序不变。

D5 在集成版本使用以下新登记错误；旧编号保留历史，不复用。输入不合法 201003 仍归普通会话。

| 旧编号 | 新编号 | TS 名称                    |
| ------ | ------ | -------------------------- |
| 201004 | 202017 | agentQueueFull             |
| 201005 | 202018 | agentQueueRevisionMismatch |
| 201006 | 202019 | agentSubmissionNotQueued   |
| 201010 | 202020 | agentQueueTransition       |
| 201040 | 202021 | agentQueuePaused           |

独立 web 分支仍使用基线错误名，使其可独立通过检查。后合并的一侧须按总方案 §8 对齐 D5；集成版本已在迁移后的 SessionCommandManager 使用 agentQueueRevisionMismatch，并保留 feature 错误文案映射和测试的新名称。旧 feature 命令文件中的公共逻辑已经下沉，不应在解决冲突时恢复它。D7 的基础层队列及回调例外已写入架构规范。

## 联合验证

以下检查针对联合代码 `163ff32`，均成功退出。最终提交仅补交付文档。

| 命令                               | 日志                                     |
| ---------------------------------- | ---------------------------------------- |
| `pnpm format`                      | `/tmp/session-sink-final-format.log`     |
| `pnpm lint`                        | `/tmp/session-sink-final-lint.log`       |
| `pnpm typecheck`                   | `/tmp/session-sink-final-typecheck.log`  |
| `pnpm test`                        | `/tmp/session-sink-final-test.log`       |
| `pnpm test:boundaries`             | `/tmp/session-sink-final-boundaries.log` |
| `GOMAXPROCS=4 make check`          | `/tmp/session-sink-final-check.log`      |
| `make build-daemon build-devtools` | `/tmp/session-sink-final-build.log`      |

D1 的 proto 生成、兼容检查及完整 make check 已在独立提交阶段通过。最终 make check 覆盖普通/dev race、lint、架构、生成、索引和状态码检查。默认并发曾使本机 fixture 初始化超时，限制 Go 并发为 4 后完整通过，未修改超时、断言、规则或阈值。deadcode 保持报告模式：daemon 独立版本 266 项，联合版本 290 项；未将报告通过表述为零发现。

[Daemon 验证清单](session-sink-daemon.md)记录 §16 全部 scripted 隔离场景、真实 WebSocket 推送及 SQLite 迁移/队列回归；11 个实例均已关闭。直接 Send 返回快照与持久化 UpdatedAt 不一致、GetQueue 成功路径包装 nil 两项在复现后修复，并加入回归测试。

[Web 验收记录](../ui-acceptance/session-base/README.md)记录完整 §11 审计、14 张截图及真实队列编辑/取消/保存交互。原子草稿写入、失败保留输入、实例生命周期、复用 session 的 task 绑定和事件补漏均有测试。

## 已知限制

- 浏览器完整套件没有全绿。axe 为 135 通过 / 25 失败，迁移前对照相同；visual 为 130 通过 / 60 失败，迁移前也为 130/60。其中 57 个截图差异、Monaco 和 reasoning 字体失败一致；另外各有一个不同的交互超时，定向重跑通过。原始失败、比较清单及日志均保留，未更新截图基线或放宽规则。
- UI 遵循本项目方案的 `@batonai/ui`，未引入 `@nextop-os/ui-system` 或改变视觉体系。截图和交互使用固定数据夹具，不替代真实 provider 端到端验证。
- Daemon 隔离验证使用 scripted provider；没有调用真实 provider CLI，没有迁移用户生产数据库。
- 0029 按确认方案丢弃升级前未发送的队列项、相关绑定及旧请求回执，暂停状态重置；已发消息和历史保留。升级后以旧请求 ID 重试会被视为新请求。
- `/tmp` 下日志与实例证据是本机临时资料；仓库保留验证结论和 UI 截图，没有提交凭证或实例原始调用记录。
