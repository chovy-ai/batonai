# Session base migration acceptance

2026-11-29；对应 `docs/session-sink-plan.md`、`docs/session-sink-web-design.md` 的四步、D1/D2/D6。基线为远端 main `cbbe8c0`；web 工作树继承的 daemon 准备提交 `b76f1d3` 不属于 web 交付。

## 实现与边界

| 原职责                                           | 当前归属                                            |
| ------------------------------------------------ | --------------------------------------------------- |
| ConversationManager 的记录同步、补漏、历史页     | SessionManager，通过 ISessionSource 接入            |
| Turn/Item/Message/Interaction/Pending 模型与投影 | session-base，共用原数据对象                        |
| 发送、重发、停止、回答、队列、文件预览           | SessionBaseService / SessionCommandManager          |
| 输入框、新建草稿、设置、列表、委派与工作区       | agent-conversation feature                          |
| transcript / interaction / queue 视图            | session-base/views，业务参数为 sessionKey 与位置 ID |
| 普通会话专属展示与宿主操作                       | feature 插槽与 SessionHandlers                      |
| 任务执行记录                                     | TaskSessionSource + 任务元数据与公共模型 getter     |
| 会话协议类型                                     | data-service/common/session-types.ts                |

保留领域中仍准确的 ConversationEvent、Turn、Submission、Queue 名字和原有界面文案。没有引入方案二能力、@nextop-os/ui-system 或新的基础 UI；继续使用 @batonai/ui 的组件、图标、token，应用入口仍唯一导入其 styles.css。

普通会话接口、状态、错误语义与数据服务边界保持不变。`conversation()` 仅返回 summary/settings/delegationSources；保留视图经本 feature 的 `session()` 读取公共状态，已迁出视图专用命令从 feature 契约删除。两个数据来源只绑定 ID 并转调 data-service。原 manager/command 测试按归属拆开：历史导航、脱离交互校准、失败轮次重发在公共层；涉及输入框、设置、草稿和保留策略的组装用例在 feature，原断言场景保留。

D1 是独立提交：issue.proto 的 `has_older_turns`、快照 `last_seq`、push `from_seq/to_seq`，生成代码与 data-service 同步更新。RPC 路径、事件类型、事件序号语义、任务起始范围及错误号未改变。快照 turns 与 lastSeq 在同一个读事务；ListTaskTurns 保留整个 session 可见范围，ListTaskEvents 保留 StartSeq-1 下界，不擅自增加任务结束上界。

## §11 逐项核对

| 项             | 结论与证据                                                                                                                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 命名         | 使用方案定义的 ISessionBaseService/ISessionSource/SessionHandlers 等；未新增协议状态词。                                                                                                                                                                                                      |
| 2 原子草稿     | readOutbox/writeOutbox 使用原草稿数据服务；consumeEditor=true 一次记录替换完成移动。stage 只有公共 send 接受后才清编辑器；保存失败保留文本/引用，新增测试覆盖。                                                                                                                               |
| 3 图片附件     | 两个文件 manager 下沉，输入框/侧栏保留本服务转调；文件 ID 本身全局唯一，继续按 fileId 去重，无需会话 key。openAttachment 经宿主 handler，URL 释放由原 hold 生命周期控制。                                                                                                                     |
| 4 context      | 公共视图无 React context；队列用 handler/插槽。feature 的既有 skills/editor/旁支开关 context 留下：其来源是应用注入，方案一不扩展应用业务服务。                                                                                                                                               |
| 5 task 依赖    | task-board 已移除 feature-agent-conversation 包依赖；五个重复文件删除，三个 reducer 用例移到公共层，服务接口与视图不变。                                                                                                                                                                      |
| 6 event 名     | 保留 ConversationEvent，避免无需求的公共类型重命名；两个来源共用它。                                                                                                                                                                                                                          |
| 7 D5           | 独立 web 分支沿用 queueFull/queueRevisionMismatch/submissionNotQueued/queueTransition/queuePaused。父代理合并 daemon 后负责改为 agentQueueFull(202017)、agentQueueRevisionMismatch(202018)、agentSubmissionNotQueued(202019)、agentQueueTransition(202020)、agentQueuePaused(202021) 并验证。 |
| 8 脚手架       | 第一步先扩展 new-service session-base 范围，再用脚手架生成；包入口/DI/模型/视图/Biome/Tailwind/边界检查覆盖公共层。                                                                                                                                                                           |
| 9 复用 session | Go 测试覆盖同一读事务和旧/新 task 不同 StartSeq 下界；TS 回归覆盖先打开无 session 的 queued task、push31先到、task.updated绑定后整份刷新、两个任务继续收到32完成事件。补漏失败也不丢弃已排队的整份刷新。                                                                                      |
| 10 停止        | 任务执行记录没有停止单轮入口；取消任务仍走原 issue 命令。TaskSessionSource 不提供 send/steer/interrupt/queue/navigation。                                                                                                                                                                     |

新增公共测试还覆盖两个实例事件和命令隔离、重复 hold、释放后保留与重新追平、destroy、缺失能力、push 补漏、slot 多挂载释放、outbox 保存失败与读取失败时拒绝覆盖。新增 feature 测试覆盖消息回执先到/RPC失败后的 outbox 清理，以及发送中的实例超过保留上限仍保持到完成。应用无界面组装测试通过，构造函数不发起 IO。

## 截图与真实交互

使用 verify-ui 技能与现有夹具。普通会话 URL：`/docs/ui-acceptance/conversation-stream-v5/preview.html?application`；任务详情 URL：`/docs/ui-acceptance/task-v3/preview.html?scene=detail`。迁移前后都是 CSS 1440×900、DPR 2、顶部位置，主题以 documentElement data-theme/class 设置。

| 页面/主题      | 前                                      | 后                                    | 每像素最大通道差 >20 的比例 |
| -------------- | --------------------------------------- | ------------------------------------- | --------------------------- |
| 普通会话 light | [before](conversation-before-light.png) | [after](conversation-after-light.png) | 0.03005%                    |
| 普通会话 dark  | [before](conversation-before-dark.png)  | [after](conversation-after-dark.png)  | 0.00363%                    |
| 任务详情 light | [before](task-before-light.png)         | [after](task-after-light.png)         | 0.00548%                    |
| 任务详情 dark  | [before](task-before-dark.png)          | [after](task-after-dark.png)          | 0%                          |

逐图检查：标题、消息/任务内容、输入框、执行记录、侧栏与工具按钮的位置一致。残差位于滚动标记、活动指示和抗锯齿边缘；这些数字仅用于描述差异，没有改变测试容差或截图基线。

Storybook 的 /index.json 已核对实际 ID：

- browser-layout--detail：light/dark，390×640；[light](story-detail-light-390.png)、[dark](story-detail-dark-390.png)。窄屏显示详情和返回入口，内容未横向溢出。
- conversation-queued-message--editing：light 960×640、dark 390×640；[light](story-queue-light-960.png)、[dark](story-queue-dark-390.png)。编辑节点保持强调色虚线，窄屏换行，取消入口可见。
- 真实 feature + 公共 queue + ComposerService 夹具：`conversation-v26/preview.html?frame=assembly-queue-inspector`，1440×900。[编辑 light](queue-edit-light.png)、[保存后再次编辑 dark](queue-edit-dark.png)。Playwright 验证 Edit 将原内容写回编辑器，Escape 恢复原草稿并保留队列，Save 原地替换记录，再次编辑读取保存内容；浏览器无 error。日志 `/tmp/session-queue-final.log`。夹具适配器 capabilities 只初始化一次，避免读取 observable 时反复写入引发渲染循环。

## 验证结果与未覆盖项

必须检查：pnpm format、pnpm lint、pnpm typecheck、pnpm test、pnpm test:boundaries；D1 的 pnpm gen:proto、pnpm breaking:proto、make check 均通过。D1 最终日志 `/tmp/session-d1-check-clean.log`，proto 日志 `/tmp/session-proto.log`。最终 TS 检查日志为 `/tmp/session-delivery-{format,lint,types,tests,boundaries}2.log`，公共层 31 个测试、任务面板 25 个测试通过；提交保留 lefthook；没有推送或创建 PR。

浏览器套件没有全绿，原始失败与对照均保留在 [browser-failures.txt](browser-failures.txt)：

- `pnpm test:browser` 在 axe 阶段：135 passed / 25 failed，3 failed / 42 passed / 1 skipped files。失败全是 color-contrast：agent-config.stories.tsx 15 项、settings.stories.tsx 8 项、config-controls.stories.tsx 2 项。父分支 d4476d1（普通会话迁移前）同样 135/25，日志 `/tmp/session-sink-browser-before.log`；本分支 `/tmp/session-browser-tests.log`。不是仅凭文件未改推断既有失败。
- 因上述命令未进入 visual，另跑 `pnpm --filter @batonai/ui test:visual`：130 passed / 60 failed，日志 `/tmp/session-visual-tests.log`。父分支4beae9a对照同为130/60，`/tmp/session-sink-visual-before.log`。其中57个零容差截图失败、Monaco语法检查、reasoning字体9px期待/实10px完全相同；未更新基线。
- 剩余差异为全量运行的偶发交互超时：本分支 agent-config-recovery dark，父分支 narrow primary-columns。当前分支定向重跑 recovery light/dark 2项全过（`/tmp/session-visual-recovery.log`）；父分支上述两组 repeat2 共6项全过（`/tmp/session-sink-visual-targeted-before.log`）。保留首次失败事实，不能据此宣称完整套件通过。比较清单 [visual-comparison.json](visual-comparison.json)。

真实页面截图依赖固定 data-service 夹具；不替代外部 Provider 完整端到端执行。最终 D5 新错误名和 daemon 排队实现的联合验证由父代理合并后完成。本分支未修改 agentrun/agentconversation Go 业务模块，未引入方案二。
