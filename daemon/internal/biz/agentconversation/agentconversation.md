# Agent 对话

本模块管理对话元数据、标题、列表游标、提交队列和推送。每个对话通过 `session_id` 关联 [agentrun](../../platform/agentrun/agentrun.md) 的持久化 session。创建和删除在同一个事务内处理两边的记录。

`Submit` 受理提交。队列可发送时，本模块调用 `agentrun.Send` 创建轮次和用户消息，再把提交关联到该消息。提交后先推送，再执行 `Followup`。本模块通过 `Observer.OnEvents` 在 session 写入的事务内更新摘要，成功结束轮次时尝试续发队列，失败或中断时暂停非空队列。

启动时，每个对话用一个事务完成 session 恢复和队列暂停。结束运行中的轮次或暂停非空队列时推进一次列表游标并推送一条摘要。只清除空闲对话的运行句柄时保留列表游标。

`GetConversation`、`ListTurns`、`ListEvents` 在读事务中使用 agentrun 提供的资源。`conversations` 主题推送 `conversation.summaries` 和 `conversation.deleted`，`conversation/<id>` 推送 `conversation.events`。批次过大时，客户端用最新游标补读事件。参见 [JSON 样例](../../../../samples/agent-conversation)。
