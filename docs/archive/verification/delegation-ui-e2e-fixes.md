# Delegation UI E2E 修复

2026-11-30。此记录补充 [web 实施验证](delegation-web.md)，针对真实 renderer → HTTP/WebSocket relay → scripted daemon 联调发现的审批不可见问题。代理仅提供宿主目录选择、endpoint 与传输转发，未 mock 业务数据。

## 现象与证据

智能体聊天已显示用户消息和运行状态，但没有待确认审批，浏览器 `window.e2eErrors=[]`。

`.tools/verification/delegation/ui-parent-snapshot.json` 中 GetSession 响应为 `code=0`，agent ID 为 `01a22840-895a-70c7-86ac-61dd0fa79eea`，session ID 为 `01a22841-a2c4-72bb-b680-782bf25ad694`，与浏览器所开聊天一致。返回 `pending_interactions=1`、`last_seq=7`，既有 `interaction.requested` 事件，也有 turns[].interactions 中的完整 pending approval。该交互 `detached=false`、`item_id` 为空，未发出任何 tool item。

请求实现也已核对：agent session source 的 load 直接调用 `data.getSnapshot(agentId, id, limit, signal)`；data-service 使用同一次 `GetSession({agentId, agentSessionId, turnLimit})` 获取快照。现有 data-service 测试验证了这三个参数与单次请求。没有发现错 ID、请求失败或快照漏交互。

## 首个缺口与修复

数据流为：GetSession / session push → session-base reducer → interactions 与 pendingApprovalIds → 公共输入区审批视图。

reducer 已正确保存 approval。timeline 只为 question 和 detached approval 插入 interaction row；这是既有展示约定，正常审批原来由普通会话的 `ConversationDock` 单独呈现。新智能体聊天与子任务页面采用 SessionTranscript + SessionComposer 后，没有接入普通会话私有的审批 dock。因此首个缺口在公共视图装配，不是事件反序列化、状态 reducer 或后端执行。

修复将该段展示提取为 session-base 内部的 `SessionPendingApprovals`，由公共 `SessionComposer` 展示，普通 `ConversationDock` 删除重复段。它读取 pendingApprovalIds 并排除 detached 项，不要求存在 tool item；继续复用已有 SessionInteraction 的一次授权、对话授权、拒绝、错误与重试行为。readOnly 时不挂载审批操作区，归档聊天不会出现可点击审批入口。

该公共入口同时覆盖普通聊天、智能体聊天和 DelegationTaskView。未改 RPC、事件协议、data-service、Go、timeline 语义、UI baseline 或 lint 规则。

## 行为验证

| 检查                                                                                             | 结果                                                                                                                 |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @batonai/session-base test`                                                       | 37 tests 通过；新增 agent-session 与 delegation 两种 key 的无 tool 快照审批、回答失败保留、重试及 resolved push 清理 |
| `pnpm --filter @batonai/feature-agent-conversation test`                                         | 48 tests 通过，普通会话功能回归                                                                                      |
| `pnpm --filter @batonai/feature-agent typecheck`                                                 | 通过，含新场景夹具                                                                                                   |
| `pnpm --filter @batonai/session-base typecheck`                                                  | 通过                                                                                                                 |
| `pnpm --filter @batonai/ui exec playwright test browser/agent-chat-approval.test.ts --workers=1` | 3 tests 通过                                                                                                         |
| 变更文件 scoped Biome check                                                                      | 通过                                                                                                                 |

新增 browser 回归使用实际 AgentChatPage 和完整服务装配，夹具仅替换 data-service：快照只有 approval、没有工具项；亮暗主题均验证卡片恰好一个、命令可见、首次 RPC 失败后审批和按钮保留、第二次回答收到 resolved push 后卡片消失。归档场景验证页面已加载且不存在审批区域或允许按钮。没有为业务组件新增组件单测。

真实子任务页面截图 `.tools/verification/delegation/ui-approval-fixed.png` 已查看：页面底部显示 Bash 审批、允许此对话、拒绝及允许一次，位于公共输入框上方。真实会话操作及完成结果由主 agent 的集成记录补充，本记录不把截图本身视为回答成功。

scripted fixture 的命令正文仅写在 request.input.command，canonical request.command 为空，故真实截图只有 Bash 标题；这是夹具输入字段选择，主 agent 已确认，不在前端猜测任意 input 结构。浏览器回归夹具填入 canonical command，覆盖实际命令正文展示。

定向日志已保存到忽略目录 `packages/ui/out/delegation-verification/delegation-e2e-fix-*.log`。本子任务未启动或操作 6207 联调浏览器，Playwright 自启的 6016 Storybook 在测试结束后已退出。完整仓库检查由主 agent 在代码冻结后统一执行。
