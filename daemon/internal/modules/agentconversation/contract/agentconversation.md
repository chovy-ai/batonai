# Agent 对话

本模块管理对话元数据、标题、列表游标、提交队列、分支（Fork / Side）、上下文压缩、跨会话委派、工作区安全预览与原生历史导入。每个对话通过 `session_id` 关联 [agentrun](../../../infra/agentrun/agentrun.md) 的持久化 session。创建和删除在同一个事务内处理两边的记录。

`Submit` 受理提交。队列可发送时，本模块调用 `agentrun.Send` 创建轮次和用户消息，再把提交关联到该消息。提交后先推送，再执行 `Followup`。本模块通过 `Observer.OnEvents` 在 session 写入的事务内更新摘要，成功结束轮次时尝试续发队列，失败或中断时暂停非空队列。

`UpdateQueue` 的 `replace` 动作接收 `submission_id`、调用方观察到的 `revision` 和 `item`（与 `Submit` 相同的用户输入 JSON）。它在同一个对话写事务中校验版本、验证并保留附件、替换仍处于 `queued` 状态的内容，保留节点 ID、创建时间、原始提交回执和队列位置。成功时依次发出 `submission.updated`、`queue.updated`，队列版本加一，不启动回合。

`replace` 拒绝过期版本、正在优先交接的队列、已归档对话、已经出队的节点及系统 `delegation` 唤醒节点；使用现有的队列版本、交接、归档、未排队和输入无效错误。存储失败回滚整次修改。编辑期间服务端仍可正常推进队列，因此调用方遇到冲突必须保留编辑内容，不能自动重新提交为新节点。

启动时，每个对话用一个事务完成 session 恢复和队列暂停。结束运行中的轮次或暂停非空队列时推进一次列表游标并推送一条摘要。只清除空闲对话的运行句柄时保留列表游标。

`GetConversation`、`ListTurns`、`ListEvents` 在读事务中使用 agentrun 提供的资源。`conversations` 主题推送 `conversation.summaries` 和 `conversation.deleted`，`conversation/<id>` 推送 `conversation.events`。批次过大时，客户端用最新游标补读事件。参见 [JSON 样例](../../../../../samples/agent-conversation)。

## 委派

普通对话里的 subagent 由 BatonAI 通过 `batonai_delegation` 发起。主对话每次发出都带 `Launch`：关闭 Provider 原生 subagent，提供 `mcp delegation` 子命令、四个免确认工具和委派说明。子对话和 side 对话同样关闭原生 subagent，且不提供委派工具。令牌是 `credential.Sign("delegation:" + 对话 ID)`。委派工具的请求由本模块校验令牌和规则：调用方是没有归档的主对话、有一轮正在运行。

`CreateDelegation` 在父对话的一个事务里调 `agentrun.CreateChild`（权限复制父 session），插入带 `parent_conversation_id` 的子对话行，并把任务作为子对话的第一条提交。子任务的 ID 就是子对话 ID。

父对话的 `OnEvents` 收到 `delegation` 条目的 `item.completed` 时提交唤醒消息（`kind` 为 `delegation`，带 `child_conversation_id`），原因是 `202016` 时不提交。发出唤醒消息时才读子对话第一轮的最终回答，放进只发给 provider 的 `Context`。启动阶段产生的唤醒只入队，并用 `202014` 暂停父对话的队列。

子对话不能单独删除或归档（`201016`）。删除父对话时一起删除它的子对话。设计见架构文档 9.3.27。
