# Delegation web 实施与验证

2026-11-30。基于远端 `refs/remotes/origin/main` 的 `cb2a1ed`，工作树 `/Users/zhengweibin/.t3/worktrees/new-multica/delegation-implementation`，分支 `codex/delegation-implementation`。依据 [总方案](../delegation-plan.md) 和 [web 子方案](../delegation-web-design.md) 实施；本记录仅覆盖 web，不将夹具验证视为真实 provider 端到端验证。

## 实现与接口归属

| 原职责 / 概念                                          | 本次归属与行为                                                                                                                                              |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 普通对话输入框的文字、附件、上传、粘贴、路径与队列编辑 | `session-base` 的公共 composer；普通对话 facade 保留设置、引用、首条消息创建流程。已有对话通过共享视图直接提交；首条消息由 feature 创建后提交               |
| 旧 child conversation 和 item 状态拼接                 | `delegation-base` 按运行时 task ID 读写独立任务。移除旧 `delegationStatus`、标题关联、`runningDelegations` 与 `parentConversationId` 状态源                 |
| 委派推送与列表汇总                                     | Ready job 等订阅确认后读快照；批量 holds、重连重读、打开子任务时按 owner 选择 source。汇总中 queued 不计 running，快照更新不重复计算推送增量                |
| 子任务展示、提问与授权                                 | 9 种任务状态、完整/后续紧凑卡片；once/session/parent_session 授权、问题选择与自定义输入、失败保留操作；授权次数和子会话记录注记                             |
| 子会话                                                 | 专属 `/delegations/:taskId` 页面，返回主会话；共享记录、文件改动展示、队列、输入和停止，嵌套委派入口与摘要。工作区面板/分叉不进入这个视图                   |
| 智能体聊天                                             | chat source 列表、新建时选目录、首条输入失败保留、打开/重命名/归档/恢复/删除；归档只读；`/agents/:agentId/chats/new` 和 `/agents/:agentId/chats/:sessionId` |
| @ 派给                                                 | provider/agent 稳定 ID 写入 `SubmitItem.mentions`；公共草稿、重启恢复和队列编辑保留 mentions，删掉文字后不提交对应目标                                      |
| 系统队列消息                                           | 不渲染 delegation 项；重排保留隐藏项原位置；即使没有可见项也保留暂停/恢复提示；空闲且队列非空时提示等待容量                                                 |

RPC、owner kind、task/status、`delegation_task.updated`、`agent-session:<id>` 与 `agent-sessions` 推送遵循 daemon/data-service 契约。agent source 只绑定 ID 并转调；快照使用 data-service 的原子 `getSnapshot`，包含 session、turns、queue、submissions 与 lastSeq。业务读写仍通过 data-service，未引入其他 UI 系统或依赖。

UI 使用 `@batonai/ui/components` / `@batonai/ui/icons` 和既有语义 token；仅共享委派卡片增加状态文案、目标名称和 compact 参数。未修改全局样式或视觉基线。新增 composer 复用原有 `ConversationComposer`，共享上传中提示与中英文操作文案。

## 自动化检查

最终代码检查：

| 命令                                         | 结果                                               |
| -------------------------------------------- | -------------------------------------------------- |
| `pnpm format`                                | 通过                                               |
| `pnpm lint`                                  | 通过；含模块边界、索引、状态码和 fatal reason 检查 |
| `pnpm typecheck`                             | 12 个任务通过                                      |
| `pnpm test`                                  | 11 个任务、875 个测试通过                          |
| `pnpm test:boundaries`                       | 全部允许/拒绝 fixture 通过                         |
| 新增两个 Storybook 文件的定向 browser vitest | 2 个文件、15 个 stories 通过                       |

重要回归覆盖：delegation 6 tests、session-base 35 tests、agent 24 tests、ordinary conversation 48 tests。新增用例覆盖订阅确认前不读取、重连清除缺失聊天、删除推送不被旧快照复活、旧请求失败不覆盖新状态、agent/agentconversation 两种 owner、汇总快照不重复计数、授权重试、公共 composer 多持有者、草稿恢复、queue-edit mentions、存储搬迁失败及隐藏唤醒项重排。既有应用无界面组装/启动测试也通过。

边界规则只按方案扩展公共层依赖；业务实现仍不能直接读其他数据服务。既有 `packages/features/agent/stories/agent-config-fixture.ts` 作为组合根精确允许 common `/register` 入口，其他 stories 未放开。delegation 的 `*.test.ts` 仅额外允许装配 session-base 所需的 `IFileDataService` mock；生产文件仍拒绝该依赖，均有允许/拒绝 fixture。未调整第三方 lint 阈值或添加抑制。

## Chromium 验证

按仓库 `verify-ui` skill 启动 Storybook 6017，核对 `/index.json` 后使用 pinned Playwright Chromium。逐张打开截图检查，无 pageerror 或横向溢出。截图与完整日志保存在忽略目录：

`/Users/zhengweibin/.t3/worktrees/new-multica/delegation-implementation/packages/ui/out/delegation-verification/`

| Story                                  | 主题 / 视口                   | 观察                                                                       |
| -------------------------------------- | ----------------------------- | -------------------------------------------------------------------------- |
| `conversation-delegation--all-states`  | light 800×1000、dark 390×1000 | 9 种状态可区分，目标可见，后续紧凑项不显示摘要；窄屏保留状态与进入入口     |
| `agent-chat--new-chat`                 | light 1200×800、dark 390×800  | 目录与首条输入同列，输入/附件/@/发送可见，无裁切                           |
| `agent-chat--conversation`             | dark 1200×800                 | 记录区和底部共享 composer 分离，空态反馈清楚                               |
| `agent-configuration-v2--detail-light` | light 1200×900                | 智能体详情显示真实聊天列表、归档和新建入口                                 |
| `agent-chat--delegation-approval`      | light 1200×900、dark 390×900  | 真实 service-backed 卡片显示授权次数，三种范围与拒绝入口；窄屏操作自然换行 |
| `agent-chat--delegation-question`      | light 1200×900、dark 390×900  | 多选后继续输入自定义答案，选中项保持；回答/跳过可见                        |

截图文件名为 `batonai-<story>-<theme>-<width>.png`，对应机器记录为 `delegation-ui-findings.json` 和 `delegation-interaction-findings.json`。

## 全量浏览器套件的残留失败

`pnpm test:browser` 的 Storybook 部分 173 passed；Playwright 部分首次 126 passed / 64 failed：60 项是截图基线差异，4 项为非截图断言。源码稳定后以单 worker 重跑这四项相关测试（包含两个主题，共 5 tests），结果 4 passed / 1 failed。恢复的测试包括 Monaco、记忆源码和窄列表；唯一持续的非截图失败是模型触发按钮 padding：旧断言期待 9px，实际为 10px。

为区分本次变更与基线问题，从 `cb2a1ed` 用 `git archive` 提取原始 `packages/ui` 到 `/tmp/batonai-main-ui-verification`，使用同一 pinned node_modules，在 6018 独立启动 Storybook。同一 Chromium、1280×800、zh-CN、Asia/Shanghai、reducedMotion 下，对未改 carousel 做截图：实施版 6017 与原始 main 6018 的 PNG SHA256 均为：

`7dc841175aa6dafdc291fd739b575cde6c5bfbae27d4bef4a742952baa35be1b`

两张图完全一致，均不同于仓库较早的偏蓝背景 baseline。证据 `delegation-carousel-6017.png`、`delegation-carousel-6018.png` 与 `delegation-baseline-comparison.json`。同样在 390×700 的原始 main 和实施版读取模型触发按钮 CSS，两者左右 padding 都是 10px，见 `delegation-padding-comparison.json`。这直接验证了上述代表性截图和持续尺寸断言不是本次实现引入；没有逐一对照全部 60 张旧基线，因此不宣称全部截图差异已经独立复核。

未更新无关 baseline，未放宽测试断言、超时或 lint 规则。完整原始失败、单 worker 重跑及定向新增 stories 日志均保留在证据目录。后续如果维护旧基线，应作为独立视觉变更处理。

## 范围与未覆盖项

本轮 web 验证使用真实服务装配加固定 daemon data-service 夹具，覆盖状态、持久化、订阅竞态与实际 Chromium 渲染。真实 provider 的提问、授权、停止后唤醒和跨 owner 端到端行为由 daemon/集成验证记录负责；本记录不将其标记为已执行。后续追加真实渲染进程与 daemon 联调，见 [UI E2E](delegation-ui-e2e.md)；此处保留第一轮验证的覆盖边界。
