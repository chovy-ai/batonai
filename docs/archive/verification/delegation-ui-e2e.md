# 渲染进程与 daemon 端到端验证

2026-11-30，`codex/delegation-implementation`。使用当前 checkout 构建的 desktop renderer 和 daemon，通过 T3 Chromium 执行实际页面操作。此记录与 [真实 provider 验证](delegation-provider-e2e.md) 分开：本场景 provider 为 scripted，业务 RPC、WebSocket、数据库和 MCP 进程均为真实实现。

## 环境

独立 `BATONAI_LAB_HOME=/tmp/baton-delegation-ui-lab`，实例 `ui-e2e`，home `/tmp/baton-delegation-ui-e2e`。渲染产物由 6207 端口的本地验证服务提供；只替换 Electron 目录选择和 endpoint bridge，HTTP/WS 原样转发到隔离 daemon，TLS 信任限定在该实例证书。没有替换 data-service、业务服务或推送。未验证 Electron 原生窗口、系统目录弹窗和打包安装流程。

## 实际操作与结果

| 场景                                               | 结果                                                                                                                                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 智能体详情 → 新对话 → 选择临时目录 → 输入并发送    | 创建 source=chat 的真实会话，用户消息、运行状态和审批均来自 daemon                                                                                                                    |
| 主会话运行时，通过真实 stdio MCP 创建 Agent 子任务 | WebSocket 推送卡片和 waiting_approval 状态；卡片可打开独立子任务页并返回主会话                                                                                                        |
| 停止主会话，然后在子任务卡片选择本会话同类授权     | 主轮 interrupted，子任务继续等待审批；批准后 child completed，卡片显示 `UI_E2E_CHILD_RESULT`；主队列 paused=true、hidden_count=1，没有提前唤醒                                        |
| 点击恢复                                           | 隐藏结果消息开启主会话下一轮，页面显示 `UI_E2E_WAKE_REVIEWED`，不显示隐藏消息气泡                                                                                                     |
| 子任务详情发送后续用户输入                         | 同一子会话产生第二轮、消息和结果实时显示                                                                                                                                              |
| 新会话及子任务详情的独立审批                       | E2E 发现审批展示遗漏，修复公共审批区后重新构建并回归：两处均显示 Bash 请求；各自点击允许一次成功，原审批移除，子任务完成后主会话自动唤醒。详见 [修复记录](delegation-ui-e2e-fixes.md) |
| 重命名、归档、恢复                                 | 列表与已打开标签同步更新；归档对话不能发送，取消归档后返回当前列表                                                                                                                    |
| @ 选择 Codex、输入草稿、刷新、重新选择目录并发送   | 草稿文字恢复；只读 DB 核对 submission.item.mentions 保留 `{kind:provider,id:codex,name:codex}`，不只保存显示文字                                                                      |
| 删除有子任务的主会话                               | UI 二次确认后主聊天从列表移除；只读 DB 确认 parent、child、delegation_task 记录均为零                                                                                                 |

修复后的浏览器 `window.e2eErrors` 为空，页面无横向溢出。查看了实际子任务审批截图，按钮可见并位于输入框上方。隔离实例完成 evidence 导出后正常退出；测试浏览器及本地验证服务关闭。

## 证据

忽略目录 `.tools/verification/delegation/` 保留验证 harness、MCP 返回、RPC 快照、暂停唤醒状态、级联删除断言、退出状态和 `ui-approval-fixed.png`。代表性 Agent ID：`01a22840-895a-70c7-86ac-61dd0fa79eea`；初始主聊天 ID：`01a22841-a2c4-72bb-b680-782bf25ad694`；初始子任务 ID：`01a22842-8ca4-7d17-8e75-72e296ca0740`。凭证未纳入仓库。

本轮没有执行真实 provider 崩溃恢复、Antigravity 或 ExitPlanMode。旧全量视觉基线差异仍按 [web 验证](delegation-web.md) 记录，没有通过改基线掩盖失败。新增审批浏览器用例三项通过，覆盖亮/暗主题、回答失败重试及归档只读。
