# Agent 对话

本模块管理对话元数据、标题、列表游标、提交入口、分支（Fork / Side）、上下文压缩、跨会话委派、工作区安全预览与原生历史导入。每个对话通过 `session_id` 关联 [agentrun](../../../infra/agentrun/agentrun.md) 的持久化 session。创建和删除在同一个事务内处理两边的记录。

`Submit` 在本模块完成归档、内容、附件重复、路径、引用及设置校验，再调用 `agentrun.Submit`。队列状态、调度、文件绑定和版本控制由 [agentrun](../../../infra/agentrun/agentrun.md#可选提交队列2026-11-29) 负责；本模块不保存队列状态，仅按 `queue.updated` 在同一事务投影 `queue_count` 供列表使用。

`data/runtime.Preparer` 转调业务的只读 `PrepareTurn`：读当前传入 session 和已落库对话，返回设置事件、旁支快照、引用和委派结果及启动配置。归档时 Hold，回答 detached 交互的 resume 保持原有行为。命令返回的事件和 `Observer.OnEvents` 统一经过 `ApplyEvents`，维护预览、最近发送时间、初始标题、完成位置和摘要，再提交推送。

`UpdateQueue` 保持原协议。replace/send_now 先检查归档；replace 完整校验用户输入。send_now 执行 runtime Followup 后再 GetQueue，送达失败原样返回。旁支转移先 TakeQueued、校验用户内容，再 Submit 给已创建的旁支，任一步失败整笔回滚。

启动时按 ListRecoverable 逐个 Recover，再 SettleDelegations；恢复期间叫醒使用 Deferred 提交并 HoldQueue(ErrDaemonRestarted)。队列词和错误的权威定义均在 agentrun，本契约仅作别名。

`GetConversation`、`ListTurns`、`ListEvents` 在读事务中使用 agentrun 提供的资源。`conversations` 主题推送 `conversation.summaries` 和 `conversation.deleted`，`conversation/<id>` 推送 `conversation.events`。批次过大时，客户端用最新游标补读事件。参见 [JSON 样例](../../../../../samples/agent-conversation)。

## 委派

普通对话里的 subagent 由 BatonAI 通过 `batonai_delegation` 发起。主对话每次发出都带 `Launch`：关闭 Provider 原生 subagent，提供 `mcp delegation` 子命令、四个免确认工具和委派说明。子对话和 side 对话同样关闭原生 subagent，且不提供委派工具。令牌是 `credential.Sign("delegation:" + 对话 ID)`。委派工具的请求由本模块校验令牌和规则：调用方是没有归档的主对话、有一轮正在运行。

`CreateDelegation` 在父对话的一个事务里调 `agentrun.CreateChild`（权限复制父 session），插入带 `parent_conversation_id` 的子对话行，并把任务作为子对话的第一条提交。子任务的 ID 就是子对话 ID。

父对话的 `OnEvents` 收到 `delegation` 条目的 `item.completed` 时提交唤醒消息（`kind` 为 `delegation`，带 `child_conversation_id`），原因是 `202016` 时不提交。发出唤醒消息时才读子对话第一轮的最终回答，放进只发给 provider 的 `Context`。启动阶段产生的唤醒只入队，并用 `202014` 暂停父对话的队列。

子对话不能单独删除或归档（`201016`）。删除父对话时一起删除它的子对话。设计见架构文档 9.3.27。
