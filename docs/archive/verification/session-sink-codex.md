# 真实 Codex 联调验证

2026-11-29，应用户要求使用真实 Codex 验证集成分支。代码为 `2dc1492`，daemon 构建标识为 `163ff32`（两者仅交付文档不同）。本次未修改产品代码。

## 环境与入口

- Codex CLI `0.172.0`，本机 ChatGPT 登录可用；经 daemon 的 ProviderService 探测成功。
- 使用模型列表返回的默认模型 `gpt-6.2-sol`，推理强度 low，权限 default。
- daemon/数据库/工作目录/Electron profile 均位于 `/tmp/session-codex-live-20261129/`。独立设置 `BATONAI_LAB_HOME`，未重启共享 batonlab。
- RPC 经 `bin/batonctl call`，推送经 `watch conversation/<id>`，持久化经 `db` 只读核验。没有绕过产品协议直接写库。
- 桌面端执行 `pnpm --filter @batonai/desktop build` 成功后，以 Playwright Electron 启动构建产物，连接带 `--electron-native` 的隔离实例；使用真实页面按钮和消息编辑器，未替换 data-service。

## 通过的场景

| 场景                 | 观察结果                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| 真实发送及连续排队   | 首条 attached，后两条 queued；三轮依次 completed，分别收到 FIRST/SECOND/THIRD 标记回复，队列清空      |
| 停止正在运行的轮次   | 先收到真实 provider item，再中断；轮次 interrupted，待发项保留，队列为用户暂停且 reason 为空          |
| D5 并发版本校验      | 故意使用旧 revision，返回 `202018 agent_queue_revision_mismatch`                                      |
| 修改待发项并恢复     | replace 后 resume，Codex 返回替换后的 `LIVE_CODEX_REPLACED_OK`                                        |
| 立即发送             | send_now 中断当前轮并发出选定项，返回 `LIVE_CODEX_SEND_NOW_OK`；优先项标记和队列均清空                |
| 重启恢复             | 有待发项的快照恢复后以 202014 暂停；关闭旧原生会话写入者后 resume，Codex 返回 `LIVE_CODEX_RESTART_OK` |
| 桌面端发送           | 消息编辑器输入并点击发送，页面收到真实 `LIVE_CODEX_DESKTOP_OK`                                        |
| 桌面刷新             | 重新加载窗口，真实回复与历史恢复                                                                      |
| 桌面排队、停止与恢复 | 运行中通过“排队发送”提交；点击“停止”后显示队列暂停；点击“恢复”后收到 `LIVE_CODEX_DESKTOP_QUEUE_OK`    |

最终单一实例有 11 轮：8 completed、3 次预期 interrupted，无 failed。队列 revision=31、paused=false、无等待项/优先项；只读 SQL 确认 conversation.queue_count 与 agentrun_queue.queued_count 均为 0。桌面成功轮次未捕获 pageerror 或 console error。

截图：[真实桌面回复](../ui-acceptance/session-base/real-codex-reply.png)、[桌面队列恢复](../ui-acceptance/session-base/real-codex-queue-resumed.png)。

## 测试中遇到的问题

1. 初次桌面连接到仅允许 tool origin 的实例，界面提示连接失败。检查 lab 启动参数和 gateway origin 校验后，改用已有 `--electron-native` 模式，连接恢复；未放宽产品校验。
2. 初次快照恢复时原实例仍持有相同 Codex thread，Codex 返回 `thread ... already has an active writer`，产品按 202001 记录失败。关闭旧实例后重新从原始待发快照恢复，通过真实续发和桌面测试。首次失败记录保留，不能把运行中数据库副本当成可同时写同一原生 thread 的独立会话。
3. 临时验证脚本最初误把用户主动停止当作错误暂停，期待 202021；代码及方案 §7.5 明确用户停止调用 HoldQueue(nil)，reason 应为空，已修正脚本断言。batonctl 业务错误使用非零退出和错误 JSON，旧 revision 用例也按该契约校验。
4. daemon 日志仍有 `parse malformed codex item` 警告，来自现有 Codex item 解码路径；本次未采集原始 provider 帧以确定具体 item 字段，也未修改适配器。所测文本回复与队列状态均完整，但不据此声称所有 Codex item 类型兼容或日志零警告。

## 证据与清理

本机证据根目录 `/tmp/session-codex-live-20261129/`：

- `three-completed.json`、`interrupted-pauses-queue.json`、`D5-stale-revision.json`、`resume-replaced-submission.json`、`send-now-interrupts-and-dispatches.json`。
- `clean-restart-recovered.json`、`clean-restart-resumed.json`、`final-conversation.json`、`final-db-queue.json`。
- `watch.jsonl`、`all-events.json`、`electron-final.log`、`electron-queue.log`、`electron-resume.log`、`final-warnings.jsonl`。
- 各实例的 `run/evidence/calls.jsonl` 保存请求、返回和 trace_id；`cleanup.json` 保存退出状态。原始实例资料和 endpoint 凭证不提交仓库。

4 个测试实例均执行 `down --keep`，exit_code=0，所有测试 Electron 窗口已关闭。未修改主仓库或用户生产数据库。

范围限于真实 Codex 普通会话主链路和本次队列下沉。真实 Codex 下的附件、授权问答、任务执行、旁支与委派未在本轮重复验证；此前 scripted 和单元测试结果仍见[daemon 清单](session-sink-daemon.md)。既有 axe/visual 失败仍按[集成记录](session-sink-integration.md)保留，本轮不宣称完整浏览器套件全绿。
