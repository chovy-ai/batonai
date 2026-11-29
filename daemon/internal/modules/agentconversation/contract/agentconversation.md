# Agent 对话

本模块管理对话元数据、标题、列表游标、提交入口、分支（Fork / Side）、上下文压缩、工作区安全预览与原生历史导入。每个对话通过 `session_id` 关联 [agentrun](../../../infra/agentrun/agentrun.md) 的持久化 session。创建和删除在同一个事务内处理两边的记录。

`Submit` 在本模块完成归档、内容、附件重复、路径、引用及设置校验，再调用 `agentrun.Submit`。队列状态、调度、文件绑定和版本控制由 [agentrun](../../../infra/agentrun/agentrun.md#可选提交队列2026-11-29) 负责；本模块不保存队列状态，仅按 `queue.updated` 在同一事务投影 `queue_count` 供列表使用。

`data/runtime.Preparer` 转调业务的只读 `PrepareTurn`：读当前传入 session 和已落库对话，返回设置事件、旁支快照、引用及启动配置；委派 mentions 通过注入函数附加到 provider-only Context。归档时 Hold，回答 detached 交互的 resume 保持原有行为。命令返回的事件和 `Observer.OnEvents` 统一经过 `ApplyEvents`，维护预览、最近发送时间、初始标题、完成位置和摘要，再提交推送。

`UpdateQueue` 保持原协议。replace/send_now 先检查归档；replace 完整校验用户输入。send_now 执行 runtime Followup 后再 GetQueue，送达失败原样返回。旁支转移先 TakeQueued、校验用户内容，再 Submit 给已创建的旁支，任一步失败整笔回滚。

启动时按 ListRecoverable 逐个 Recover；任务恢复和唤醒归 delegation 模块，普通会话只提供提交、事件和删除 hook。队列词和错误的权威定义均在 agentrun，本契约仅作别名。

`GetConversation`、`ListTurns`、`ListEvents` 在读事务中使用 agentrun 提供的资源。`conversations` 主题推送 `conversation.summaries` 和 `conversation.deleted`，`conversation/<id>` 推送 `conversation.events`。批次过大时，客户端用最新游标补读事件。参见 [JSON 样例](../../../../../samples/agent-conversation)。

## 委派子会话边界

任务协调由 [delegation](../../delegation/contract/delegation.md) 管理。当前模块仅提供 CreateChild、CancelChild、DeleteChild、ObserveEvents 和 BeforeDelete，child 的公开 task_id 是 runtime session ID；导航仍使用 owner 中的对话 ID。子会话父级取 runtime.parent_session_id，不再保存独立的 parent_conversation_id。

组合根注入六个模型工具、签名 runtime session 身份和固定协作说明。只有没有父级的 main 普通对话得到工具；side 和 child 不提供委派工具。消息里的结构化 mentions 在 dispatch 时转成仅供 provider 的上下文。

子对话不能直接归档或删除（201016）。父级删除在同一事务先调用 BeforeDelete，由 delegation 按 owner 清理子会话。父级 Interrupt 仅停止当前轮并暂停自己的队列，不停止子任务。provider followup、事件观察和推送都在最外层提交后运行。历史里的 delegation 条目保持不可变，后续分派添加新条目。
