# BatonAI

先读模块契约，需要调试或修改时再读实现；全局 Go 组装看 `cmd/*/wire_gen.go`，TS 看 `services.ts`、`register.ts`。新增能力先读 `docs/architecture.md` 中对应章节。

- 分支统一用 `codex/<summary>`。
- Go：`server`、`daemon`、`shared` 独立 module；Go 目录保持纯 Go。业务契约放 `internal/<module>/<module>.go`，实现放 `<module>impl/`；跨模块只依赖契约。实现只由组合根或其自身引用。契约不引用 proto 类型，转换在 RPC 层。
- TS 服务使用 `XxxService extends Disposable implements IXxxService`。模块顶层放 `xxx.interface.ts` 和契约 barrel，实现放 `impl/`。TS 文件使用中划线命名，保留 `.interface.ts`、`.test.ts(x)` 和 Storybook 的 `.stories.tsx` 后缀。
- 新增服务先跑 `pnpm new:service`。参考 `packages/core/src/daemon-stream/` 和 [架构文档 §7.6–7.8](docs/architecture.md)。包只导出契约和注册入口。服务构造函数依赖接口，`static readonly deps` 与构造参数顺序一致，静态参数在前。组合根链式注册或接住返回值。
- 复杂或多实例服务用 `createInstance` 创建 manager，并用 `_register` 管理资源。重写 `dispose()` 时调用 `super.dispose()`。
- Core 和 renderer 用 MobX 管持久状态。契约公开只读 `IXxxModel`，实现用 `makeAutoObservable`，纯 getter 作为 computed。服务和 manager 在 `runInAction` 中改状态，一次性事件用 Emitter。React 用 `observer` 和 `useService` 读取 model。
- **UI 设计** 新增或修改页面时，先查 [共享组合](design.md#共享组合)，场景匹配时复用已导出的组合并检查验收项。改动布局、文案、反馈、共享组件或 Storybook 前，读 [design.md](design.md) 的对应章节。
- **UI 实现** 应用从 `@batonai/ui/components`、`@batonai/ui/icons` 和 `@batonai/ui/styles.css` 使用共享控件、图标和主题。缺少基础控件或适用的尺寸档位时，先在 `packages/ui` 补齐公共实现和 Storybook 示例。底层 UI 依赖集中在 `packages/ui`。修改 UI 边界规则后运行 `pnpm test:boundaries`。
- 服务在注册它的容器创建；子容器覆盖只影响子容器服务。新增服务更新组装测试，逐个创建服务。
- 排查问题：先读代码和测试，记录数据/状态流及可验证假设，定位首个错误状态；证据充分后说明根因、范围、修改计划，再做最小修复。完成后报告验证结果和未覆盖风险。
- 格式化先跑 `make fmt` 或 `pnpm format`，再运行 lint。
- 处理 lint 报错先查 `pnpm biome explain <规则>` 或 golangci-lint 的检查器文档。需要调整规则、阈值或添加抑制时，先征得用户同意。
- 单处抑制写明规则和原因，范围见[架构文档 §7.9](docs/architecture.md#79-第三方检查规则2026-11-18-确认)。
- Go 错误包装用 `fmt.Errorf("正在做的事: %w", err)`，说明以小写动词开头。
- 修改 Go 后运行 `make check`；修改 TS 后运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`。提交时保留 lefthook 检查。改 proto 后运行 `pnpm gen:proto` 和 `pnpm breaking:proto`。生成代码提交仓库。
- 模块注释写清输入输出、错误、并发与副作用；新增 Go 契约后运行 `make gen-index`。

## 模块索引

<!-- module-index:start -->
| 模块                       | 契约                                                                                | 实现                                                                                   | 职责                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ICertificateService        | apps/desktop/src/main/services/certificate/certificate.interface.ts                 | apps/desktop/src/main/services/certificate/impl/certificate-service.ts                 | Keeps daemon trust scoped to Electron's session and the main process's individual TLS connections. |
| IDaemonChannelService      | apps/desktop/src/main/services/daemon-channel/daemon-channel.interface.ts           | apps/desktop/src/main/services/daemon-channel/impl/daemon-channel-service.ts           | Owns the main process's authenticated WebSocket and native-result replies.                         |
| IDaemonClientService       | packages/core/src/daemon-client/daemon-client.interface.ts                          | packages/core/src/daemon-client/impl/daemon-client-service.ts                          | Calls the local daemon directly; failures propagate to the caller.                                 |
| IDaemonInfoService         | packages/core/src/daemon-info/daemon-info.interface.ts                              | packages/core/src/daemon-info/impl/daemon-info-service.ts                              | Refreshes daemon metadata on connection and replay gaps; cancels pending work on disposal.         |
| IDaemonProcessService      | apps/desktop/src/main/services/daemon-process/daemon-process.interface.ts           | apps/desktop/src/main/services/daemon-process/impl/daemon-process-service.ts           | Owns the daemon child process and ephemeral credentials for one app instance.                      |
| IDaemonStreamService       | packages/core/src/daemon-stream/daemon-stream.interface.ts                          | packages/core/src/daemon-stream/impl/daemon-stream-service.ts                          | Owns one renderer WebSocket, replay position, and reconnection timer.                              |
| IDesktopBridgeService      | packages/core/src/desktop-bridge/desktop-bridge.interface.ts                        | apps/desktop/src/renderer/desktop-bridge/impl/desktop-bridge-service.ts                | Invokes allowlisted preload operations. IPC failures propagate to the caller.                      |
| IDesktopEnvironmentService | apps/desktop/src/main/services/desktop-environment/desktop-environment.interface.ts | apps/desktop/src/main/services/desktop-environment/impl/desktop-environment-service.ts | Computes read-only runtime paths and origin policy from Electron and the entry directory.          |
| IIpcService                | apps/desktop/src/main/services/ipc/ipc.interface.ts                                 | apps/desktop/src/main/services/ipc/impl/ipc-service.ts                                 | Owns the daemon:get-config handler; only a trusted top-level frame can read credentials.           |
| ILifecycleService          | apps/desktop/src/main/services/lifecycle/lifecycle.interface.ts                     | apps/desktop/src/main/services/lifecycle/impl/lifecycle-service.ts                     | Coordinates the single-instance lock, application events and orderly child shutdown.               |
| INativeService             | apps/desktop/src/main/services/native/native.interface.ts                           | apps/desktop/src/main/services/native/impl/native-service.ts                           | Executes the protocol's allowlisted OS actions and rejects when the OS reports a failure.          |
| IProtocolService           | apps/desktop/src/main/services/protocol/protocol.interface.ts                       | apps/desktop/src/main/services/protocol/impl/protocol-service.ts                       | Serves renderer assets from the app://batonai origin without escaping their root.                  |
| IWindowService             | apps/desktop/src/main/services/window/window.interface.ts                           | apps/desktop/src/main/services/window/impl/window-service.ts                           | Creates and focuses the isolated desktop window.                                                   |
| daemon/auth                | daemon/internal/auth/auth.go                                                        | daemon/internal/auth/authimpl/                                                         | defines the loopback HTTP request authentication boundary                                          |
| daemon/info                | daemon/internal/info/info.go                                                        | daemon/internal/info/infoimpl/                                                         | provides immutable information about the running daemon process                                    |
| daemon/native              | daemon/internal/native/native.go                                                    | daemon/internal/native/nativeimpl/                                                     | lets daemon modules request typed operating-system actions from Electron                           |
| daemon/stream              | daemon/internal/stream/stream.go                                                    | daemon/internal/stream/streamimpl/                                                     | defines subscriptions, transient replay, and delivery of local daemon events                       |
| daemon/ticket              | daemon/internal/ticket/ticket.go                                                    | daemon/internal/ticket/ticketimpl/                                                     | defines one-time renderer WebSocket credentials                                                    |
| daemon/tlscert             | daemon/internal/tlscert/tlscert.go                                                  | daemon/internal/tlscert/tlscertimpl/                                                   | provides the daemon's persistent loopback TLS identity                                             |
| server/info                | server/internal/info/info.go                                                        | server/internal/info/infoimpl/                                                         | provides immutable information about the running server process                                    |
<!-- module-index:end -->
