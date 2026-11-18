# BatonAI

先读模块契约，需要调试或修改时再读实现；全局 Go 组装看 `cmd/*/wire_gen.go`，TS 看 `services.ts`、`register.ts`。新增能力先读 `docs/architecture.md` 中对应章节。

- 分支统一用 `codex/<summary>`。
- Go：`server`、`daemon`、`shared` 独立 module；Go 目录保持纯 Go。业务契约放 `internal/<module>/<module>.go`，实现放 `<module>impl/`；跨模块只依赖契约。实现只由组合根或其自身引用。契约不引用 proto 类型，转换在 RPC 层。
- TS：包的 exports 只暴露契约与注册入口。跨模块只引用 `*.interface.ts` 或契约 barrel；服务构造函数只依赖接口。`static readonly deps = [...] as const` 与构造参数顺序一致；静态参数在前。链式注册或接住返回值，保留注册表类型。React 使用 `useService`。
- 服务在注册它的容器创建；子容器覆盖只影响子容器服务。新增服务更新组装测试，逐个创建服务。
- 排查问题：先读代码和测试，记录数据/状态流及可验证假设，定位首个错误状态；证据充分后说明根因、范围、修改计划，再做最小修复。完成后报告验证结果和未覆盖风险。
- 修改 Go 后运行 `make check`；修改 TS 后运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`。改 proto 后运行 `pnpm gen:proto` 和 `pnpm breaking:proto`。生成代码提交仓库。
- 模块注释写清输入输出、错误、并发与副作用；新增 Go 契约后运行 `make gen-index`。

## 模块索引

<!-- module-index:start -->
| 模块                  | 契约                                                         | 实现                                             | 职责                                                                                               |
| --------------------- | ------------------------------------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| ICertificateService   | apps/desktop/src/main/services/certificate.interface.ts      | apps/desktop/src/main/services/certificate.ts    | Keeps daemon trust scoped to Electron's session and the main process's individual TLS connections. |
| IDaemonChannelService | apps/desktop/src/main/services/daemon-channel.interface.ts   | apps/desktop/src/main/services/daemon-channel.ts | Owns the main process's authenticated WebSocket and native-result replies.                         |
| IDaemonClient         | packages/core/src/daemon-client/daemon-client.interface.ts   | packages/core/src/daemon-client/daemon-client.ts | Calls the local daemon directly; failures propagate to the caller.                                 |
| IDaemonProcessService | apps/desktop/src/main/services/daemon-process.interface.ts   | apps/desktop/src/main/services/daemon-process.ts | Owns the daemon child process and ephemeral credentials for one app instance.                      |
| IDaemonStream         | packages/core/src/daemon-stream/daemon-stream.interface.ts   | packages/core/src/daemon-stream/daemon-stream.ts | Owns one renderer WebSocket, replay position, and reconnection timer.                              |
| IDesktopBridge        | packages/core/src/desktop-bridge/desktop-bridge.interface.ts | apps/desktop/src/preload/index.ts                | The only renderer-to-main bridge; never exposes raw Electron IPC.                                  |
| IDesktopEnvironment   | apps/desktop/src/main/services/environment.interface.ts      | apps/desktop/src/main/services.ts                | Read-only paths and origin policy assembled by the main entry point. Contains no secret.           |
| IIpcService           | apps/desktop/src/main/services/ipc.interface.ts              | apps/desktop/src/main/services/ipc.ts            | Owns the daemon:get-config handler; only a trusted top-level frame can read credentials.           |
| ILifecycleService     | apps/desktop/src/main/services/lifecycle.interface.ts        | apps/desktop/src/main/services/lifecycle.ts      | Coordinates the single-instance lock, application events and orderly child shutdown.               |
| INativeService        | apps/desktop/src/main/services/native.interface.ts           | apps/desktop/src/main/services/native.ts         | Executes the protocol's allowlisted OS actions and rejects when the OS reports a failure.          |
| IProtocolService      | apps/desktop/src/main/services/protocol.interface.ts         | apps/desktop/src/main/services/protocol.ts       | Serves renderer assets from the app://batonai origin without escaping their root.                  |
| IWindowService        | apps/desktop/src/main/services/window.interface.ts           | apps/desktop/src/main/services/window.ts         | Creates and focuses the isolated desktop window.                                                   |
| daemon/auth           | daemon/internal/auth/auth.go                                 | daemon/internal/auth/authimpl/                   | defines the loopback HTTP request authentication boundary                                          |
| daemon/info           | daemon/internal/info/info.go                                 | daemon/internal/info/infoimpl/                   | provides immutable information about the running daemon process                                    |
| daemon/native         | daemon/internal/native/native.go                             | daemon/internal/native/nativeimpl/               | lets daemon modules request typed operating-system actions from Electron                           |
| daemon/stream         | daemon/internal/stream/stream.go                             | daemon/internal/stream/streamimpl/               | defines subscriptions, transient replay, and delivery of local daemon events                       |
| daemon/ticket         | daemon/internal/ticket/ticket.go                             | daemon/internal/ticket/ticketimpl/               | defines one-time renderer WebSocket credentials                                                    |
| daemon/tlscert        | daemon/internal/tlscert/tlscert.go                           | daemon/internal/tlscert/tlscertimpl/             | provides the daemon's persistent loopback TLS identity                                             |
| server/info           | server/internal/info/info.go                                 | server/internal/info/infoimpl/                   | provides immutable information about the running server process                                    |
<!-- module-index:end -->
