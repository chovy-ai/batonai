# 主会话与子任务实施验证

验证日期：2026-11-30。工作分支：`codex/delegation-implementation`，从明确的远端引用 `refs/remotes/origin/main`（`cb2a1ed7f6685c44d42f251643886947a8b5ea5a`，PR #96）创建独立 worktree。原工作目录没有切分支。

依据：`docs/delegation-plan.md`、`docs/delegation-daemon-design.md`、`docs/delegation-web-design.md`。web 和 daemon 分别由不同 subagent 实施；数据服务单独实现并审计；主代理完成公共运行基础设施、组合根、跨模块集成与最终验证。

## 实现范围

- `infra/agentrun`：默认全局并发上限 100；容量不足时接受排队；隐藏系统消息独立计数、不占用户排队额度；私有 context 不进入事件或队列返回；非归属方操作通知 owner；只取消指定子任务轮次；停止主会话不停止子任务。
- `infra/sessioncontext`：按会话/轮次读取结论、步骤与详情；UTF-8 安全截断；包括运行中命令的 output delta；事务提交后发送、替换或撤回系统消息。
- `modules/delegation`：provider / agent 子任务、六个 MCP 工具、多轮发送、结果唤醒合并、提问转交、同类授权与使用记录、重启接续、跨模块删除。卡片条目只保留定位信息，状态由任务推送更新。
- agent 会话接入统一队列与原子快照，新增 source 分类；普通会话删除旧委派职责；IM 按方案暂时禁用，RPC 返回 213011。
- web：公共 composer、delegation-base、智能体聊天、子任务路由、卡片回答和授权、列表提示、@ 目标及草稿恢复。详见 [web 验证](delegation-web.md)。
- 迁移 0030–0033：隐藏队列字段、source、委派数据回填以及移除旧 conversation 父字段；真实版本 29 数据库升级回归覆盖已报告/待报告/取消/未启动任务、唤醒去重、队列计数和 lineage。

## 集成中发现并修复的问题

- 延迟取消可能误停下一用户轮：子任务取消与 provider 发送使用同一个 session job key，执行前再次核对 turn ID。
- 直接发送可能抢占排队任务已经预留的全局容量：直接发送也在同一写事务核对运行槽位，保持其原有超限错误行为。
- 嵌套事务投递改造丢失顶层 RPC 的 provider 错误：保留提交后副作用，同时将顶层同步投递失败返回调用方；嵌套调用在外层提交后记录失败。
- 同批主会话消息与完成事件需要共享更新后的 question 记录，才能正确转入 `no_answer`。
- 已进入 continuation 队列的恢复任务只查新的 `continue_submission_id`，防止再次绑定旧中断轮。
- 归档目标的存量子任务仍允许取消及交互处理；禁止继续派发新任务。
- 前端补齐订阅 ready 门槛、重连删除、旧请求覆盖、队列编辑和草稿迁移的 mentions 保留。

## 协议与实现说明

既定 RPC 方法名、owner、task/status、错误码、事件名及 JSON 字段保持方案语义。智能体 `GetSession` 补齐同一读事务中的 turns、queue、submissions 与 lastSeq，避免分次读取丢事件。同 package 方法重名时，新增 Response/Data 消息使用 service 前缀；JSON 结构不变，描述符检查仍要求四字段和本方法独立 Data。

公共 UI 使用本项目既有 `@batonai/ui`，没有引入其他 UI 库。模块边界、词汇表、组合根和生成索引已同步。未添加 lint 抑制或修改阈值。

## 验证

| 命令/方式                                                             | 结果                                                                                                                                                |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOMAXPROCS=4 GOFLAGS=-p=2 make check`                                | 通过：Wire、sqlc、Go/TS 架构、索引、状态码、普通/dev lint、全包 race 测试和 dev 集成测试。限制并行度避免本机多任务争用导致既有短超时 fixture 超时。 |
| `make build-daemon build-devtools`                                    | 通过。                                                                                                                                              |
| `pnpm gen:proto` / `pnpm breaking:proto`                              | 通过；仓库 breaking 脚本只检查 server 协议，daemon 的替换按本次方案实施，不能据此声称旧 daemon API 二进制兼容。                                     |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm test:boundaries` | 通过，E2E 审批修复后前端 877 项测试；最终 lint/typecheck/boundaries 全通过，177 项 Storybook Chromium 交互与 a11y 测试通过。                        |
| 实际旧库迁移                                                          | 版本 29→33 回归、storeimpl 包测试及 lint 通过。                                                                                                     |
| `git diff --check`                                                    | 通过。                                                                                                                                              |

`deadcode` 按仓库现有 report 模式通过，输出 311 项报告，并不代表仓库没有未使用代码。

### 隔离实例

使用当前 worktree 构建的 daemon/devtools，另设 `BATONAI_LAB_HOME=/tmp/baton-delegation-lab`，避免重启用户已有 batonlab。实例 `delegation-smoke` 的 home 是 `/tmp/baton-delegation-smoke`，仅使用 scripted provider。

通过 `batonctl up → methods/call/watch → db/logs → evidence → down --keep` 验证：

- 新建智能体、新建聊天、Submit、原子 GetSession 全部成功；source 为 `chat`。
- `agent-session:<id>` 订阅收到完成事件；原子快照轮次为 completed，hidden_count 为 0。
- 只读数据库确认 active_turn_id 为 null、轮次 completed；按 trace 查到成功 RPC 日志。
- 证据包含 manifest、calls、watch 和 daemon 日志；实例正常退出，exit_code=0。最终源码重新构建后另以 `delegation-final`（`/tmp/baton-delegation-final`）重复 RPC、stream、db、logs、evidence 验证，同样成功并正常退出。

快照与命令日志复制到忽略目录 `.tools/verification/delegation/`。代表性 GetSession trace：`f324185af9723531ed62a7e82abca0c1`；最终构建 trace：`8bb4145c38d792989e7b513f3a34b924`。工具凭证没有写进本报告。

## 未覆盖与限制

- 追加真实 Codex/Claude 委派、问答与审批验证已通过，见 [真实 provider E2E](delegation-provider-e2e.md)。渲染进程连接真实 daemon 的流程见 [UI E2E](delegation-ui-e2e.md)，发现并修复公共审批区遗漏。未执行 Antigravity 实际运行。
- 方案已列为待确认的 `ExitPlanMode` 实际 provider 映射仍未验证。它不会匹配自动授权，也不会允许主模型把 approval 当作普通问题批准；没有猜测转换为 question。
- 浏览器全量验收没有全部转绿：存在旧截图/尺寸基线差异。原始 main 与实施版的代表性 carousel 截图逐像素一致、模型按钮 padding 同为 10px；未逐一证明全部旧截图差异无关。新增页面截图、stories、运行错误检查及定向交互结果见 web 验证。
- 验证完成后按用户授权提交 PR；没有部署或修改用户既有 daemon 数据。
