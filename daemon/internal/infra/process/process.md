# Process 词汇

[process.go](process.go) 定义 daemon 的一次子进程执行（`execution`）。看护进程持有进程组，调用方通过 `Handle.ID` 标识这次执行。

| 词             | 含义                                                                                   | 定义                                                               |
| -------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `execution_id` | daemon 分配的执行标识，用于看护进程协议、日志和身份文件的命名。                        | [`Handle.ID`](process.go)、[看护进程协议](processimpl/protocol.go) |
| `cwd`          | 子进程的工作目录。                                                                     | [`Spec.Dir`](process.go)                                           |
| `exit_code`    | 操作系统报告的执行结果。                                                               | [`ExitStatus.Code`](process.go)                                    |
| `started_at`   | Darwin 报告的进程启动时间。身份记录使用 UTC，保留微秒精度，以区分复用同一 PID 的进程。 | [`proc.Identity.StartedAt`](../../infra/proc/proc.go)              |
| `msg`          | 看护进程返回的失败说明。                                                               | [`response.Msg`](processimpl/protocol.go)                          |

历史身份文件缺少 `started_at` 时，恢复流程记警告并删除记录。
