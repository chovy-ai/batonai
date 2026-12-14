# 真实 provider 委派端到端验证

验证日期：2026-11-30（Asia/Singapore）。使用 `codex/delegation-implementation` worktree 当前构建的 `bin/daemon` 与 `bin/batonctl`，未修改实现代码。

## 环境与隔离

- 独立 `BATONAI_LAB_HOME=/tmp/baton-delegation-provider-lab`，实例 `provider-e2e`，daemon home `/tmp/baton-delegation-provider-home`。没有重启或改动用户现有 lab，也没有操作并行的 UI E2E 实例。
- 执行目录 `/tmp/baton-delegation-provider-work` 为新建空目录。任务只做文本计算、提问和向 stdout 打印，没有项目文件读写或外部写入。结束前检查目录仍无文件。
- 使用本机既有账号：Codex CLI `0.172.0`、Claude Code `2.1.332`。主模型和 Codex 子任务采用 provider 默认模型（目录返回 `gpt-6.2-sol`）；Claude 子任务采用 Claude provider 默认模型。未安装依赖或改动登录配置。
- 通过正常公开 Connect RPC 创建会话和 Agent；主模型自己实际调用新 MCP 工具创建、续派及回答任务。没有直接伪造子任务记录、完成事件或模型答案。

## 结果

| 场景                                                | 真实执行结果                                                                                                                                | 核验                                                                                                                                                                                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Codex 主会话 → Codex provider 子任务 + Agent 子任务 | 两个子任务分别返回 `PROVIDER_RESULT=323`、`AGENT_RESULT=64`；主模型向同一个 provider 任务调用 `delegation_send`，第二轮返回 `ROUND_TWO=330` | 两个任务、三个分派轮全部 completed；原 task ID 保持不变，第二轮拥有独立 submission/turn；主会话三轮全部 completed，最终 `E2E_ALL_DONE provider=323 agent=64 round2=330`                                                                                                     |
| 自动回传与合并唤醒                                  | 主模型创建后结束当前轮，由结果系统消息自动开启后续轮                                                                                        | 三个结果均有 reported_at；Agent 结果与 provider 第二轮结果共享同一个 wake_submission_id；最终 hidden_count=0、队列空、主会话 idle                                                                                                                                           |
| Codex 主会话 → Claude 子任务原生提问                | Claude 实际调用 `AskUserQuestion`，问题 `q1`，选项 Blue/Green；子任务进入 waiting_parent                                                    | 主模型被自动唤醒，实际调用 `delegation_answer` 回答 Blue；原 child interaction 状态 answered，持久化答案为 `{"scope":"","answers":{"q1":["Blue"]},"msg":""}`；question 表 route=parent、answered_by=parent；子任务完成后主会话再次唤醒，最终 `QUESTION_E2E_DONE color=Blue` |
| Claude 默认权限审批                                 | 子任务使用 Bash 执行精确命令 `python3 -c 'print(731 * 2)'`，先进入 waiting_approval                                                         | 主模型没有代批；测试通过正常用户侧 `AnswerApproval` 以 scope=once 批准本次已授权的无副作用命令；原 interaction 状态 approved、scope=once；子任务观测 stdout=1462 后完成；主会话自动唤醒，最终 `PYTHON_E2E_DONE=1462`                                                        |
| 安全命令的真实行为                                  | 默认权限下 `printf APPROVAL_E2E_OK` 被 Claude 直接执行                                                                                      | 没有生成审批 interaction，因此没有把它计作审批覆盖；另用上面的 Python 命令获得实际审批证据                                                                                                                                                                                  |

共创建五个真实子任务、六个分派轮，最终全部 completed。三个主会话均 idle、队列清空。观察到真实模型调用 `delegation_targets`、`delegation_create`、`delegation_send`、`delegation_answer`；任务没有通过轮询 `delegation_read` 等待结果。

## 代表性身份与追踪

- 多轮主会话：`01a22840-c01b-7c50-8db6-6aaa8c37b5f4`；初始 Submit trace `7483a1ee205c0b16b6ce5246ca2d6b50`。
- provider task：`01a22841-9bbd-7bb8-8c2c-5e7510fb77ad`；Agent task：`01a22841-9bd1-729f-9141-02ff592fec31`。
- 合并的结果唤醒 submission：`01a22841-d803-7d8c-86bf-43213247e5c5`。
- 提问主会话：`01a22842-4b55-7956-a1af-582d44ef514f`；Submit trace `25dc1525d37aaa37720eefad788afefe`。
- Claude 原始提问 interaction：`01a22842-9d31-7e48-ad70-5b4f4a28bdc6`；问题处理主轮：`01a22842-9d33-79c4-9f88-a87e067cd7dd`。
- Claude Python 审批 interaction：`01a22844-7e49-7f3a-844e-8c9fec7c86b0`；用户侧审批 trace `ae630e844ae14338bdbf0bd558be5fe7`。

## 证据与清理

按 `batonctl up → call/watch → db/logs → evidence → down --keep` 执行。隔离实例 evidence 包含 `manifest.json`、`logs/daemon.jsonl`、`calls.jsonl`、`watch.jsonl`。选择性 RPC 快照、最终 task/round/question 查询、原始交互、审批 trace 和退出状态另保存在忽略目录 `.tools/verification/delegation-provider/`；报告不含账号或工具凭证。

实例已正常关闭，退出码 0。保留隔离 home 和不含启动凭证的验证快照供本地复核，已删除临时保存的启动连接信息。

## 覆盖边界

本轮没有发现需要修复的实现问题。覆盖了实际 Codex/Claude 调用新 MCP、provider 与 Agent 两类 owner、多轮身份绑定、自动合并唤醒、原生问题路由及用户审批。没有验证 Antigravity 实际运行、真实 provider 的崩溃恢复或 `ExitPlanMode`；这些不能由本报告推断为通过。同类 parent_session 自动授权和恢复接续由既有集成/业务测试覆盖，本次真实审批只使用 once。
