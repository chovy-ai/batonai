# Daemon 握手词汇

[handshake.go](handshake.go) 定义 daemon 在 stdout 输出的启动与失败事件。

| 词       | 含义                                                                  | 定义                  |
| -------- | --------------------------------------------------------------------- | --------------------- |
| `ready`  | daemon 已完成启动，输出端口、版本、PID、`cert_sha256` 和 `cert_pem`。 | `ReadyEvent`、`Ready` |
| `fatal`  | daemon 非正常退出，输出稳定的 `reason` 和错误文字 `msg`。             | `FatalEvent`、`Fatal` |
| `reason` | 机器可读的失败原因。                                                  | `Reason`              |

| 原因                             | 含义                           | 常量                   |
| -------------------------------- | ------------------------------ | ---------------------- |
| `config_invalid`                 | 参数、环境变量或配置无效。     | `ConfigInvalid`        |
| `home_locked`                    | 另一个 daemon 已锁定数据目录。 | `HomeLocked`           |
| `home_unavailable`               | 数据目录无法创建或写入。       | `HomeUnavailable`      |
| `listen_failed`                  | 无法绑定本地监听端口。         | `ListenFailed`         |
| `tls_unavailable`                | 无法加载或生成证书。           | `TLSUnavailable`       |
| `backup_failed`                  | 无法创建迁移前备份。           | `BackupFailed`         |
| `startup_timeout`                | 启动超过时间预算。             | `StartupTimeout`       |
| `process_supervisor_unavailable` | 无法启动进程看护。             | `ProcessUnavailable`   |
| `db_newer_than_app`              | 数据库版本比应用更新。         | `DBNewerThanApp`       |
| `db_corrupted`                   | 数据库损坏。                   | `DBCorrupted`          |
| `migration_failed`               | 数据库迁移失败。               | `MigrationFailed`      |
| `runtime_unrecoverable`          | 运行时发生不可恢复错误。       | `RuntimeUnrecoverable` |

`Reason.ExitCode()` 将配置无效或目录被锁定映射为 2，将数据库版本、损坏和迁移失败映射为 3，其余原因映射为 1。正常退出为 0。代码、架构文档中的表和桌面端提示键由 `pnpm lint` 核对。
