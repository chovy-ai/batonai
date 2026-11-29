# Session queue sink daemon verification

验证日期：2026-11-29。基线：`b76f1d3`；原子切换提交：`9fbd35b58639d720379b1e8ee88f849851216e6d`。方案：[daemon 方案](../session-sink-daemon-design.md) §16、总方案 D3/D4/D5/D7。

## 实现边界

- `infra/agentrun` 集中可选队列契约、Prepare/Submit/UpdateQueue/TakeQueued/HoldQueue/读取、自动调度、send_now 两事务确认及恢复。
- 0029 迁移创建 `agentrun_queue` / `agentrun_submission`，保留旧 revision，丢弃旧队列/回执，删除旧表与八列；conversation 只留 queue_count 投影。已发送消息/事件和 session 文件引用保留。
- 普通会话保留完整用户输入校验、只读准备、事件投影、旁支与委派业务。配置回调使用传入的当前 session，业务行入库后才 Submit。Observer 内嵌套 Submit 不覆盖外层提交。
- 排队附件归 session；普通会话删除不再调用旧文件引用适配器。agent 只消费 ResumeText，issue/IM 排队不变。
- 五个队列错误重新登记为 202017–202021，旧码停用。D5 三处前端引用、样例和生成代码同步。
- 普通会话 RPC/proto、ID、事件字段和顺序保留。`conversation_*_test.go` 的断言未改；唯一装配修改是移除两处已无用途的 Deps.Files。

## 自动检查

| 命令                                                                                                 | 结果                                                                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `make sqlc`、`make wire`、`go generate ./daemon/internal/infra/agentrun`、`make gen-index gen-codes` | 已生成；生成内容一致性由 make check 校验                                                   |
| `make fmt`                                                                                           | 通过；未新增规则豁免、未调整阈值                                                           |
| `GOMAXPROCS=4 make check`                                                                            | 通过；含普通/dev lint、架构/索引/状态码/生成检查、全仓 race 和完整 dev 基准、deadcode 报告 |
| `pnpm format` → `pnpm lint`                                                                          | 通过                                                                                       |
| `pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`                                                | 全部通过                                                                                   |
| `make build-daemon build-devtools`                                                                   | 通过，dev scripted provider                                                                |

最初默认并发的一轮 dev 测试在多个 fixture 的 8 秒初始化预算内执行迁移 0029 超时。限制本机 Go 并行为 4 后完整检查通过；没有修改 fixture 超时、断言、检查规则或 suppression。首次完整检查还发现 GetQueue 成功路径包装 nil 的错误，已修复并新增成功/失败读取回归。最终代码对比补回直接 Send 的 tx.capture：手动时钟测试先复现返回 UpdatedAt 落后于已保存值，再验证修复后返回快照和持久化一致。

agentrun 新增真实 SQLite 测试覆盖：迁移/历史/revision/文件引用、未注册 owner 读写/事件、受理指纹、容量、排序和替换、暂停/移除、回调正常/Hold/错误矩阵、优先级两事务确认三分支、请求取消后的确认、provider 交付失败、Observer 推送顺序、Observer 嵌套 Submit 当前状态、session 删除级联。业务测试覆盖输入拒绝先于 runtime 写入、归档入口、只读准备、完成和初始标题/摘要投影。

## 隔离实例验证

通过 `bin/batonctl up --id sink-… --home /tmp/baton-session-sink-validation/… --lease 1800s` 创建 dev 实例；所有实例均使用 scripted provider。通过 `call`/`watch`、`logs --trace`、`db`、`evidence ls` 采证，并以 `down --keep` 结束。重启验证使用 `snapshot` → 新隔离 home `up --from`，避免修改运行中数据库。

| §16 场景                     | 结果与可核对事实                                                                                            | 证据                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 忙时提交，上一轮完成自动发出 | queued → attached；事件顺序 completed → message.created → turn.started → submission.updated → queue.updated | results.jsonl；auto-v2/run/evidence/calls.jsonl |
| 失败暂停，恢复继续           | 等待项保留且 paused；resume 后队列清空并开下一轮                                                            | sink-failure-db.json；failure/run/evidence      |
| 立即发送                     | 被观察轮 interrupted，指定项发出；错误交付的分支由假 provider 单测覆盖                                      | auto-v2/run/evidence；queue-priority_test.go    |
| 重启后暂停                   | revision=4、paused=1、queued_count=1、error_code=202014，无续发                                             | sink-restart-after-db.json                      |
| 旁支接手                     | 源记录移出，旁支首条用户消息为 transfer                                                                     | results.jsonl；auto-v2/run/evidence             |
| 子任务结束叫醒主会话         | 子任务完成先排入 wake；父轮完成后发出 kind=delegation 的消息                                                | delegation/run/evidence                         |
| 启动恢复期间叫醒             | wake Deferred 受理后暂停，父会话没有新增 turn.started                                                       | sink-delegation-after-db.json；results.jsonl    |
| 归档后 Hold，取消归档恢复    | 已完成轮不发队首；取消归档 + resume 后发出                                                                  | auto-v2/run/evidence                            |
| 回答断开的提问               | 快照重启后 answered，新一轮建立并链接已回答交互                                                             | question-after/run/evidence                     |
| 消息修改模型                 | conversation.updated(settings) 为 seq=3，先于 message.created                                               | results.jsonl；auto-v2/run/evidence             |
| 实际 WebSocket 推送          | conversation/<id> 收到订阅确认及多批事件                                                                    | watch-live.jsonl                                |

以上相对证据路径均位于 `/tmp/baton-session-sink-validation/`。结果索引：[results.jsonl](/tmp/baton-session-sink-validation/results.jsonl)。实时推送：[watch-live.jsonl](/tmp/baton-session-sink-validation/watch-live.jsonl)。数据库索引：[auto-db.json](/tmp/baton-session-sink-validation/auto-db.json)。清理结果见 [cleanup.json](/tmp/baton-session-sink-validation/cleanup.json)。另已用提交 9fbd35b 的二进制做排队启动烟测；11 个隔离实例全部正常退出。新旧 batonctl/batonlab 版本不同时使用与已运行 lab 版本一致的临时 CLI 验证，没有重启共享管理进程。本地证据目录包含隔离实例运行资料，不将凭证或原始调用记录提交进仓库。

## 验证限制

- provider 运行链路使用 scripted adapter，没有调用真实 Claude/Codex/Antigravity CLI。
- 交付失败和取消时的 send_now 确认由假 runtime 测试验证；脚本化 provider 不能制造该传输失败。
- 迁移使用构造的旧库进行验证；未对用户生产库做数据迁移。丢弃旧等待项/旧请求回执是已确认方案，历史消息不受影响。
- deadcode 为 266 项，维持基线数量；仍是仓库既有报告模式，不改变其策略。
