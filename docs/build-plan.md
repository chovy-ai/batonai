# 搭建计划

原是 [architecture.md](architecture.md) 的第 10 节，2026-11-23 因文件超过 Biome 的 1 MiB 上限拆出。文中的“§9.3.27”等编号仍指 architecture.md 的章节。

每个阶段完成并通过检查后，提交一次 git。阶段 0 的验证随对应阶段实现完成；验收证据统一记录在 `docs/bootstrap-validation.md`。

## 阶段 0：验证（先验证，再在上面盖楼）

| 编号 | 验证内容                                                                               | 通过标准                                              | 不通过怎么办                                                       |
| ---- | -------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------ |
| V1   | goforj/wire 在 `go.work` 下用 `go tool wire` 生成代码；是否支持泛型构造函数            | 生成成功；泛型的支持情况写回 7.3                      | 生成失败就退回 google/wire v0.7.0；不支持泛型就按 7.3 的方法包一层 |
| V2   | depguard 能不能表达“只有 `cmd/` 和实现包自己能 import `*impl`”                         | 故意写一个违规 import，`make lint` 报错               | 改用 `make arch-check`（见 7.5）                                   |
| V3   | Biome 的 `noRestrictedImports` 能不能表达“只有 `register.ts` 能 import 实现文件”       | 故意写一个违规 import，`pnpm lint` 报错               | 改用一个小脚本检查，接进 `lint` 任务                               |
| V4   | TS 7 能否对 electron-vite 6 的项目（主进程、preload、渲染进程三份 tsconfig）做类型检查 | `tsc --noEmit` 通过                                   | 记录问题，类型检查暂时退回 TS 6.x（构建不受影响）                  |
| V5   | bedrock 改成 `static deps` 后，服务很多时类型检查的速度                                | 生成 200 个服务的链式注册，记录类型检查耗时，写回 7.4 | 按模块拆分注册表的类型，或者减少链式调用的长度                     |

## 阶段 1：仓库基础

**内容**：根目录的 `package.json`、`pnpm-workspace.yaml`、`turbo.json`、`biome.json`、`.gitignore`、`.editorconfig`；`packages/tsconfig`；`Makefile`、`.golangci.yml`。

**检查**：`pnpm install`、`pnpm lint`、`make lint` 都通过（这时候还没有业务代码）。

## 阶段 2：proto 和代码生成

**内容**：`buf.yaml`、`buf.gen.yaml`，`daemon/v1`、`server/v1` 两份 proto，生成 `shared/gen` 和 `packages/proto`。

**检查**：

- `pnpm gen:proto` 再跑一遍，git 里没有任何变化；
- `buf lint` 通过；
- 生成的 Go 代码能编译，生成的 TS 代码能通过类型检查。

## 阶段 3：bedrock

**内容**：复制并改名，完成 7.4 节的全部改造，按 7.4 的“实施顺序”进行。

**检查**：

- bedrock 原有测试在 Vitest 5 下全部通过；
- 类型测试（`@ts-expect-error` 覆盖所有错误写法）通过；
- `pnpm typecheck` 通过。

## 阶段 4：Go 的 server 和 daemon

**内容**：shared 的 `buildinfo`、`logging`；按 9.3 和 9.4 实现 daemon 和 server 的模块；`wire.go` 和生成的代码；mockgen。

**检查**：

- `make check` 通过；
- 测试要覆盖：token 错误或缺失、Host 头不对、CORS 来源不对、就绪信息格式、stdin EOF 后退出、`--listen` 不是回环地址时拒绝启动；
- 手动验证：带 token 用 curl 以 JSON 方式调用 `GetInfo` 能拿到结果，不带 token 返回 401。

## 阶段 5：桌面端

**内容**：

- `packages/core` 的 `IDaemonClient`（契约、实现、`register.ts`）；
- 9.6 节里主进程的服务、preload 和 `IDesktopBridge`；
- 渲染进程显示 `GetInfo` 结果的页面；
- 各进程的 `services.ts`；
- “所有服务都能创建”的单元测试（见 7.4）。

**检查**：`pnpm dev` 能打开窗口并显示 daemon 的版本和进程号；`pnpm typecheck`、`pnpm test`、`pnpm lint` 都通过。

## 阶段 6：打包和 AI 导航

**内容**：`electron-builder.yml`；`AGENTS.md`、`CLAUDE.md`；`make gen-index` 用的生成脚本。

**检查**：见下面的验收标准。

## 第一版验收标准

1. 全新克隆仓库后，执行 `pnpm install && pnpm dev`，能打开窗口并显示 daemon 信息。
2. `make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test` 全部通过；`pnpm gen:proto` 和 `make wire` 执行后 git 没有变化。
3. 在任何非 `cmd/` 的代码里 import 一个 `*impl` 包，`make lint` 会失败；TS 里跨模块 import 实现文件，`pnpm lint` 会失败。
4. `pnpm --filter @batonai/desktop dist` 打出的 dmg 安装后能正常运行，用的是 `Resources/bin/daemon`。
5. 用 `kill -9` 强杀 Electron 主进程，daemon 在 2 秒内退出；正常退出 app 时 daemon 也会退出。
6. 用 `lsof -iTCP -sTCP:LISTEN` 检查，daemon 只监听 `127.0.0.1`。
7. 阶段 0 的验证结果已经写回本文档。

## 阶段 7：通信方案迁移（2026-11-18 修订后新增）

阶段 1–6 已按修订前的方案完成。本阶段把渲染进程与 daemon 的通信迁移到第 4、5 节的新方案。

**先做验证 V6**（可以先在临时目录写一次性原型，不通过就回来讨论，不直接改项目代码）：

| 编号 | 验证内容                          | 通过标准                                                                                                                                 |
| ---- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| V6.1 | 渲染进程的 Connect 请求走 HTTP/2  | `performance.getEntriesByType('resource')` 里的 `nextHopProtocol` 为 `h2`；开发（`http://localhost` 页面）和生产（`app://`）都要测       |
| V6.2 | 并发不受 6 个连接的限制           | 同时发起 20 个慢的普通调用，全部并发执行，没有排队                                                                                       |
| V6.3 | 证书校验函数对 WebSocket 同样生效 | `wss://` 能连上；换一张证书冒充 daemon 时，Connect 和 WebSocket 都被拒绝                                                                 |
| V6.4 | 只比对指纹，不看有效期            | 用一张已过期的证书启动 daemon，渲染进程仍能连接                                                                                          |
| V6.5 | 指纹格式                          | 确认 Electron `certificate.fingerprint` 的格式（预期为 `sha256/<base64>`），daemon 输出相同格式                                          |
| V6.6 | 不影响其他网站                    | 证书校验函数设置后，访问一个证书无效的外部网站仍然被拒绝                                                                                 |
| V6.7 | 主进程 `ws` 客户端的证书锁定      | 用 `ca` + `checkServerIdentity` 能连上 daemon；换一张证书冒充时，在发送 token **之前**就断开（用抓包或冒充方服务端的日志确认没收到请求） |
| V6.8 | 主进程发通知不依赖窗口            | 隐藏窗口后，daemon 发出 `show_notification`，系统通知照常出现；点击通知能恢复窗口                                                        |

**迁移内容**

| 部分                                         | 现状（修订前的实现）                                 | 要改成                                                                                                                                                                                              |
| -------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| proto                                        | 只有 `daemon.proto` 的 `GetInfo`                     | 新增 `IssueStreamTicket`、`stream.proto`（`ClientFrame`、`ServerFrame`）                                                                                                                            |
| `scripts/proto-breaking.mjs`                 | 对整个 `proto/` 做严格检查                           | 只对 `batonai/server/v1` 严格检查                                                                                                                                                                   |
| daemon                                       | 明文 HTTP；`auth` 只校验 Bearer token                | 新增 `tlscert`、`ticket`、`stream`、`native` 模块；HTTPS；`/stream` 区分两类客户端（渲染进程用票据 + `Origin` 白名单，主进程用 Bearer token）；就绪信息加 `certSha256`、`certPem`；新增 `--tls-dir` |
| 主进程                                       | 无证书校验；不连 daemon；关闭窗口即关闭              | 新增 `ICertificateService`、`IDaemonChannelService`、`INativeService`；用 `ws` 连 daemon 接收原生能力请求；传 `--tls-dir`；检查版本一致；关闭按钮只隐藏窗口，明确退出才退出                         |
| `packages/core`                              | `IDaemonClient` 固定用二进制                         | 按构建模式选择 JSON 或二进制；新增 `IDaemonStream`                                                                                                                                                  |
| CSP                                          | `connect-src 'self' http://127.0.0.1:*`              | `connect-src 'self' https://127.0.0.1:* wss://127.0.0.1:*`                                                                                                                                          |
| 开发 attach 模式                             | 无                                                   | 按 9.6 新增 `pnpm dev:daemon`、`pnpm dev:attach` 和主进程的 attach 分支                                                                                                                             |
| 启动顺序（`apps/desktop/src/main/index.ts`） | 在 `app.whenReady()` 之后才启动 daemon，两者先后进行 | 拿到单实例锁后立即拉起 daemon，与 Electron 初始化同时进行；两者都完成后再创建窗口（见 4.2）                                                                                                         |

**检查**

- V6.1–V6.7 在迁移前通过并记录在第 12 节。V6.8 的原生请求链路随本阶段实现，真实通知展示和点击恢复窗口留到有签名的构建验收。
- Go 测试覆盖：证书生成、复用、损坏后重新生成、文件权限；票据过期、重复使用、伪造；WebSocket 的 `Origin` 不在白名单、Host 头不对；带 `Origin` 却用 Bearer token、不带 `Origin` 却用票据都被拒绝；第二条主进程连接替换第一条；原生能力请求只发给主进程连接；续传、`ResyncRequired`、发送队列满后断开。
- `pnpm dev` 能显示 daemon 信息，并能收到 WebSocket 推送（第一版可以用 daemon 的定时心跳或一个示例事件演示）。
- 关闭窗口后 daemon 仍在运行；点 Dock 图标能恢复窗口；`Cmd+Q` 后 daemon 在 5 秒内退出。
- 原有的第一版验收标准仍然全部通过。

## 阶段 8：TS 服务约定改造（2026-11-18 新增）

本阶段把现有 TS 代码迁移到 7.6–7.8 的约定。8.1 记录设计，8.2–8.7 在同一 worktree 中实施，规则和对应代码一起更新。验证命令见下方「检查」。

**验证 V7**

| 编号 | 验证内容                                                                                                                    | 通过标准 / 状态                                                                                                |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| V7.1 | Biome 2.6.8 的 GritQL 插件能否按路径生效，能否识别对象字面量服务、缺少 `implements` 的类                                    | **已初步通过**（2026-11-18）：`includes` 能限定路径并排除测试文件；两条示例规则只对违规写法报错                |
| V7.2 | `useFilenamingConvention` 的 `match` 能否表达“只允许 `.interface`、`.test` 后缀”                                            | **不通过**（2026-11-18）：几种写法都会误报“扩展名不是 kebab-case”。改为 Biome 只查大小写、架构脚本查后缀白名单 |
| V7.3 | GritQL 能否表达：区分 getter 与普通方法、`dispose()` 里是否调用 `super.dispose()`、`createInstance` 是否被 `_register` 包住 | 固定 `bad` / `good` 样例通过，三项均由 GritQL 检查                                                             |
| V7.4 | 在 `useDefineForClassFields: false`、TS 7 下，`makeAutoObservable` 把字段变成 observable、getter 变成 computed              | `daemon-stream-service.test.ts` 验证字段为 observable、getter 为 computed                                      |
| V7.5 | vitest setup 能把 `[MobX]` 警告变成测试失败                                                                                 | `pnpm test:scaffold` 验证故意在 action 外修改 model 的样例测试失败                                             |
| V7.6 | lefthook 在 pnpm 10 下通过根 `prepare` 脚本安装                                                                             | 临时 Git 仓库中由 `pnpm install` 安装 hook，三个违规提交均被拒绝                                               |
| V7.7 | 加上全部插件后的 lint 耗时                                                                                                  | 本机 `pnpm lint` 约 1 秒，hook 按暂存文件类型触发全量检查                                                      |

**步骤**

| 步骤 | 内容                                                                                                                                                                                                                         | 同时启用的检查                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 8.1  | 本文档修订（7.6–7.8 等）                                                                                                                                                                                                     | —                                                   |
| 8.2  | 检查的基础设施：架构脚本拆成 `scripts/arch/`，现有规则迁移过去并保持行为不变；`test:boundaries` 改为样例目录；建立 `biome-plugins/`；统一报错格式；接入 lefthook                                                             | 现有规则；pre-commit                                |
| 8.3  | 目录和命名：实现移进 `impl/`，接口和类加 `Service` 后缀，文件改名，更新 `register.ts`、`services.ts`、组装测试和 `gen-index`；行为不变                                                                                       | TS-DIR-01/02/03、TS-NAME-01/02、TS-DOC-01、TS-DI-01 |
| 8.4  | 对象改 class，服务继承 `Disposable`：`DesktopEnvironmentService`；preload 改为 `DesktopBridgeApi` + 渲染进程的 `DesktopBridgeService`；去掉生产代码里的 `registerInstance`                                                   | TS-SVC-01/02/04/05                                  |
| 8.5  | 拆 manager：`daemon-stream`（connection、subscription）、`daemon-process`（child-process、attach，握手解析改为纯函数）、`daemon-channel`（connection）；可选：在 `packages/core` 抽出 stream 和 channel 共用的退避与续传游标 | TS-SVC-03、TS-MGR-01                                |
| 8.6  | 接入 MobX：安装依赖；渲染进程入口和测试 setup 设置 `enforceActions`；`IDaemonStreamModel` 替代 `status` + `onStatus`；新增 `IDaemonInfoService` + `IDaemonInfoModel`；`App` 改为 `observer`；`expectAnemicModel` 测试工具    | TS-MDL-01/02/03、TS-MOBX-01；MobX 警告即失败        |
| 8.7  | 脚手架 `pnpm new:service`（放在最后，模板按最终写法生成）；AGENTS.md 加上“新增服务先运行脚手架”                                                                                                                              | 脚手架生成结果通过全部检查的测试                    |

**现有服务改造清单**

共 12 个服务（`packages/core` 3 个，主进程 9 个），另新增 1 个。下表的路径省略公共前缀：core 为 `packages/core/src/`，主进程为 `apps/desktop/src/main/services/`，渲染进程为 `apps/desktop/src/renderer/`。所有服务都改为 `extends Disposable`；“释放”一列说明是否需要重写 `dispose()`（重写时必须调用 `super.dispose()`）。现有测试随被测文件移进 `impl/` 并按新文件名改名，测试里的对象字面量假实现保留。

_packages/core_

| 现在                                                           | 改造后                                                                                                                                                                                                                                                                                                              | 拆分 / model                                                                                                                                                                                                                                                                                                                                                                         | 释放                                                                                               | 步骤          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------- |
| `IDaemonClient` / `DaemonClient`（`daemon-client.ts`）         | `IDaemonClientService` / `daemon-client/impl/daemon-client-service.ts`                                                                                                                                                                                                                                              | 不拆，没有 model                                                                                                                                                                                                                                                                                                                                                                     | 不用重写                                                                                           | 8.3、8.4      |
| `IDaemonStream` / `DaemonStream`（`daemon-stream.ts`，177 行） | `IDaemonStreamService` / `daemon-stream/impl/daemon-stream-service.ts`；`deps` 改为 `[IInstantiationService]`；契约去掉 `status`、`onStatus`，增加 `readonly model: IDaemonStreamModel`；作为 7.8 的标准示例模块                                                                                                    | `connection-manager.ts`（deps：`IDesktopBridgeService`、`IDaemonClientService`；换票据、建 socket、心跳、退避重连、resume/ack 的序号，写 model 的 `status`）；`subscription-manager.ts`（按主题引用计数、事件分发、resync 刷新函数，通过 Emitter 通知主题增减，由 connection 发送 subscribe/unsubscribe 帧，避免互相依赖）；`daemon-stream-model.ts`（`status`、getter `connected`） | 服务不用重写；connection 重写（关 socket、清定时器）                                               | 8.3、8.5、8.6 |
| `IDesktopBridge`（实现是 `preload/index.ts` 里的对象）         | `IDesktopBridgeService`；契约文件里增加 preload 暴露的普通函数类型 `DesktopBridgeApi`；实现 `DesktopBridgeService` 放在渲染进程 `desktop-bridge/impl/desktop-bridge-service.ts`，用 `registerWithArgs` 传入 `window.desktopBridge`（测试传假对象）；`createRendererServices(api)` 的参数随之改为 `DesktopBridgeApi` | 不拆；preload 里暂存通知跳转目的地的逻辑保持不变                                                                                                                                                                                                                                                                                                                                     | 不用重写                                                                                           | 8.3、8.4      |
| —（新增）                                                      | `IDaemonInfoService` / `daemon-info/impl/daemon-info-service.ts`；deps：`IDaemonClientService`、`IDaemonStreamService`                                                                                                                                                                                              | `daemon-info-model.ts`（`info`、`error`）；用 `reaction` 监听 `stream.model.status` 变为 connected 时刷新，并通过 `onResync` 刷新；`App` 组件里的 `useState` 和加载逻辑删除，改为 `observer` 读 model                                                                                                                                                                                | 不用重写；`reaction` 和 `onResync` 的返回值 `_register`，请求用 AbortController 包装后 `_register` | 8.6           |

_主进程_

| 现在                                                                      | 改造后                                                                                                                                                                                                                                       | 拆分                                                                                                                                                                                                                          | 释放                                                                                                       | 步骤     |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------- |
| `IDesktopEnvironment`（`main/index.ts` 里手写的对象，`registerInstance`） | `IDesktopEnvironmentService` / `desktop-environment/impl/desktop-environment-service.ts`；构造函数从 `app` 计算路径和来源；主进程入口的目录（`import.meta.url`）作为静态参数用 `registerWithArgs` 传入，`createMainServices(entryDirectory)` | 不拆                                                                                                                                                                                                                          | 不用重写                                                                                                   | 8.3、8.4 |
| `ICertificateService`（`certificate.ts`）                                 | `certificate/impl/certificate-service.ts`                                                                                                                                                                                                    | 不拆                                                                                                                                                                                                                          | 重写：撤销 `setCertificateVerifyProc`                                                                      | 8.3、8.4 |
| `IDaemonProcessService`（`daemon-process.ts`，284 行）                    | `daemon-process/impl/daemon-process-service.ts`；服务只保留：选择 attach 还是拉起、就绪状态、版本检查、`getConfig`/`getCertificate`、`onUnexpectedExit`（主进程继续用 Emitter）                                                              | `child-process-manager.ts`（拉起子进程、转存日志、10 秒就绪超时、意外退出、SIGTERM 后 5 秒 SIGKILL）；`attach-manager.ts`（读证书、带证书锁定调用 GetInfo）；`handshake.ts` 纯函数（`attachedURL`、`connection`、就绪行解析） | 服务不用重写（Emitter 和 manager 都 `_register`）；child-process 重写（关闭 stdin、日志）                  | 8.3、8.5 |
| `IDaemonChannelService`（`daemon-channel.ts`，162 行）                    | `daemon-channel/impl/daemon-channel-service.ts`；服务只保留帧处理：执行 `NativeRequest`，回报 `nativeResult` 和 `ack`                                                                                                                        | `connection-manager.ts`（`ws` 连接、TLS 选项、心跳、退避重连、按顺序处理消息、resume 序号）。可选：与 `daemon-stream` 的退避计算抽成共用的纯函数                                                                              | 服务不用重写；connection 重写（terminate socket、清定时器）                                                | 8.3、8.5 |
| `IIpcService`（`ipc.ts`）                                                 | `ipc/impl/ipc-service.ts`；`isTrustedFrame` 移到 `ipc/impl/trusted-frame.ts`                                                                                                                                                                 | 不拆                                                                                                                                                                                                                          | 重写：`removeHandler('daemon:get-config')`                                                                 | 8.3、8.4 |
| `ILifecycleService`（`lifecycle.ts`）                                     | `lifecycle/impl/lifecycle-service.ts`                                                                                                                                                                                                        | 不拆；`isQuitting` 仍是普通字段                                                                                                                                                                                               | 不用重写：`app.on(...)` 的监听改用 `makeSafeDisposable(() => app.off(...))` 并 `_register`（现在不会移除） | 8.3、8.4 |
| `INativeService`（`native.ts`）                                           | `native/impl/native-service.ts`                                                                                                                                                                                                              | 不拆                                                                                                                                                                                                                          | 重写：关闭通知、销毁托盘                                                                                   | 8.3、8.4 |
| `IProtocolService`（`protocol.ts`）                                       | `protocol/impl/protocol-service.ts`；`resolveAsset` 移到 `protocol/impl/resolve-asset.ts`                                                                                                                                                    | 不拆                                                                                                                                                                                                                          | 不用重写；`protocol.handle` 的撤销（`protocol.unhandle('app')`）用 `makeSafeDisposable` 登记（现在没有）   | 8.3、8.4 |
| `IWindowService`（`window.ts`）                                           | `window/impl/window-service.ts`                                                                                                                                                                                                              | 不拆                                                                                                                                                                                                                          | 不用重写；显式退出仍由 `destroy()` 负责                                                                    | 8.3、8.4 |

_其他随之修改的文件_

| 文件                                                             | 修改                                                                                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/core/src/register.ts`、`index.ts`                      | 新的标识和路径；注册 `IDaemonInfoService`；`defineModule` 的外部依赖改为 `desktopBridgeService`                                      |
| `apps/desktop/src/main/services.ts`、`main/index.ts`             | 新的路径；`IDesktopEnvironmentService` 改为 `registerWithArgs`；入口不再手写环境对象，`getService` 改用新标识；`mainServiceIds` 同步 |
| `apps/desktop/src/renderer/services.ts`、`src.tsx`               | 注册 `DesktopBridgeService`；入口设置 MobX `configure`；`App` 改为 `observer`                                                        |
| `apps/desktop/src/preload/index.ts`                              | 只暴露 `DesktopBridgeApi`，不再带 `_serviceBrand`                                                                                    |
| 组装测试（`main/services.test.ts`、`renderer/services.test.ts`） | 覆盖全部服务（含新增的 `IDaemonInfoService`）；渲染进程测试传入假的 `DesktopBridgeApi`                                               |
| `scripts/gen-index.mjs`、AGENTS.md 模块索引                      | 按 `impl/*-service.ts` 生成，去掉写死的例外                                                                                          |

**检查**

- `scripts/arch-check-test.mjs` 的样例表里每个规则编号都有 `bad` 和 `good` 样例，`pnpm test:boundaries` 通过。
- 隔离 Git 仓库中，pre-commit 拒绝了对象字面量服务、违规文件后缀以及主进程引入 MobX，分别报告 `TS-SVC-01`、`TS-NAME-01`、`TS-MOBX-01`。
- `pnpm new:service core demo --model --manager a` 生成的模块不用修改就能通过 `pnpm lint`、`pnpm typecheck`、`pnpm test`（契约注释的 `TODO(new:service)` 除外，它必须报 TS-DOC-01）。
- `pnpm --filter @batonai/desktop build` 通过。测试覆盖连接状态、重连续传、信息刷新和资源释放。Electron 窗口和 DMG 交互仍需人工验收。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`make check` 通过。

## 阶段 9：第三方检查规则（已实施）

本阶段把 7.9 的配置落地，在阶段 8 完成后的代码上进行。配置修改和现有违规的修复放在**同一个 `codex/` 分支和 PR** 里，保证 lint 不会处于失败状态。lefthook 已在阶段 8 接入，本阶段不需要改动。

**验证记录**

| 编号 | 结果                                                                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V8.1 | golangci-lint v2.15.0 通过配置校验。基线共 77 条诊断，daemon 72 条，server 5 条，shared 0 条。                                                                               |
| V8.2 | 样例中的 `t.Setenv`、`t.Chdir` 都被 `paralleltest` 自动识别。普通非并行测试被拦截。                                                                                          |
| V8.3 | 直接返回契约方法的错误被 `wrapcheck` 拒绝，带 `%w` 的包装和 `connect.NewError` 通过。                                                                                        |
| V8.4 | Biome 候选配置初次报告 946 个 error 和 35 个 warning。Promise 诊断中包含 70 处 Bedrock 调用，主要在故意交叠锁请求的测试中。迁移后 `pnpm lint` 本机实测约 2.4 秒。            |
| V8.5 | `useExplicitType` 的选项不支持只筛选导出声明，改用 7.9 列出的入口文件范围。对象属性命名覆盖 Electron 和 Node 的外部键。Bedrock 的显式 `any`、非空断言与 Promise 检查已启用。 |
| V8.6 | Go 样例的 55 条重复诊断全部输出。Biome 样例输出全部 25 条 warning，`--error-on-warnings` 使其退出码为 1。                                                                    |

Go 基线按检查器统计为 `wrapcheck` 20、`paralleltest` 11、`gosec` 7、`perfsprint` 7、`protogetter` 7、`noctx` 6、`gocognit` 5、`revive` 4、`funcorder` 3、`usestdlibvars` 2，其余 `bodyclose`、`errchkjson`、`forcetypeassert`、`gocritic`、`modernize` 各 1 条。

Bedrock 的容器实现保留注册时推断的服务集合和依赖元组。通过 DI 标识取得的运行时契约只承诺已擦除具体注册集合的能力，依赖顺序检查仍由带类型的注册入口完成。

本阶段新增 3 处行级 Biome 抑制。Bedrock 的 `di/service-registry.ts` 保留可选构造参数，`async/cancellation.ts` 保留静态工厂的类身份，Core 的 `test-support/setup.ts` 保留 Vitest 替换前的告警出口。Go 没有新增行级抑制。`.golangci.yml` 中的 3 条 `gosec` 例外按规则编号、路径和代码位置限定，覆盖本地集成测试启动的子进程、TLS 目录权限和固定文件名的读取。

**步骤**

| 步骤 | 内容                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------ |
| 9.1  | 本文档修订（7.9、本阶段）                                                                                    |
| 9.2  | Go：按 7.9 改 `.golangci.yml`；先 `make fmt` 自动修复，再手工修复剩余违规；现有测试改为并行                  |
| 9.3  | TS：按 7.9 改 `biome.json` 和 `pnpm lint` 的参数；先 `pnpm format`，再手工修复剩余违规                       |
| 9.4  | `scripts/arch/` 增加 LINT-01（抑制写法），在 `scripts/arch-check-test.mjs` 补 LINT-01 的 `bad` / `good` 样例 |
| 9.5  | AGENTS.md 增加 7.9 列出的几条；同步 9.2、9.5 节对 `.golangci.yml` 和 `biome.json` 的说明                     |

**检查**

- `make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 全部通过。
- 故意写以下违规，各自被 lint 拒绝，报错里有检查器或规则名：契约接口返回的错误没有包装、测试没有调用 `t.Parallel()`、`internal/` 里调用 `context.Background()`、没写原因的 `//nolint`、Promise 没有 `await`、`biome-ignore-all`。
- 新增的每条抑制都写了具体规则和原因；实施记录里列出抑制的数量和位置。

## 阶段 10：前端分层改造（已实施）

按 7.10 将 `packages/core` 拆成 infra、data-service 和 features。阶段 9 的检查继续生效，daemon 状态页用于验证开发版和生产版的连接行为。

**步骤**

| 步骤 | 内容                                                                                                                                                                                                                                                                                                                                                                                                  | 同时启用的检查                   |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 10.1 | 本文档修订（7.10、7.11，及 2、2.1、7.6–7.8、9.6 的修订说明）                                                                                                                                                                                                                                                                                                                                          | —                                |
| 10.2 | 包骨架：新建 `packages/infra`、`packages/data-service`；`pnpm-workspace.yaml` 加入 `packages/features/*`；各包的 `package.json`、`tsconfig`、vitest 配置；Turbo 任务覆盖新包                                                                                                                                                                                                                          | —                                |
| 10.3 | infra：迁入 `daemon-stream`（去掉 MobX，改为 `status` + `onDidChangeStatus`）；`daemon-client` 改为通用的 `daemon-transport`（只留创建客户端和换票据）；新增 `daemon-endpoint` 契约；`IDesktopBridgeService` 契约移到 `apps/desktop`，桌面端新增 `DaemonEndpointService`                                                                                                                              | TS-LAYER-02、TS-LAYER-04         |
| 10.4 | data-service：新增 `daemon-info-data`（`IDaemonInfoDataService` + mapper + 测试），`GetInfo` 的调用和转换从 `daemon-client` 移过来                                                                                                                                                                                                                                                                    | TS-DS-01、TS-NAME-03             |
| 10.5 | features：新建 `@batonai/feature-daemon-status`，`daemon-info` 的 service 和 model 迁入并改名为 `IDaemonStatusService`；`App` 里的连接状态界面移到 `views/daemon-status-panel.tsx`；视图里不再有 `useEffect` 启动的逻辑                                                                                                                                                                               | TS-FEAT-01/02/03/04、TS-LAYER-03 |
| 10.6 | 启动流程（7.11）：bedrock 的 `AbstractJob`、`JobScheduler` 改为 `Disposable`，支持运行中加入时补跑；infra 新增 `lifecycle`（`ILifecycleService`、`LifecycleJob`、基础阶段）；`stream.start()` 移到 infra 的 `DaemonStreamJob`；`DaemonStatusService` 构造函数里的 `reaction` 和刷新移到 `DaemonStatusJob`；通知跳转移到 app 的 job；渲染进程新增 `AppStartup` 和 `AppShell`（启动画面、错误页和重试） | TS-JOB-01；无界面启动测试        |
| 10.7 | 组装：渲染进程 `services.ts` 按层链式注册，组装测试覆盖全部服务和静态登记的 job；删除 `packages/core`；`packages/ui` 去掉 `useService` 的转导出，改为纯展示组件；`test-support` 的 MobX 部分移到 features 使用                                                                                                                                                                                        | TS-LAYER-01、TS-DI-01            |
| 10.8 | 引导：`new:service` 的层次参数和 `new:feature` 脚手架；`gen-index` 扫描新路径；AGENTS.md 改写分层规则（见下）                                                                                                                                                                                                                                                                                         | 脚手架生成结果通过全部检查的测试 |

**现有模块的去向**

| 现在（`packages/core/src/`）  | 改造后                                                                                                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `desktop-bridge/`（只有契约） | `apps/desktop/src/renderer/desktop-bridge/desktop-bridge.interface.ts`，preload 用 `import type` 引用 `DesktopBridgeApi`；infra 新增 `daemon-endpoint/daemon-endpoint.interface.ts`，桌面端实现 `daemon-endpoint/impl/daemon-endpoint-service.ts` |
| `daemon-client/`              | `packages/infra/src/daemon-transport/`：`IDaemonTransportService`（创建客户端、换票据），deps 改为 `IDaemonEndpointService`；`getInfo` 移到 data-service                                                                                          |
| `daemon-stream/`              | `packages/infra/src/daemon-stream/`：去掉 `daemon-stream-model.ts`，connection manager 通过 Emitter 通知状态变化；deps 改为 `IDaemonEndpointService`、`IDaemonTransportService`                                                                   |
| —（新增）                     | `packages/data-service/src/daemon-info-data/`：`IDaemonInfoDataService`，`impl/daemon-info-data-service.ts`、`impl/daemon-info-mapper.ts`（`pid`、`startedAt` 的校验和转换）                                                                      |
| `daemon-info/`                | `packages/features/daemon-status/src/daemon-status/`：`IDaemonStatusService`，deps 改为 `IDaemonInfoDataService`、`IDaemonStreamService`；model 增加连接状态（由 `onDidChangeStatus` 更新）                                                       |
| `register.ts`、`index.ts`     | 每层各自的 `register.ts`、`index.ts`；feature 另有 `views/index.ts`                                                                                                                                                                               |
| `test-support/`               | `expectAnemicModel` 和 MobX 警告的 setup 给 features 和渲染进程使用；infra、data-service 的 setup 不设置 MobX                                                                                                                                     |

**AGENTS.md 的分层规则**（替换现有 TS 部分中与 core 相关的几条）

- 前端分 infra / data-service / features / ui / apps 五层，只能按 7.10 的方向依赖。
- 业务数据的读写一律通过 `IXxxDataService`；data-service 不持有状态；infra 不知道业务接口。
- feature 对外只暴露一个服务；视图只用本包的对外服务；feature 之间不引用视图，通用组件放 `ui`。
- UI 与逻辑分离、逻辑先行：服务的构造函数不发起 IO；视图只读 model、把用户操作交给服务，不用 `useEffect` 启动业务逻辑；启动工作写成 job，按阶段登记（7.11）。
- 新建业务模块先跑 `pnpm new:feature`，新增服务先跑 `pnpm new:service`；参考三个示例模块（7.8）。

**检查**

- `scripts/arch-check-test.mjs` 的样例表里 7.10 新增的每个规则编号都有 `bad` 和 `good` 样例，`pnpm test:boundaries` 通过。
- 故意写以下违规，各自被 lint 拒绝：feature 引入 `@batonai/proto`、feature 里调用 `fetch`、一个 feature 的视图引用另一个 feature 的 `./views`、两个 feature 互相依赖、DataService 增加一个缓存字段、infra 引入 `mobx`。
- `pnpm new:feature demo` 和 `pnpm new:service data-service demo` 生成的代码不用修改就能通过 `pnpm lint`、`pnpm typecheck`、`pnpm test`（契约注释的 `TODO(new:service)` 除外）。
- 开发模式下窗口显示连接中、已连接（版本、进程号、启动时间）、断开后自动重连，行为与改造前一致；让一个 `Ready` 阶段的 job 故意失败，显示错误页，点重试后容器重建并重新启动；`pnpm --filter @batonai/desktop build` 通过。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`make check` 通过。

## 阶段 11：React 组件规范（已实施）

本阶段按 7.12 落地组件规范。规则和对应代码在同一个 `codex/` 分支里一起更新，保证每一步 lint 都通过。

**实施顺序**：两者都从合入 7.10、7.11 之后的 main 开始。11.1–11.4 不依赖阶段 10，可以同时进行：检查规则的正反样例自带目录结构，不需要真实的 features 代码。11.5、11.6 要等阶段 10 合入后再做，因为它们处理的 `DaemonStatusPanel`（10.5）、`AppShell`（10.6）和 `new:feature` 脚手架（10.8）都由阶段 10 产生。组件里启动逻辑的搬迁（`stream.start()`、通知跳转）已由 10.6 改成 job，本阶段不再处理。两边都会改 `packages/ui`、`biome.json`、`scripts/arch/` 和 `pnpm-lock.yaml`，后合入的一方负责解决冲突；`pnpm-lock.yaml` 冲突时重新运行 `pnpm install` 生成。

**步骤**

| 步骤 | 内容                                                                                                                                                                                                                                             | 同时启用的检查                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| 11.1 | 本文档修订（7.12，7.6 的文件名补充）                                                                                                                                                                                                             | —                                |
| 11.2 | `packages/ui` 新增 `usePersistCallback` 和单元测试；ui 的 vitest 改用 happy-dom，setup 设置 `IS_REACT_ACT_ENVIRONMENT`（**已在 `codex/react-component-conventions` 分支完成**）                                                                  | —                                |
| 11.3 | 样式：~~CSS Modules~~ 2026-11-18 修订为 Tailwind（见 7.12）；`styles.css` 的 `@source` 覆盖 feature 视图；features 不写组件测试（2026-11-19 修订）                                                                                               | TS-CSS-01                        |
| 11.4 | 检查：新增 7.12 的 GritQL 插件和架构脚本规则，`biome.json` 显式开启 `useExhaustiveDependencies`、`useHookAtTopLevel`，并把 `usePersistCallback` 声明为返回稳定值；TS-FEAT-03 的检查放过 `views/` 内部的相对引用；每条规则补 `bad` 和 `good` 样例 | TS-CMP-01–07                     |
| 11.5 | 现有组件按规则整理：阶段 10 之后的 `DaemonStatusPanel`、`AppShell`（启动画面、错误页）改用 Tailwind 和共享组件，按 7.12 拆分、包 `observer` 和保持 props 稳定                                                                                    | 全部 7.12 检查                   |
| 11.6 | 引导：`new:feature` 生成的视图骨架符合 7.12（`observer`、Tailwind 类名）；AGENTS.md 增加组件规则（见下）                                                                                                                                         | 脚手架生成结果通过全部检查的测试 |

**AGENTS.md 增加的组件规则**

- 组件里只有界面交互状态；业务状态和业务逻辑放在 service 或 manager 里，组件只调用它们的方法。
- 业务组件在用到数据的地方 `useService`，不透传服务、model 和业务数据；业务组件不定义 React context。
- 读 model 的组件用 `observer` 包住，ui 组件用 `memo` 包住；传给组件的函数用 `usePersistCallback`（不用 `useCallback`），对象和数组用 `useMemo`。
- `useEffect` 只做界面相关的事（启动工作写成 job，见阶段 10 的分层规则和 7.11）。
- `.tsx` 不超过 200 行；样式用 Tailwind 类名和 `@batonai/ui` 的共享组件。详见 7.12。
- 只有 `packages/ui` 的组件写单测；业务组件和 apps 渲染进程的组件不写，它们的逻辑在服务和 model 的测试里覆盖。

**检查**

- `scripts/arch-check-test.mjs` 的样例表里 7.12 新增的每个规则编号都有 `bad` 和 `good` 样例，`pnpm test:boundaries` 通过。
- 故意写以下违规，各自被 lint 拒绝：读了 model 但没有 `observer` 的业务组件、给自定义组件传内联箭头函数、在 feature 里调用 `createContext`、ui 组件里 `useService`、没有 `memo` 的 ui 组件、引入 `useCallback`、超过 200 行的 `.tsx`、feature 里的 CSS 文件。
- `pnpm new:feature demo` 生成的视图不用修改就能通过 `pnpm lint`、`pnpm typecheck`、`pnpm test`。
- 开发模式和 `pnpm --filter @batonai/desktop build` 的产物里，组件样式正常生效；窗口行为与改造前一致。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`make check` 通过。

## 阶段 12：daemon 架构迁移

按 9.3、9.7 把 daemon 改成 `app → biz → platform → infra` 四层，补齐生命周期、目录和配置、trace、存储基建、子进程管理，以及面向 agent 的验证工具。契约和协议以 9.3.16 为准。

**前提和原则**

- **只迁移架构，不写业务**：第一期还没有业务模块，`biz/` 在本阶段只有一个用来验证存储链路的示例模块（12.8），之后删除或保留为模板。
- **先上检查，再搬代码**：每一步都同时启用对应的检查，搬完的部分立刻受约束，不会边搬边漂移。
- **每一步可以单独合入**：每一步结束时 `make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 都通过；Electron 开发模式（`pnpm dev`）、`dev:attach` 和打包产物都能连上 daemon，行为与迁移前一致。建议一步一个 PR。
- **不迁移旧数据**（2026-11-19 确认，第一期尚未对外发布）：旧的证书目录 `userData/daemon-tls*` 和日志 `userData/logs/daemon.log` 直接弃用，首次启动在 `~/.baton*` 下重新生成证书。主进程只信任握手拿到的指纹，换证书不影响连接。

**依赖关系**

```
12.1 文档 ─→ 12.2 检查 ─→ 12.3 目录分层 ─→ 12.4 platform 去业务
                                   │
                                   ├─→ 12.5 生命周期 ─→ 12.6 目录和配置 ─→ 12.8 存储基建
                                   │          │                 │
                                   │          │                 └─→ 12.10 验证工具 ─→ 12.11 引导
                                   │          └─→ 12.9 子进程
                                   └─→ 12.7 ID、时钟和 trace
```

12.7 和 12.9 可以与其他步骤并行；12.10 依赖 12.5、12.6（ready/fatal、`BATONAI_HOME`、日志文件）和 12.8（只读查库）。

**执行须知（给执行本阶段的模型）**

- **先读**：`AGENTS.md`；本文档 7.1–7.3（模块和 wire）、7.8–7.9（检查和第三方规则）、9.3（目标架构，重点 9.3.13 检查、9.3.14 错误传递、9.3.15 运行时异常、9.3.16 契约）、9.7（验证能力）和本阶段。以文档为准，不以本节之前的聊天记录或旧代码的写法为准。
- **一步一个分支和 PR**：分支名 `codex/daemon-12-<步骤号>-<简述>`，从最新的 `main` 切出；每个 PR 只做一个步骤，描述里列出改动、验收结果和偏离方案的地方。
- **每一步结束前必须跑通**：`make check`（含 `wire-check`、lint、arch-check、index-check、`go test -race`）、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；涉及 proto 时再跑 `pnpm gen:proto`、`pnpm breaking:proto`；涉及主进程时再跑 `pnpm dev` 手动确认连接，以及 `pnpm --filter @batonai/desktop build`。结果写进 PR 描述。
- **生成的代码不手改**：`wire_gen.go`、`shared/gen`、`packages/proto`、sqlc 输出、mock、AGENTS.md 的模块索引都用命令重新生成。
- **新增依赖**：只用本阶段“决策点”里列出的库；用执行时的最新稳定版，在 1.1 节的版本清单里记下版本；Go 依赖通过 `go get` 加到对应 module，工具类依赖用 `tool` 指令锁版本（与 wire、mockgen 一致）。
- **lint 的约束**：不能为了通过检查去调整规则、阈值或加抑制（12.3 列明的临时抑制除外）；需要时停下来问用户（AGENTS.md 的规定）。注意现有规则的影响：`forbidigo` 禁止在 `cmd/` 之外使用 `context.Background`、`os.Exit`、`log.*`、`fmt.Print*`，测试之外禁止 `time.Sleep`；`paralleltest` 要求测试调用 `t.Parallel()`，所以测试里不要用 `t.Setenv`，改为显式传入环境变量。
- **遇到以下情况停下来问用户**，不要自行决定：
  - 需要改变 9.3、9.7 里已确认的语义（层的职责、依赖方向、时间契约、退出码、fatal 的 `reason` 含义、错误传递规范）。
  - 需要新增一层、新增例外，或放宽某条依赖规则。
  - 需要引入“决策点”之外的依赖，或者决策点里的默认库不可用。
  - 可能导致用户数据丢失的操作（第一期不迁移旧数据，但 `~/.baton` 下的数据要保留）。
  - 检查失败，而修复它需要修改检查本身。
- **偏离方案时**：先在 PR 里说明原因；合入前把本文档对应的章节和第 14 节的决策记录改掉，保证文档和代码一致。
- **不确定的点**：本阶段所有已知的不确定点都列在“决策点和默认值”和“各步骤可能遇到的问题”里。表里有默认值的，按默认值执行并在 PR 里注明；表里写“先验证”的，先做最小验证（写一个小测试或脚本），把结论写进 PR 和文档，再继续。

**执行前已核实的事实**（2026-11-19 在 macOS arm64、Go 1.27.4 上用临时模块验证，版本为当时的最新版；执行时如果升级到新的主版本，要重新验证）

| 项目                                          | 结论                                                                                                                                                                                                                                            |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| goforj/wire 的构建标签                        | `wire gen` 支持 `-tags`，但只生成一份 `wire_gen.go`；按标签生成两份会让 `wire-check` 复杂化，所以仍按 D11：wire 图不区分构建标签                                                                                                                |
| `github.com/google/uuid` v1.6.0 的 `NewV7`    | 同一进程内单调递增：内部记录上一次的时间和序号，时间没有前进时序号加一（`version7.go` 的 `getV7Time`）。跨进程不保证单调                                                                                                                        |
| `github.com/gofrs/flock` v0.13.2              | macOS 上用 `flock`，由操作系统在进程结束时释放                                                                                                                                                                                                  |
| `modernc.org/sqlite` v1.62.0（SQLite 3.54.1） | 写入进程没有关闭就退出、留下 `-wal` 和 `-shm` 后，`mode=ro` 的连接能打开并读到全部数据；写连接打开时，只读连接能同时读到最新提交的数据；只读连接上的写入被拒绝；`VACUUM INTO` 在读写连接和只读连接上都能执行（batonlab 可以用只读连接生成快照） |
| `connectrpc.com/grpcreflect` v1.3.1           | 要求 `connectrpc.com/connect` ≥ v1.18.1，与仓库现用的 v1.21.1 兼容                                                                                                                                                                              |
| `gopkg.in/natefinch/lumberjack.v2` v2.2.1     | 可用                                                                                                                                                                                                                                            |

**决策点和默认值**（D1–D28 的取值 2026-11-19 已确认，先按此执行；D26 已核实 Go 与 macOS 的时钟语义）

| 编号 | 决策点                                                             | 默认值                                                                                                                                                                                     | 说明                                                                          |
| ---- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| D1   | Starting 的内部预算                                                | 25 秒                                                                                                                                                                                      | 小于 30 秒的 ready 契约                                                       |
| D2   | 退出总预算                                                         | 8 秒                                                                                                                                                                                       | 小于 10 秒的退出契约                                                          |
| D3   | 日志轮转                                                           | 单文件 10 MB，保留 5 个                                                                                                                                                                    | 库：`gopkg.in/natefinch/lumberjack.v2`；不合适时自己写一个简单的按大小轮转    |
| D4   | 迁移前的备份保留数量                                               | 最近 3 份                                                                                                                                                                                  |                                                                               |
| D5   | 数据目录文件锁的实现                                               | `github.com/gofrs/flock`                                                                                                                                                                   | 已核实                                                                        |
| D6   | UUIDv7 生成器                                                      | `github.com/google/uuid` 的 `NewV7`                                                                                                                                                        | 已核实：同一进程内单调递增                                                    |
| D7   | SQLite 驱动                                                        | `modernc.org/sqlite`                                                                                                                                                                       | 已核实读 WAL、只读连接和 `VACUUM INTO` 的行为（见上表）；与 Go 1.27 兼容      |
| D8   | sqlc                                                               | 用 `tool` 指令锁版本，engine 为 `sqlite`，开启 `emit_interface`                                                                                                                            | 先验证生成的代码只依赖 `database/sql` 的接口，能接受 `store.DBTX`             |
| D9   | OpenTelemetry                                                      | `go.opentelemetry.io/otel` 的 API 和 SDK；第一期不配置导出器，只用于生成和传递 trace，日志里带 ID                                                                                          |                                                                               |
| D10  | Connect 反射服务                                                   | `connectrpc.com/grpcreflect`                                                                                                                                                               | 只在 `dev` 构建标签下注册                                                     |
| D11  | dev 专用能力的接入方式                                             | 不在 wire 图里用构建标签区分；组合根调用一个函数（如 `devRoutes()`、`selectAgentProvider()`），该函数在 `//go:build dev` 的文件里有实际实现，在 `//go:build !dev` 的文件里返回空或正式实现 | 先验证 goforj/wire 对构建标签的支持；如果 wire 图本身需要按标签区分，停下来问 |
| D12  | golangci-lint 覆盖两种构建                                         | lint 同时用默认构建和 `--build-tags dev` 各跑一次                                                                                                                                          | 改 Makefile 的 `lint` 目标                                                    |
| D13  | 支持的平台                                                         | 只支持 macOS（2026-11-19 确认）；不要求 Windows、Linux 能编译，不写 Windows 相关代码                                                                                                       | 打包目前只有 `--mac --arm64`                                                  |
| D14  | 子进程的看护进程                                                   | 每个 daemon 一个看护进程，托管该 daemon 的全部子进程；通过 daemon 的隐藏子命令启动                                                                                                         |                                                                               |
| D15  | batonlab 的 socket 路径                                            | `~/.baton-dev/lab/lab.sock`；路径超过 100 字节时改用 `$TMPDIR/batonlab-<uid>.sock`                                                                                                         | macOS 的 Unix socket 路径上限是 104 字节                                      |
| D16  | 实例租约                                                           | 默认 2 小时；`batonctl renew` 续租；常驻实例不设租约                                                                                                                                       | `batonctl` 是短命令，不能自动续租                                             |
| D17  | 保留和清理的上限                                                   | 保留超过 24 小时，或者超过 20 个实例、5 GB 时，从最旧的开始删                                                                                                                              |                                                                               |
| D18  | lab.proto 的代码生成                                               | Go 代码生成到 `shared/gen`；不生成 TS                                                                                                                                                      | 需要调整 `buf.gen.yaml` 的范围                                                |
| D19  | 正式版的错误信息                                                   | 返回完整的错误链（不含密钥）                                                                                                                                                               | 见 9.3.14                                                                     |
| D20  | 第二个退出信号的退出码                                             | 1                                                                                                                                                                                          |                                                                               |
| D21  | 配置的优先级                                                       | 命令行参数 > 环境变量 > `daemon.json` > 代码默认值                                                                                                                                         | 同一项在多处出现时按此顺序取值，并在 `Debug` 日志里记下来源                   |
| D22  | 没有通过 ldflags 写入 channel（如 `go build`、`go test` 直接编译） | 视为 `dev`                                                                                                                                                                                 | 版本号同样回退为 `dev`；正式版只能由 `build-daemon-release` 产出              |
| D23  | `BATONAI_HOME` 的取值                                              | 转为绝对路径；不存在时以 0700 创建；存在但不是目录时 fatal `home_unavailable`                                                                                                              | 路径里有空格或非 ASCII 字符也要能用，测试覆盖                                 |
| D24  | 启动清单的默认顺序                                                 | `store` → `process` → `ticket` → `stream` → `native` → biz、app 模块的 Starter → `httpserver`                                                                                              | 退出时反序；新模块按依赖插入，`httpserver` 永远在最后                         |
| D25  | 看护进程的启动时机                                                 | `platform/process` 的 Starting 里启动一次，不按需启动                                                                                                                                      | 避免运行中 `bin/daemon` 被重新编译覆盖后，按路径重新执行到另一个版本          |
| D26  | 租约的计时                                                         | 用单调时钟                                                                                                                                                                                 | Go 1.27.4 在 Darwin 使用 mach_absolute_time，睡眠期间租约暂停，见 9.7         |
| D27  | 渲染进程和 trace                                                   | 渲染进程不消费 trace，错误处理保持不变（2026-11-19 确认）；trace 只在 daemon 内部流通，接口层（`app/server`、`app/ws`）为每个请求和连接记录访问日志                                        |                                                                               |
| D28  | 架构检查的范围                                                     | 新规则只作用于 `daemon/` 和 `devtools/`；`server/` 保持现有结构和规则                                                                                                                      | 第一期不开发 server                                                           |
| D29  | 禁止全局状态的检查                                                 | 在 12.2 为 daemon 和 devtools 启用 `gochecknoglobals`，排除项见 GO-GLOBAL；现有代码被拦下的地方在 12.3 改掉                                                                                | 新增 lint 规则属于“调整规则”，本条已经由用户确认，执行时不需要再问            |

**各步骤可能遇到的问题**

| 步骤  | 可能的问题                                                                                                                                                 | 处理                                                                                                                                                                                                                                      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12.2  | 现有 `go-imports.mjs` 用 `go list -json` 拼接输出，新增规则需要读取源文件（检查 `go` 语句、`connect.NewError`）；`go list` 不带构建标签时看不到 `dev` 文件 | 新规则用 `go/parser` 的方式由一个小 Go 程序或 `go list -json -tags dev` 输出文件列表再扫描；两种构建标签都要扫                                                                                                                            |
| 12.2  | `gen-index` 现在按文件名匹配契约，新路径多了一层                                                                                                           | 匹配 `internal/<层>/<模块>/<模块>.go`；`app`、`infra` 的包不进模块索引（它们没有契约），或者单独列一张“包索引”，按执行时的判断二选一并写进 PR                                                                                             |
| 12.3  | infra 包改为纯包后，原来通过 wire 注入的接口（`auth.Middleware`、`info.Service`、`tlscert.Store`）在调用方要改成直接调用；对应的 mock 不再需要             | 删除 `authtest/`、`infotest/`；调用方的测试改用真实实现或简单的替身函数                                                                                                                                                                   |
| 12.3  | 搬目录后 import 路径大量变化，`wire_gen.go` 需要重新生成                                                                                                   | `make wire`，再 `make wire-check`                                                                                                                                                                                                         |
| 12.4  | `Payload any` 失去编译期的类型检查，`app/ws` 可能漏掉某种载荷的转换                                                                                        | `app/ws` 对未知类型返回错误并记 `Error` 日志；加一个测试：所有 `PublishTo` 发出的载荷类型都有对应的转换                                                                                                                                   |
| 12.4  | `stream.proto` 增加字段需要同时更新 TS 生成代码，渲染进程的 daemon-stream 解析逻辑可能受影响                                                               | `pnpm gen:proto`；确认渲染进程忽略未知或空的 `payload`；`pnpm breaking:proto` 通过（新增字段不算破坏性变更）                                                                                                                              |
| 12.5  | `platform/stream` 的关闭（关 WebSocket）和 `platform/httpserver` 的 Shutdown 顺序：被接管（hijack）的 WebSocket 连接不受 `http.Server.Shutdown` 管理       | 启动清单里 stream 在 httpserver 之前，退出时 httpserver 先停止接收新请求，然后 stream 的 Stopping 主动关闭现有 WebSocket；用测试确认退出时没有遗留的连接处理 goroutine                                                                    |
| 12.5  | 编排器测试用 `testing/synctest` 时，bubble 里不能有真实的网络和文件 IO                                                                                     | 编排器的单元测试只用假的单元；真实的启停由 `TestDaemonLifecycle` 覆盖                                                                                                                                                                     |
| 12.5  | 主进程等待 ready 的超时和退出超时散落在代码里                                                                                                              | 抽成一处常量，注释指向 9.3.8；主进程的测试覆盖 fatal 行解析和退出码 `3`                                                                                                                                                                   |
| 12.6  | `pnpm dist` 通过 `pnpm -w build` 构建，会经过 turbo 的 `//#build:daemon`（dev 构建），可能把正式包打成 dev 版                                              | `dist` 改为先 `make build-daemon-release` 再 `electron-builder`，并确认 turbo 的 dev 构建不会在之后覆盖 `bin/daemon`（必要时 release 构建输出到单独路径，`electron-builder.yml` 的 `extraResources` 指向它）；turbo 的 `env` 加上 channel |
| 12.6  | `TestDaemonLifecycle` 和开发者本机都可能把数据写进真实的 `~/.baton-dev`                                                                                    | 所有测试都设置临时的 `BATONAI_HOME`；测试里没有设置时，daemon 的测试辅助函数直接失败                                                                                                                                                      |
| 12.6  | 已有开发者本机的 `~/.batonai-dev/tls` 和 `userData/daemon-tls*`                                                                                            | 不迁移，不删除（第一期不迁移旧数据）；PR 描述里提示可以手动删除                                                                                                                                                                           |
| 12.7  | OpenTelemetry 的全局 TracerProvider 是全局状态                                                                                                             | 只在 `cmd/daemon` 里设置一次；模块通过 ctx 取得 span，不读取全局变量                                                                                                                                                                      |
| 12.8  | modernc 的写连接和只读连接要分开配置；`database/sql` 的连接池可能复用连接导致 PRAGMA 不一致                                                                | 写连接池 `SetMaxOpenConns(1)`；每个连接打开时（DSN 参数或连接钩子）设置 PRAGMA；只读池使用 `mode=ro` 和 `query_only`                                                                                                                      |
| 12.8  | sqlc 不认识某些 SQLite 语法                                                                                                                                | 这类查询在 `platform/store/<模块>/` 里手写，配测试                                                                                                                                                                                        |
| 12.8  | GO-MIGRATE 需要对比 git 历史，在浅克隆或没有 `main` 的环境里拿不到基准                                                                                     | 对比 `git merge-base HEAD origin/main`；拿不到时检查失败并提示原因，不静默通过                                                                                                                                                            |
| 12.9  | macOS 上测试“daemon 被 SIGKILL 后子进程被结束”有时序问题                                                                                                   | 测试里轮询子进程是否存在（有上限的等待），不要用固定的 `sleep`                                                                                                                                                                            |
| 12.9  | 子进程 PID 复用导致误杀                                                                                                                                    | 清理前同时核对 PID、进程启动时间和可执行文件路径，任一不符就跳过并记 `Warn`                                                                                                                                                               |
| 12.10 | 测试里用 `t.TempDir()` 作为 batonlab 的 socket 目录，macOS 的临时路径很长，超过 Unix socket 的上限                                                         | 测试用 `os.MkdirTemp("", "bl")` 得到短路径，并在测试结束时删除                                                                                                                                                                            |
| 12.10 | batonlab 和 `batonctl` 版本不一致（不同 worktree 编译出不同版本）                                                                                          | 每次调用先比对版本；不一致时 `batonctl` 报错并提示 `batonctl lab restart`；不自动重启正在管理实例的 batonlab                                                                                                                              |
| 12.10 | 多个 worktree 同时想用常驻实例 `dev`                                                                                                                       | `dev` 这个 ID 只有一个；其他 worktree 用临时实例。`batonctl up --id dev` 遇到已存在时报错并说明是哪个 daemon 二进制在运行                                                                                                                 |
| 全程  | `main` 在迁移期间继续前进，其他会话也可能修改本文档（例如新增 7.x 节导致编号冲突）                                                                         | 每一步开始前从最新的 `main` 切分支；合入前 rebase；本文档冲突时保留双方内容并重新编号，在 PR 里说明                                                                                                                                       |
| 全程  | 仓库没有 CI，所有验证都在本机执行                                                                                                                          | PR 描述里贴出每条验证命令的结果；不能执行的验证（如没有权限推送、打包）如实写明                                                                                                                                                           |
| 全程  | 测试或手动验证时误用真实数据目录                                                                                                                           | 所有测试、`batonctl` 的临时实例都用临时 `BATONAI_HOME`；不要删除或改写 `~/.baton`、`~/.baton-dev` 里已有的内容                                                                                                                            |
| 全程  | `go test -race` 在 modernc 上明显变慢                                                                                                                      | 给相关测试设置合理的 `-timeout`，不跳过 race 检测                                                                                                                                                                                         |
| 12.3  | `auth` 中间件改为纯包后，日志可能带上 `Authorization` 请求头                                                                                               | 加测试：鉴权失败和成功时，日志里都没有 token                                                                                                                                                                                              |
| 12.6  | attach 模式的环境变量改为 `BATONAI_DAEMON_CONNECTION` 后，`scripts/dev-daemon.mjs`、主进程的 attach 逻辑和测试要同时改                                     | 在同一个 PR 里改完，`pnpm dev:attach` 手动验证                                                                                                                                                                                            |
| 12.7  | 访问日志写得太多（如高频的推送确认）影响日志体积                                                                                                           | 访问日志只记 Connect 请求和 WebSocket 连接的建立、关闭；推送帧不逐条记录，需要时用 `Debug` 级别                                                                                                                                           |
| 12.10 | 证书只是服务端证书、不是 CA，OpenSSL 系的工具（如 curl）可能不接受它作为根证书                                                                             | `batonctl` 用 Go 实现、按指纹校验；`connection.json` 同时给出 `certSha256`，文档注明 curl 需要 `--pinnedpubkey`（先验证可行）                                                                                                             |

**12.1 文档**

- 内容：本文档的 9.3、9.7、9.3.16、第 13、14 节和本阶段。
- 验收：评审通过并合入。

**12.2 依赖检查先行**

- 改动：
  - `scripts/arch/go-imports.mjs` 识别 `internal/<层>/`，实现 GO-LAYER-01～06、GO-MODEL-01/02、GO-DIR-01/02、GO-COMMON；`go` 语句的检查（GO-LAYER-06）用 `go list` 加 AST 扫描。
  - `scripts/arch/fixtures/` 为每条规则加 `bad`、`good` 样例，接入 `pnpm test:boundaries`。
  - 报错沿用 7.8 的格式：规则编号、位置、问题、修复方法、文档章节。
  - `gen-index` 支持 `internal/<层>/<模块>/<模块>.go`，模块名显示为 `daemon/<层>/<模块>`。
- 验收：样例测试全部按预期报错或通过；对现有代码不产生误报（旧路径不在新规则范围内）。

**12.3 目录分层**

- 改动（只搬代码和改 import，不改行为）：

  | 现在                                       | 迁移后                                                                                                                         |
  | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
  | `internal/config/`                         | `internal/infra/config/`                                                                                                       |
  | `internal/auth/`、`authimpl/`、`authtest/` | `internal/infra/auth/`（改为纯包：中间件构造函数，直接引用）                                                                   |
  | `internal/info/`、`infoimpl/`、`infotest/` | `internal/infra/info/`（纯包）                                                                                                 |
  | `internal/tlscert/`、`tlscertimpl/`        | `internal/infra/tlscert/`（纯包）                                                                                              |
  | `internal/ticket/`、`ticketimpl/`          | `internal/platform/ticket/`、`ticketimpl/`，补 `tickettest/`                                                                   |
  | `internal/stream/`、`streamimpl/`          | `internal/platform/stream/`、`streamimpl/`，补 `streamtest/`                                                                   |
  | `internal/native/`、`nativeimpl/`          | `internal/platform/native/`、`nativeimpl/`，补 `nativetest/`                                                                   |
  | `internal/rpc/handler.go`                  | `internal/app/system/`（`GetInfo`、`IssueStreamTicket`）                                                                       |
  | `internal/rpc/stream.go`                   | `internal/app/ws/`                                                                                                             |
  | `internal/httpserver/server.go`            | 路由、CORS、中间件 → `internal/app/server/`；`http.Server` 的构造暂时一起放在 `app/server`，12.5 再拆到 `platform/httpserver/` |
  - infra 的包改为纯包后，`ProviderSet` 和 `var _` 断言随之调整；`wire.go`、`wire_gen.go` 重新生成；AGENTS.md 的模块索引重新生成。
- 验收：GO-LAYER、GO-DIR 对新路径全部生效且无报错；`TestDaemonLifecycle` 通过；Electron 连接行为不变。
- 风险：`stream` 的契约里还有 `Handler` 和 native 类型，会触发 GO-LAYER 报错。处理：12.3 中给这两处加带理由的临时抑制（`LINT-01` 要求写明规则和原因），12.4 删除。

**12.4 platform 去业务**

- 改动：
  - `stream.Hub` 改为 9.3.16 的 `Publish(topic, payload)`、`PublishTo(audience, payload)`，payload 对 Hub 不透明；删除 `PublishNative`、`Frame.Native`。
  - `NativeRequest`、`Notification`、`Badge`、`Tray`、`NativeResult` 移进 `platform/native`；`native.Requester` 改为经 `PublishTo(Main, …)` 发出。
  - `stream.Handler` 契约删除，`app/ws` 直接实现 `http.Handler` 和自己的 `Shutdown`，并负责把 `native.Request` 转换为 `ServerFrame.native_request`。
  - `proto/batonai/daemon/v1/stream.proto` 的 `Event` 增加可选的 `payload`（bytes）字段；运行 `pnpm gen:proto`、`pnpm breaking:proto`。
  - 删除 12.3 的临时抑制。
- 验收：现有 stream、native、主进程 daemon-channel 的测试通过；手动或测试验证系统通知仍能由 daemon 触发。

**12.5 生命周期**

- 改动：
  - 新增 `infra/lifecycle`（接口、`ErrStop`、编排器）和 `infra/safego`。
  - 新增 `platform/httpserver`：Starting 加载证书并监听、Running 执行 Serve、Stopping 进入停止状态（新请求返回 503）再 Shutdown；`Addr()` 返回实际端口。`app/server` 只组装 `http.Handler`。
  - `app/ws` 的退出逻辑改为由 `platform/stream` 的 Stopping 关闭连接。
  - 新增 `app/bootstrap`；`cmd/daemon/wire.go` 提供有序的单元清单（`platform/httpserver` 在最后）和路由清单。
  - `cmd/daemon/main.go` 按 9.3.18 的新流程重写；新增 `shared/handshake`（ready、fatal 和 `reason`），daemon 和测试共用。
  - 退出码 `3` 和 fatal 行；全局退出预算（小于 10 秒，具体数值在这一步定）。
  - 主进程：ready 超时 30 秒、退出超时 10 秒（同一处常量）；解析 fatal 行并按 `reason` 提示；退出码 `3` 不自动重启。
- 验收：编排器的单元测试用 `testing/synctest` 覆盖 Starting 中途失败（只反序停止已完成的单元）、Running 提前返回或 panic、`ErrStop`、Stopping 超出预算（打印未结束的单元）、第二个退出信号；`TestDaemonLifecycle` 覆盖 ready、stdin EOF、SIGTERM、fatal。

**12.6 目录和配置**

- 改动：
  - `shared/buildinfo` 增加 `Channel`；Makefile 拆出 `build-daemon`（`dev` 标签、`Channel=dev`）和 `build-daemon-release`（`Channel=release`）；`apps/desktop` 的 `dist` 使用 release 构建。
  - 新增 `infra/home`：`~/.baton` / `~/.baton-dev`、`BATONAI_HOME`、子目录和权限、数据目录锁（`cmd/daemon` 在 `initApp` 之前获取）。
  - `infra/config` 读取 `daemon.json`，合成 `Values`；去掉 `--tls-dir`，证书放在 `<home>/tls`。
  - daemon 自己写 `<home>/logs/`（JSON Lines、按大小轮转），stderr 只保留日志初始化之前的错误。
  - 主进程：去掉 `tlsDir`、`logPath`，不再传 `--tls-dir`、不再转存 stderr；启动 daemon 时删掉 `BATONAI_HOME`；4.5 节“存储位置”一行同步修订。
  - `scripts/dev-daemon.mjs` 改用 `~/.baton-dev`（12.10 再并入 batonctl）。
- 验收：两个不同 `BATONAI_HOME` 的 daemon 并行运行；同一个 home 第二个 daemon 以 `home_locked` 退出（退出码 2）；正式构建和开发构建使用不同的根目录；`pnpm dist` 的产物能启动并连接。

**12.7 ID、时钟和 trace**

- 改动：`infra/idgen`（UUIDv7）、`infra/clock`、`infra/trace`（OpenTelemetry、`traceparent`、slog 处理器）；`app/server` 增加 Connect 拦截器（trace、请求 ID、panic 恢复、错误日志）；`app/common/errmap`（错误到 Connect 错误码的唯一映射，error details 带 `reason` 和 `trace_id`）；golangci-lint 的 `errcheck` 打开 `check-blank`、`check-type-assertions`，修掉由此暴露的问题；现有 hub、ticket 的 `now` 改为注入 `clock.Clock`；GO-TIME、GO-ERR 检查。`app/server` 的拦截器写访问日志（D27）；渲染进程不改。
- 验收：每个请求都有一条带 `trace_id` 的访问日志；带 `traceparent` 的请求在日志里能按 `trace_id` 找到全部相关行；不带时自动生成；请求 panic 只让这次请求失败；一个返回 `NotFound` 的测试接口，客户端拿到的错误同时有错误码、完整的错误链、`reason` 和 `trace_id`。

**12.8 存储基建**

- 改动：
  - `infra/store/sqlite`（modernc，写连接和只读连接的 PRAGMA）、`infra/store/migrate`（嵌入的迁移、版本表、库比代码新的检测）。
  - `platform/store`：单写多读、事务放在 ctx、`AfterCommit`、`TxRunner` 小契约；Starting 中迁移前 `VACUUM INTO` 备份、执行迁移；Stopping 时 checkpoint；fatal 的 `db_newer_than_app`、`db_corrupted`、`migration_failed`。
  - sqlc：`sqlc.yaml` 按模块输出到 `platform/store/<模块>/`，生成代码提交仓库，生成检查并入 `make check`（与 `wire-check` 同类）；GO-MIGRATE 检查。
  - 示例：一张示例表、一个示例 biz 模块（契约 + impl + 测试），走通 app → biz → platform/store 和提交后通知。
- 验收：在事务外写入会报错；回滚时不发通知；用更高版本的库启动得到 `db_newer_than_app`；修改已提交的迁移文件被检查拦下；biz 的测试使用临时数据库文件。

**12.9 子进程**

- 改动：`infra/proc`（进程组、信号）、`platform/process`（看护进程、身份持久化、Starting 时清理残留、Stopping 时先 SIGTERM 后 SIGKILL）；forbidigo 限制 `os/exec` 只能在 `platform/process` 和 `infra/proc` 中使用（GO-EXEC）。
- 验收：测试中启动一个会派生子进程的脚本，然后对 daemon 发 SIGKILL，确认整个进程组被结束；重启后残留被清理；伪造一个 PID 被复用的身份记录，确认不会误杀。

**12.10 验证工具**

- 改动：
  - `devtools/` module 加入 `go.work`；启动库（单个实例：启动、等待 ready/fatal、停止、收集退出结果）；`TestDaemonLifecycle` 改为使用启动库。
  - `proto/batonai/lab/v1/lab.proto`；batonlab（单实例锁、Unix socket、租约、持有 stdin、以主进程身份记录原生能力指令、`connection.json`、只读查库、证据文件、快照、保留和清理）。
  - `batonctl`（9.3.16 的命令，JSON 输出，自动拉起 batonlab）。
  - `dev` 构建标签下：Connect 反射服务、脚本化 agent provider 的骨架（agent provider 契约在业务实现时才定，这里先放一个最小的脚本化能力用于验证机制）。
  - `dev:daemon` 改为 `batonctl up --id dev --home ~/.baton-dev`；`dev:attach` 改为读取 `BATONAI_DAEMON_CONNECTION`；去掉固定 token。
- 验收：`batonctl up` → `methods` → `call GetInfo` → `watch` → `logs --trace` → `db` → `evidence ls` → `down` 全部跑通；两个实例并行；杀掉 batonlab 后 daemon 跟着退出，batonlab 重启后标记为异常并保留目录；租约到期自动回收；正式构建不包含反射服务（`methods` 返回明确的错误）。

**12.11 引导**

- 改动：AGENTS.md 改写 daemon 的规则（见下）和“怎么验证 daemon”；Go 模块脚手架 `make new-module LAYER=<biz|platform> NAME=<名称>`（生成契约、impl、`ProviderSet`、`var _` 断言、`go:generate` mock，并在组合根登记）；以 12.8 的示例模块作为“照它写”的标准模块。
- 验收：脚手架生成的模块不修改就能通过全部检查；按 AGENTS.md 的说明，一个新的 agent 会话能独立完成一次 daemon 验证。

**AGENTS.md 的 daemon 规则**（迁移后替换现有 Go 部分中与 daemon 相关的几条）

- daemon 分 `app → biz → platform → infra` 四层，只能按 9.3.2 的方向依赖；biz 模块之间、app 的包之间不互相引用。
- app 只做协议转换和组合编排，不出现针对业务数据的判断；业务规则只在 biz；只有 platform 有常驻能力。
- proto 只在 app；行结构只在 `platform/store/<模块>/` 和使用它的 biz impl。
- 不直接调用 `time.Now()`、不直接生成 ID；goroutine 只经 `safego`；子进程只经 `platform/process`。
- 错误不能吞掉也不能模糊化：往上返回时用 `%w` 补充上下文；明确处理的分支必须记下原因或写进状态；Connect 错误码只在 `app/common/errmap` 生成（9.3.14）。
- 验证 daemon：`batonctl up` → `call` / `watch` → `logs --trace`、`db` → `evidence` → `down`。

**整体验收**

- `pnpm test:boundaries` 和 Go 架构检查的样例覆盖 9.3.13 的每条规则；故意写以下违规，各自被拒绝：biz 引入 `shared/gen`；app 引入 `platform/store` 的查询接口；两个 biz 模块互相引用；biz 里写 `go` 语句；修改已提交的迁移文件；在 `platform/process` 之外使用 `os/exec`。
- Electron 开发模式、`dev:attach`、打包产物都能连接 daemon，系统通知正常。
- 用 `batonctl` 完成一次完整的验证流程，并行两个实例互不干扰。

**不在本阶段**

- 具体的业务模块（对话、任务、agent 执行）和真实的 agent provider。
- 渲染层、主进程接入 trace；trace 的导出。
- 请求录制和回放；上云。
- 向量索引。

## 阶段 13：返回体和业务状态码

按 3.1、3.2、3.3 把现有接口改成统一的返回体，建立业务状态码的定义、码表和检查。只改基建和现有的三个接口，不写业务。

**前提和原则**

- 规则以 3.1、3.2 为准，做法以 3.3 为准。3.3 里标“默认”的地方和函数签名可以调整，调整后把 3.3 改成实际的做法。
- 一个分支、一个 PR：分支 `codex/response-envelope-impl`，从最新的 `main` 切出；按下面的步骤分提交，每个提交都能通过检查。
- 行为的变化只有三处：响应多了一层返回体；业务失败从 Connect 错误变成 HTTP 200 加非 `0` 的 `code`；开发时的 JSON 字段名从驼峰变成 proto 里的写法。其余行为不变。

**依赖关系**

```
13.1 errs 和码表 ─→ 13.2 proto 和 Go 端 ─→ 13.3 前端和主进程 ─→ 13.4 文档和索引
```

**执行须知（给执行本阶段的模型）**

- **先读**：`AGENTS.md`；本文档 3.1–3.3、4.4“错误帧和关闭码”、7.10（前端分层）、9.3.13（检查）、9.3.14（错误传递）、9.7（验证能力）和本阶段。阶段 12 的“执行须知”里关于生成代码、lint 约束、测试写法的几条同样适用。
- **每个提交结束前必须跑通**：`make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；改了 proto 再跑 `pnpm gen:proto`、`pnpm breaking:proto`；改了主进程再跑 `pnpm --filter @batonai/desktop build`。结果写进 PR 描述，不能执行的如实写明。
- **用 batonctl 验证**：`make build-daemon build-devtools` 后按 9.7 起一个隔离实例，走一遍“整体验收”里的命令。
- **不新增依赖**。需要新依赖时停下来问。
- **遇到以下情况停下来问用户**，不要自行决定：
  - 需要改变 3.1、3.2 里已确认的规则（返回体的四个字段、业务失败返回 HTTP 200、六位三段的编号、返回体里不带错误详情、`LabService` 不套）。
  - 需要调整 lint 规则、阈值或添加抑制（AGENTS.md 的规定）。
  - 需要放宽架构检查，或者让 `connect.NewError` 出现在 `app/common/errmap` 之外。
  - 决策点里写“停下来问”的情况。
- **偏离方案时**：在 PR 里说明原因，同一个 PR 里把 3.3 和第 14 节改成实际的做法。

**执行前已核实的事实**（2026-11-20）

| 项目                            | 结论                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| connect-go v1.21.1 的 JSON 编码 | 自带的编码器用 `protojson.MarshalOptions{}`，没有输出零值的开关；`connect.WithCodec` 注册同名（`json`、`json; charset=utf-8`）的编码器可以覆盖它                                                  |
| connect-go 的 `AnyResponse`     | 带未导出的方法，拦截器不能自己构造带类型的响应，所以返回体只能在 handler 里生成                                                                                                                   |
| connect-go 解请求体的时机       | 在拦截器之前；请求体解不开时拦截器不会被调用，这类失败没有访问日志里的 `trace_id`                                                                                                                 |
| connect-es 2.3.0 的拦截器       | 拦截器里抛出的错误会被 `ConnectError.from` 再包一层（原错误在 `cause` 里），所以拆包不放在拦截器里                                                                                                |
| connect-es 对 HTTP 状态码的换算 | 401 → `unauthenticated`，403 → `permission_denied`，404 → `unimplemented`，429、502、503、504 → `unavailable`，400 → `internal`，其余 → `unknown`                                                 |
| `gochecknoglobals` 的排除项     | `.golangci.yml` 已放行名字匹配 `Err[A-Z]…` 的包级变量，`errs.New` 定义的哨兵错误不需要新的排除项                                                                                                  |
| `pnpm breaking:proto`           | 只检查 `batonai/server/v1`，对比 `HEAD`（可用环境变量 `PROTO_BASE` 换基准）；不在 lefthook 的提交检查里                                                                                           |
| 现有三个响应的使用方            | Go：`app/system`、`server/internal/rpc`、`daemon/cmd/daemon/main_test.go`、`devtools`（`daemonapi`、`batonctl` 的测试）；TS：`daemon-transport`、`daemon-info-data`、主进程的 `attach-manager.ts` |
| 错误帧的使用方                  | 渲染进程的 `daemon-stream` 和主进程的 `daemon-channel` 都不读 `StreamError` 的内容                                                                                                                |

**决策点和默认值**

| 编号 | 决策点                                         | 默认值                                                                                                                        | 说明                                                                                             |
| ---- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| D1   | 响应 JSON 的字段名                             | proto 里的写法（`UseProtoNames`）                                                                                             | 3.1 的例子就是这种写法；请求两种都接受                                                           |
| D2   | `reply.Of` 的泛型签名编译不过或推断不出类型    | 改成调用处显式写类型参数，或拆成成功、失败两个函数                                                                            | 不变的是：handler 只通过这一个包生成响应                                                         |
| D3   | 原始 error 怎么从 handler 传到拦截器           | 拦截器在 ctx 里放一个指针，`reply.Of` 往里写                                                                                  | 只在一次请求内使用，不是全局状态                                                                 |
| D4   | `errs.New` 怎么得到 `source`                   | `runtime.Caller` 取定义处的文件路径，截成仓库内的包路径；取不到时为空字符串                                                   | 日志里 `source` 为空不算错误                                                                     |
| D5   | 网络不通时 connect-es 给出的错误码             | 先验证：写一个 `fetch` 抛 `TypeError` 的测试，看得到的 `ConnectError` 的 `code`，把它归到 `100008`，结论写进 3.3 的对应关系表 |                                                                                                  |
| D6   | 拆过包的客户端类型写不出来，或明显拖慢类型检查 | `createClient` 保持返回 Connect 客户端，另提供一个 `unwrap(调用结果)` 的辅助函数，由 data-service 的 `impl` 调用              | 不变的是：data-service 的契约和 feature 看不到返回体，失败都是 `DaemonRequestError`              |
| D7   | TS 常量和码表文档的位置                        | `packages/infra/src/daemon-transport/status-codes.interface.ts`、`docs/status-codes.md`                                       | 都是生成的文件，提交仓库；Biome 对生成文件报格式问题时，让生成器输出符合格式的内容，不加忽略规则 |
| D8   | 码表检查并入哪些命令                           | `make lint`（加 `codes-check` 目标）和 `pnpm lint`（在 `gen-index --check` 后面加一条）                                       |                                                                                                  |
| D9   | server 的 `trace_id`                           | 拦截器读 `traceparent`，没有就生成 32 位十六进制随机数                                                                        | server 不引入 OpenTelemetry；随机数用 `crypto/rand`，读取失败时这次请求按内部错误处理            |
| D10  | 错误帧的 `code`                                | 四类都用 `100002`                                                                                                             | 前端不读错误帧的内容                                                                             |
| D11  | `batonctl` 自己的错误的输出                    | `{"msg", "connect_code"}`，不带 `code`                                                                                        | 只有来自 daemon 的失败才有业务状态码                                                             |
| D12  | `daemon-status` 界面上的错误文字               | `<message>（code <code>，trace <traceId>）`                                                                                   | 先读 `design.md` 里关于反馈和文案的章节，有不同要求时以 `design.md` 为准                         |
| D13  | 示例模块怎么用 `errs`                          | `example.ErrNotFound` 改用 `errs.New(299001, …)`；`exampleimpl` 里抛出时写 `example.ErrNotFound.With("id", id)`               | 示例模块是“照它写”的标准模块                                                                     |
| D14  | 现有的错误信息里包含 token 时的处理            | 保持现在的做法：返回前把 token 换成 `[redacted]`，日志里同样处理                                                              | 现有测试（`auth_log_test.go`、拦截器的测试）继续覆盖                                             |
| D15  | `make new-module` 的模板                       | 不改                                                                                                                          | 模板不生成哨兵错误                                                                               |

**各步骤可能遇到的问题**

| 步骤 | 可能的问题                                                        | 处理                                                                                                             |
| ---- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 13.1 | `With` 返回副本后，`errors.Is(err, ErrX)` 不成立                  | `*Error` 实现 `Is`，按 `code` 比较；加测试覆盖“直接返回”“`%w` 包装”“`With` 后再包装”三种写法                     |
| 13.1 | 扫描程序漏掉换了别名的 import（如 `e "…/shared/errs"`）           | 按 import 路径识别，不按包名；加一个带别名的样例测试                                                             |
| 13.1 | `shared/errs` 被 daemon 的架构检查拦下                            | `shared` 是独立的 module，各层本来就可以引用（和 `shared/logging` 一样）；如果检查报错，说明规则写错了，停下来问 |
| 13.2 | 输出零值后，现有测试里对 JSON 的精确比较失败                      | 按新的输出改测试的期望值，不要为了通过测试去掉输出零值                                                           |
| 13.2 | `IssueStreamTicket` 要在响应头里设 `Cache-Control: no-store`      | `reply.Of` 返回的是 `*connect.Response`，handler 拿到后照常设置响应头                                            |
| 13.2 | 改 proto 后 `shared/gen`、`packages/proto` 的生成代码变化大       | 只用 `pnpm gen:proto` 生成，不手改；Go 和 TS 的使用方在同一个提交里改完，保证每个提交都能编译                    |
| 13.2 | `platform/stream` 的 mock 过期                                    | `make mock` 重新生成                                                                                             |
| 13.2 | `batonctl` 的测试依赖旧的输出格式                                 | 按 3.3“devtools”改测试；`calls.jsonl` 的记录格式一起改                                                           |
| 13.3 | `issueStreamTicket` 和 `daemon-stream` 的测试用二进制编码伪造响应 | 测试里的假响应改成带返回体的消息                                                                                 |
| 13.3 | 主进程不能引用 `packages/infra`                                   | `attach-manager.ts` 里自己判断 `code` 和读取 `data.info.version`，不引入新的依赖                                 |
| 全程 | `main` 在实施期间前进                                             | 合入前 rebase；本文档冲突时保留双方内容，在 PR 里说明                                                            |
| 全程 | 仓库没有 CI                                                       | PR 描述里贴出每条验证命令的结果                                                                                  |

**13.1 `shared/errs` 和码表**

- 改动：
  - 新增 `shared/errs`（3.3 的 API、通用段的八个哨兵错误、`prefixes.json`）和它的测试。
  - `sqlite.ErrBusy`、`example.ErrNotFound` 改用 `errs.New`；`exampleimpl` 按 D13 抛出。
  - 新增 `scripts/gen-codes.mjs`、`scripts/codes/main.go`，生成 `docs/status-codes.md` 和 `packages/infra/src/daemon-transport/status-codes.interface.ts`；`Makefile` 加 `gen-codes`、`codes-check`，并入 `make lint` 和 `pnpm lint`。
  - 这一步 `errmap` 先不动：它按 `errors.Is` 匹配，换成 `errs.New` 后仍然有效。
- 验收：`make gen-codes` 生成的码表有十行；故意把两个错误写成同一个 `code`、同一个 `reason`、把会话段的码定义在示例模块里、手改生成的文件，`make codes-check` 各自失败（写成脚本的测试，不留在代码里）；`errs` 的测试覆盖 `Is`、`Find`、`With` 记下的位置和键值。

**13.2 proto 和 Go 端**

- 改动：
  - proto：三个响应按 3.3 改；`StreamError` 改成 `code`、`msg`；`pnpm gen:proto`。
  - 新增 `shared/envelope`（`Fill`、JSON 编码器、响应结构的测试）。
  - daemon：新增 `app/common/reply`；`errmap` 改成 `Classify` 和 `Protocol`；`app/server` 的拦截器按 3.3 改，注册 JSON 编码器，CORS 暴露 `X-Trace-Id`；`app/system` 的两个 handler 改用 `reply.Of`。
  - stream：`platform/stream` 的 `Frame.Error`、`ReportError` 按 3.3 改，`streamimpl`、`app/ws`、mock 跟着改。
  - server：`server/internal/rpc` 加拦截器和辅助函数，`GetInfo` 返回返回体。
  - devtools：`daemonapi` 和 `batonctl` 按 3.3“devtools”改。
  - 测试：`daemon/cmd/daemon/main_test.go`、`batonctl` 的测试、`errmap` 和拦截器的测试按新行为改。
- 验收：
  - `shared/envelope` 的测试通过；故意给某个响应多加一个字段，测试失败。
  - 拦截器的测试：handler 返回包装过的 `example.ErrNotFound` 时，HTTP 200，返回体 `code` 为 `299001`、`data` 为 `null`、`trace_id` 非空，访问日志是 `Warn`，带 `reason`、`source`、`at`；返回没有业务状态码的错误时 `code` 为 `100001`，日志是 `Error`；handler panic 时是 Connect 的 `internal` 错误，没有返回体，响应头带 `X-Trace-Id`；错误信息里的 token 被替换。
  - JSON 请求 `GetInfo` 的响应里有 `"code":0`、`"msg":"ok"`、`"trace_id"`、`data.info.started_at`。
  - 不带 token 的请求仍然是 401 加纯文本；不存在的方法仍然是 404。
  - `pnpm breaking:proto` 在提交前报 server 包不兼容，提交后通过，两次输出写进 PR。

**13.3 前端和主进程**

- 改动：
  - `packages/infra`：`DaemonRequestError`、拆过包的客户端、Connect 错误到通用段的对应关系；`issueStreamTicket` 跟着改；从 `index.ts` 导出 `DaemonRequestError` 和 `StatusCode`。
  - `packages/data-service`：`daemon-info-data` 按 3.3 改（契约里的 `DaemonInfoDataError` 只表示 `invalid-response`）。
  - `packages/features/daemon-status`：错误文字按 D12。
  - 主进程：`attach-manager.ts` 按新的返回体读版本号，`code` 非 `0` 时按连接失败处理。
  - 这些包的测试按新行为改；D5 的验证测试留在 `daemon-transport` 的测试里。
- 验收：
  - `daemon-transport` 的测试：`code` 为 `0` 时拿到 `data`；`code` 非 `0` 时抛出 `DaemonRequestError`，`code`、`message`、`traceId` 都对；HTTP 401、403、404、503 和 `fetch` 失败分别得到 `100003`、`100004`、`100005`、`100008`、`100008`；调用方中止请求时得到 `100007`。
  - `pnpm dev` 能连上 daemon，状态面板显示版本号；`pnpm dev:attach` 能连上已有的 daemon。
  - `pnpm test:boundaries` 通过：feature 没有引用 `@batonai/proto`。

**13.4 文档和索引**

- 改动：
  - AGENTS.md：核对“接口返回体”“业务状态码”“daemon 错误”三条和代码一致；补一句“新增业务状态码后运行 `make gen-codes`”；`make gen-index` 更新模块索引。
  - 本文档：3.3 改成实际的做法（签名、D5 的结论、偏离的地方）；1.1 的版本清单没有变化就不动；第 14 节加一条实施记录。
  - `docs/status-codes.md` 是生成的，不手改。
- 验收：`make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 全部通过。

**整体验收**

- 起一个隔离实例走通：`batonctl up` → `call <id> GetInfo`（stdout 的 `result` 里是 `code: 0` 的返回体）→ `logs <id> --trace <trace_id>`（能找到这次请求的访问日志）→ `watch <id> <topic>` 能建立连接（票据从 `data.ticket` 取到）→ `down`。
- `batonctl call <id> NoSuchMethod` 的 stderr 是 `{"code":100005,…}`，退出码 `1`。
- Electron 开发模式、`dev:attach` 都能连接 daemon。
- 全仓库检查旧实现的残留。Connect 错误详情的 reason 和结构化详情解析已移除，data-service 的请求失败沿用 `DaemonRequestError`。

**不在本阶段**

- 会话（`201`）和 agent（`202`）的业务状态码，以及 9.3.21 的任何内容。
- 文件路由（3.1“不走 Connect 的 HTTP 路由”）：现在还没有这类路由，随会话迁移实现。
- 资源上的运行失败 `{code, msg}`：随会话迁移实现。
- server 的架构检查、鉴权和账号。

## 阶段 14：全局词汇表

按 9.8 把现有代码改成统一的词和写法，并让 `platform/agent` 按 9.8 的字段定义条目。只改名字、键和条目的结构，不写业务。

**前提和原则**

- 词和规则以 9.8 为准。本阶段里标“默认”的做法和函数签名可以调整，调整后把 9.8 和本阶段改成实际的做法。
- 一个分支、一个 PR：分支 `codex/global-vocabulary-impl`，从最新的 `main` 切出；按下面的步骤分提交，每个提交都能通过检查。
- 14.2 增加条目内容。14.1 的原生标识映射和 14.3 的身份文件时间格式按实施记录处理，其余改动聚焦词汇和协议键。
- 改名要改干净：旧的词不留别名、不做兼容读取。项目还没有发布，本机的旧文件按“各步骤可能遇到的问题”处理。

**依赖关系**

```
14.1 agent 改名 ─→ 14.2 条目结构
14.3 daemon 的其他改名 ─→ 14.4 devtools ─→ 14.5 前端和主进程
以上都完成 ─→ 14.6 模块文档和索引
```

按 14.1 至 14.6 的顺序提交。

**执行须知（给执行本阶段的模型）**

- **先读**：`AGENTS.md`；本文档 9.8（全文）、3.1–3.3、4.4、7.10、9.3.13、9.3.16 里 `platform/agent` 和握手、配置的部分、9.7 和本阶段。阶段 12、13 的“执行须知”里关于生成代码、lint 约束、测试写法的几条同样适用。
- **每个提交结束前必须跑通**：`make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；改了 proto 再跑 `pnpm gen:proto`、`pnpm breaking:proto`；改了接口的 mock 再跑 `make mock`；改了业务状态码再跑 `make gen-codes`；改了 `packages/ui` 再跑 `pnpm test:browser`；改了主进程再跑 `pnpm --filter @batonai/desktop build`。结果写进 PR 描述，不能执行的如实写明。
- **用 batonctl 验证**：`make build-daemon build-devtools` 后按 9.7 起一个隔离实例，走一遍“整体验收”里的命令。
- **改名先全仓库搜索**：每改一个词，用搜索确认 Go、TS、proto、脚本、测试、文档里的旧写法都改了。文档里描述这些名字的地方（9.3.16 的契约草案和场景文件、9.7 的命令输出、握手和 `daemon.json` 的例子）在 14.6 一起改。
- **不新增依赖**。需要新依赖时停下来问。
- **遇到以下情况停下来问用户**，不要自行决定：
  - 需要改变 9.8 里已确认的词或规则，或者发现两个已确认的词互相冲突。
  - 发现 9.8 没有覆盖、又会出现在协议、数据库、日志或跨进程文件里的新词。
  - 需要调整 lint 规则、阈值或添加抑制，或者放宽架构检查。
  - 决策点里写“停下来问”的情况。
- **偏离方案时**：在 PR 里说明原因，同一个 PR 里把 9.8、本阶段和第 14 节改成实际的做法。

**执行前已核实的事实**（2026-11-20，阶段 13 合入之后的 `main`）

| 项目                       | 结论                                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform/agent` 的使用方  | 只有 `agentimpl`（含三个 adapter）、`agenttest` 的 mock、`daemon/cmd/daemon` 的 `dev_enabled.go`、`dev_disabled.go` 和它们的测试。没有 biz、app 使用它，改契约不会波及别的模块                                            |
| 条目现在的定义             | `agent.Item` 是没有 `json` 标签的结构体，`Command`、`FileChange`、`ToolCall` 是子结构；增量是 `Delta{Key, Text}`，没有 `field`                                                                                            |
| Claude adapter 丢弃的内容  | 带 `parent_tool_use_id` 的帧、除 `init` 以外的 `system` 帧、`tool_progress` 帧、工具结果里的图片和 `tool_use_result`                                                                                                      |
| Codex adapter 丢弃的内容   | `webSearch`、`imageGeneration`、`contextCompaction` 等不在 `codexToItem` 里的条目类型；命令的 `durationMs`；文件改动的 `move_path`                                                                                        |
| 发送和追加输入             | Claude 和 Codex 的 adapter 在 `Send`、`Steer` 时发出一个 `user_input` 条目                                                                                                                                                |
| 驼峰的 JSON 键             | 握手 ready 行（`certSha256`、`certPem`）、`daemon.json`（`logLevel`、`maxSizeMB` 等）、`connection.json`（`baseUrl`、`wsUrl` 等，带 `schema` 版本号）、子进程身份文件（`startSeconds`、`startMicros`）、`batonctl` 的输出 |
| 没写 `json` 标签的结构体   | 看护进程的协议（`processimpl/protocol.go` 的 `command`、`response`）、lab 的实例记录（`lab/service.go` 的 `record`）                                                                                                      |
| 日志的键                   | `session`、`thread`、`adapter` 在 agent 里；`run_id` 在 `platform/process`；`instance` 在 devtools；`request_id` 同时用于 Connect 请求、原生能力请求和 Claude 的控制请求                                                  |
| `connection.json` 的引用   | `devtools/internal/lab`、`devtools/internal/daemonapi`、`batonctl`、`lab.proto` 的 `connection_json`、`scripts/dev-daemon.mjs`、`turbo.json`、主进程的 `daemon-process`（环境变量 `BATONAI_DAEMON_CONNECTION`）           |
| fatal 的 `reason`          | Go 常量在 `shared/handshake`（12 个），主进程的提示表 `FATAL_HINTS` 在 `handshake.ts`，文档的表在 9.3.16；lab 另有一个只在它自己记录里出现的 `lab_interrupted`                                                            |
| `100007`                   | `shared/errs` 里是 `ErrCanceled`、`reason` 为 `canceled`；前端的常量是 `StatusCode.canceled`                                                                                                                              |
| `daemon` 和 `lab` 的 proto | `pnpm breaking:proto` 只检查 `batonai/server/v1`，本阶段改的 `daemon/v1`、`lab/v1` 可以直接改字段名（编号不变）                                                                                                           |
| provider 帧的参考实现      | chovy-multica 的 `server/internal/localconversation/provider/claude`、`provider/codex`（`normalize.go`、`tool_result.go`）里有 `tool_progress`、`tool_use_result`、图片、`webSearch`、`move_path` 的解析写法              |

**决策点和默认值**

| 编号 | 决策点                           | 默认值                                                                                                                                                                                                                                            | 说明                                                                                                   |
| ---- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| D1   | 条目的 Go 结构                   | 一个平铺的 `agent.Item`：共同字段加各类型的字段，全部带 `json` 标签，各类型的字段用 `omitempty`；用一个校验函数检查“这个类型必填的字段都有、不属于它的字段都没有”，测试里对每个 adapter 产出的条目调用                                            | 序列化出来的 JSON 必须是平的，键是 9.8 的词。不用匿名嵌入子结构：重名的键会被 `encoding/json` 悄悄丢掉 |
| D2   | 图片的内容                       | `Item` 上有不进 JSON 的字节字段（`json:"-"`）和 `mime_type`；`attachment_id` 由 biz 以后填，本阶段为空                                                                                                                                            | biz 还不存在，本阶段只保证 adapter 能产出图片条目                                                      |
| D3   | 工具失败时的文字                 | 条目状态为 `failed`，provider 给的失败文字放进 `output`；`error`（`{code, msg}`）这个字段先定义，本阶段不填                                                                                                                                       | agent 的业务状态码（`202` 段）还没登记，不在本阶段                                                     |
| D4   | `cancelled`、第二批的类型        | 只加常量（条目状态 `cancelled`，类型 `compaction`、`background_task`、`error`，字段 `parent_item_id`），adapter 不产出                                                                                                                            | 轮次结束时补发未完成条目、后台任务、子 agent 都随会话迁移做                                            |
| D5   | 回应交互的参数                   | `Respond` 的回应里用一个状态字段代替布尔值 `Allow`：授权是 `approved`、`declined`，提问是 `answered`、`cancelled`；`interaction.resolved` 带同一个状态，provider 撤回时是 `cancelled`                                                             | 类型和常量的名字自行决定，取值必须是这几个词                                                           |
| D6   | Go 里的名字                      | `Kind` → `Provider`（常量 `ProviderClaude` 等），接口 `Provider` → `Manager`，`Permission` → `PermissionMode`，`Effort` → `ReasoningEffort`，`RequestKind` → `InteractionKind`，`Request` → `Interaction`，`Key` → `ID`，`WorkDir` → `Cwd`        | 9.8 定的是词，Go 的大小写按语言习惯                                                                    |
| D7   | Claude 的 MCP 工具名             | 保持现在的做法：拆成 `server` 和 `tool`                                                                                                                                                                                                           | 9.8 里标为默认做法                                                                                     |
| D8   | provider 帧的形状拿不准          | 以参考实现的解析写法为准，用构造出来的帧写单元测试，并在 PR 里列出“没有用真实 CLI 验证”的项目                                                                                                                                                     | 不要为了验证去改 provider 的配置或登录状态                                                             |
| D9   | 日志里 provider 给的标识         | 我们生成的用 `<对象>_id`，provider 给的用 `<对象>_ref`：`session` → `session_id`，`thread` → `thread_ref`，交互的标识 → `interaction_id`，Claude 的控制请求 → `control_request_id`，原生能力请求 → `native_request_id`，`run_id` → `execution_id` | `request_id` 只留给 Connect 请求                                                                       |
| D10  | 日志的 `module`                  | 每个模块的 logger 都带 `module`：agent 是 `agent`，并用 `provider` 代替现在的 `adapter`；stream、httpserver、ticket、auth 补上                                                                                                                    | 照现有模块在构造函数里 `With("module", …)` 的写法                                                      |
| D11  | `connection.json`                | 类型、文件、环境变量、proto 字段一起改名：`Endpoint`、`endpoint.json`、`BATONAI_DAEMON_ENDPOINT`、`endpoint_json`，`batonctl status` 输出的键是 `endpoint`；键改成下划线，`schema` 加到 `2`，读到其他版本直接报错                                 | 一个意思只留一个词                                                                                     |
| D12  | TS 对象的字段名                  | 不改。主进程和渲染进程之间传的是 JS 对象，字段名按语言习惯用驼峰（`baseUrl`）；改的是 JSON 文本里的键和类型、方法、IPC 通道的名字（`DaemonEndpoint`、`getDaemonEndpoint`、`daemon:get-endpoint`）                                                 | 9.8 的范围：进程内部的标识遵守语言习惯                                                                 |
| D13  | 前端内部的字符串                 | 不改：job 的名字、`DaemonInfoDataError` 的 `invalid-response`、组件内部的界面状态                                                                                                                                                                 | 同上                                                                                                   |
| D14  | `ui` 的运行状态组件              | 属性 `state` 改成 `status`，类型 `RunState` 改名（如 `RunStatusValue`），取值 `stopped` → `interrupted`、`waiting` → `pending`；界面上的中文文案不变                                                                                              | 先读 `design.md` 里这个组件的章节，按仓库的 `verify-ui` 做法验证                                       |
| D15  | fatal 的 `reason` 只留一个来源   | 以 `shared/handshake` 的常量为准，加一个检查脚本并入 `pnpm lint`：`FATAL_HINTS` 的键和 9.3.16 的表必须和常量完全一致；`lab_interrupted` 定义成 devtools 自己的常量，不进这张表                                                                    | 不改成生成代码，检查不一致即可                                                                         |
| D16  | 握手行                           | ready 行的键改成 `cert_sha256`、`cert_pem`；fatal 行的 `errmsg` 改成 `msg`；Go 的字段名、主进程和 devtools 的解析一起改                                                                                                                           | `ready`、`fatal` 这两个事件名不改                                                                      |
| D17  | `daemon.json`                    | 键改成 `log_level`、`log.max_size_mb`、`log.max_files`、`agents.max_running_turns`、`agents.max_idle_processes`、`agents.idle_timeout_minutes`、`dev.agent_provider`；不兼容旧键，是否报错沿用现在对未知字段的处理                                |                                                                                                        |
| D18  | lab 实例                         | proto 和证据清单里 `state` → `status`、`fatal_message` → `fatal_msg`；取值 `stopped` → `exited`；`batonctl` 输出的键是 `status`、`daemon_path`、`exit_code`、`fatal_reason`、`fatal_msg`、`lease_expires_at`                                      | `starting`、`running`、`expired`、`failed` 不变                                                        |
| D19  | 原生能力结果和看护进程的失败文字 | `NativeResult.error`、`native.Result.Error`、看护进程 `response.Error` 都改成 `msg` 的写法                                                                                                                                                        | `success` 不变                                                                                         |
| D20  | `execution`                      | `platform/process` 的注释、报错文字、参数名和日志统一说 `execution`；`Handle.ID` 这个字段名不变（它就是这次执行的标识）                                                                                                                           |                                                                                                        |
| D21  | `100007`                         | `reason` 改成 `cancelled`，变量改名 `ErrCancelled`，说明文字跟着改，`make gen-codes` 重新生成；Go 标准库和 Connect 自己的 `Canceled` 不动                                                                                                         | 码不变                                                                                                 |

> 2026-11-21 注：D6 里的接口名 `Manager` 之后又改叫 `Service`（9.8“2026-11-21 的补充”），代码改动待实施。上表保留当时的原文。

**各步骤可能遇到的问题**

| 步骤 | 可能的问题                                           | 处理                                                                                                                                          |
| ---- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 14.1 | 接口改名后 wire 和 mock 过期                         | `make wire`、`make mock` 重新生成，不手改生成的文件                                                                                           |
| 14.1 | 去掉 `user_input` 条目后，依赖它的测试和场景文件失败 | 按新行为改测试：用户的输入由调用方自己记录，adapter 不再回送                                                                                  |
| 14.1 | 脚本 adapter 的场景文件键名变了                      | 场景文件的键和取值一起按 9.8 改（`item_id`、`cwd`、`interaction`、`approved`、`declined`、`msg`、新的事件名），仓库里的场景和文档的例子同步改 |
| 14.2 | `tool_progress` 到达时对应的条目已经结束             | 丢弃这一帧，不发 `item.updated`                                                                                                               |
| 14.2 | Codex 的文件改动类型是字符串或带 `type` 的对象       | 两种都要认；带 `move_path` 时类型记成 `move`；认不出的类型记成 `update`                                                                       |
| 14.2 | 图片不是受支持的类型，或内容不是合法的 base64        | 丢弃这张图片，记 `Warn` 日志                                                                                                                  |
| 14.3 | 旧格式的子进程身份文件读出来字段为空                 | 按现在“身份对不上”的分支处理：记 `Warn`，不发信号，删除文件                                                                                   |
| 14.3 | 改握手行后 `TestDaemonLifecycle` 等测试失败          | 测试和解析一起改；主进程的解析在 14.5 改，14.3 的提交里先保证 Go 侧和 devtools 能编译通过、测试通过                                           |
| 14.4 | lab 的旧实例记录读不出来                             | 沿用“记录损坏”错误。升级前用旧版 `batonctl gc` 清理符合保留策略的旧记录；其余旧登记文件留档后移出 registry，在 PR 里提醒                      |
| 14.5 | 握手行和 `endpoint.json` 的键变了，主进程连不上      | 主进程的解析和它的测试在同一个提交里改；`pnpm dev`、`pnpm dev:attach` 都要实际跑一次                                                          |
| 14.5 | `ui` 组件改属性名后 Storybook 的示例和浏览器测试失败 | 示例和测试一起改，跑 `pnpm test:browser`                                                                                                      |
| 全程 | `main` 在实施期间前进                                | 合入前 rebase；本文档冲突时保留双方内容，在 PR 里说明                                                                                         |
| 全程 | 仓库没有 CI                                          | PR 描述里贴出每条验证命令的结果                                                                                                               |

**14.1 `platform/agent` 改名**

- 改动：
  - 契约 `agent.go`：按 D5、D6 和 9.8 改类型、常量、字段和方法的名字；事件改成 `session.updated`、`session.failed`、`turn.started`、`turn.completed`、`item.started`、`item.delta`、`item.completed`、`interaction.requested`、`interaction.resolved`；条目类型 `agent_text` → `assistant_text`，去掉 `user_input`；文件改动的 `Files` → `Changes`，工具的 `Name` → `Tool`，附件的 `MediaType` → `MimeType`。
  - `agentimpl` 和三个 adapter 跟着改；`Send`、`Steer` 不再发出用户输入的条目。
  - 脚本 adapter 的场景文件格式和仓库里的场景跟着改。
  - `agenttest` 的 mock、`cmd/daemon` 的组装和它们的测试跟着改。
- 验收：全仓库搜不到 `agent_text`、`user_input`、`turn.ended`、`session.ready`、`session.exited`、`request.created`、`request.withdrawn`、`ItemKey`、`WorkDir`（agent 包内）这些旧写法；agent 的测试全部通过；用脚本 adapter 起的隔离实例能跑完一个场景。

**14.2 条目结构**

- 改动：
  - `agent.Item` 按 D1 改成带 `json` 标签的平铺结构，字段和必填规则见 9.8 的字段表；增量改成 `item_id`、`field`、`text`，`field` 是 `text` 或 `output`。
  - 新增事件 `item.updated`。Claude 的 `tool_progress` 帧转成它，带 `elapsed_ms`（秒换算成毫秒）。
  - Claude：命令和工具带上原始输入 `input`、结构化结果 `result`（来自 `tool_use_result`）；命令结果里报告的文件改动转成 `changes`、`changes_incomplete`；工具结果里的图片转成 `image` 条目。
  - Codex：命令带 `duration_ms`；文件改动认 `move`；`webSearch` 转成 `tool_call`，`tool` 为 `WebSearch`；生成的图片和工具返回的图片转成 `image` 条目。
  - 按 D4 加第二批用的常量和字段，不产出。
- 验收：
  - 每种第一批的条目都有一个测试：给 adapter 喂构造的 provider 帧，产出的条目序列化成 JSON 后，键和 9.8 的字段表一致，校验函数通过。
  - `item.started` 带开始时已知的字段；`item.completed` 带完整的最终内容。
  - 增量的 `field`：文字和推理是 `text`，命令输出是 `output`。
  - PR 里列出没有用真实 CLI 验证的帧（D8）。

**14.3 daemon 的其他改名**

- 改动：
  - 日志：按 D9、D10 改键，所有模块带 `module`。
  - 握手和配置：按 D16、D17 改键；子进程身份文件使用保留微秒精度的 UTC `started_at`，看护进程协议使用下划线标签。
  - 错误文字和执行：按 D19、D20 改；`NativeResult` 的字段在 proto 里改名后 `pnpm gen:proto`。
  - 业务状态码：按 D21 改 `100007`，`make gen-codes`。
  - fatal 的 `reason`：按 D15 加检查脚本（这一步先覆盖 Go 常量和文档的表，主进程的提示表在 14.5 接上）。
- 验收：日志里搜不到 `"session"`、`"thread"`、`"run_id"`、`"adapter"` 这些旧的键；起一个隔离实例，日志的每一行都有 `module`；ready 行和 fatal 行的键都是下划线；`docs/status-codes.md` 里 `100007` 的 `reason` 是 `cancelled`；故意把文档表里的一个 `reason` 改错，检查脚本失败。

**14.4 devtools**

- 改动：按 D11、D18 改 lab 的 proto、实例记录（补上下划线的 `json` 标签）、证据清单、`endpoint.json` 和 `batonctl` 的输出；`scripts/dev-daemon.mjs`、`turbo.json` 里的环境变量跟着改；`batonctl` 的测试按新输出改。
- 验收：`batonctl up` 之后 `<home>/run/endpoint.json` 存在、键都是下划线、`schema` 是 `2`；`batonctl status <id>` 的输出键都是下划线，正常 `down` 之后带 `--keep` 的实例状态是 `exited`；全仓库搜不到 `connection.json`、`BATONAI_DAEMON_CONNECTION`、`fatalMessage`。

**14.5 前端和主进程**

- 改动：
  - 主进程：握手行和 `endpoint.json` 的解析按新的键改；`DaemonConfig`、`getConfig`、IPC 通道、环境变量按 D11、D12 改名；`FATAL_HINTS` 接入 D15 的检查；原生能力结果按 D19 改。
  - 渲染进程和 `packages/infra`：桌面桥的类型和方法改名；`DaemonEvent` 的 `sequence` → `seq`；`StatusCode.canceled` → `StatusCode.cancelled`（生成的）。
  - `packages/ui`：运行状态组件按 D14 改，示例和测试跟着改。
- 验收：`pnpm dev` 能连上 daemon 并显示版本号；`pnpm dev:attach` 能连上 `batonctl up` 起的实例；`pnpm test:browser` 通过；全仓库搜不到 `DaemonConfig`、`getDaemonConfig`、`daemon:get-config`、`errmsg`、`certSha256`（JSON 键的用法）、`sequence`（`daemon-stream` 里）、`'stopped'` 和 `'waiting'`（运行状态里）。

**14.6 模块文档和索引**

- 改动：
  - 新增 `daemon/internal/platform/agent/agent.md`：agent 拥有的词（事件、条目类型和字段、状态、交互、`provider`、`permission_mode`、`reasoning_effort`、`native_ref`），每个词一句话说明，指向定义它的常量。
  - 其他拥有词的模块各写一份 `<模块>.md`：`platform/stream`（topic、`seq`、帧）、`platform/process`（`execution`）、`shared/handshake`（ready、fatal、`reason`、退出码）。只写这个模块拥有的词，不重复 9.8 的通用规则。
  - 本文档：9.8 的“现有代码要改的地方”改成已完成的记录，偏离的地方写明；9.3.16 的契约草案、场景文件、握手、`daemon.json` 的例子、9.7 的命令输出按实际改；第 14 节加一条实施记录。
  - AGENTS.md：核对“词汇表”一条和实际一致，补一句模块文档的位置；`make gen-index` 更新模块索引。
- 验收：`make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 全部通过；文档里搜不到已经改掉的旧写法（讲“以前叫什么”的词表和决策记录除外）。

**整体验收**

- 起一个用脚本 adapter 的隔离实例走通：`batonctl up` → `status`（键都是下划线，`status` 为 `running`）→ `call <id> GetInfo` → `logs <id>`（每行有 `module`，标识的键是 `<对象>_id`）→ `down`。
- Electron 开发模式、`dev:attach` 都能连接 daemon。
- 9.8 的词表里“不再用的说法”一列，除了讲历史的文档段落，在代码、proto、脚本、测试里都搜不到。
- PR 描述里有：每条验证命令的结果、D8 的清单、偏离方案的地方、开发机上需要清理的旧文件（旧的 `daemon.json` 键、lab 的旧实例）。

**实施补充**

- 14.1 的条目和交互 ID 由 BatonAI 生成。Codex 保留条目引用映射，Claude 保留控制请求和工具引用映射。
- 14.2 的图片字节留在内存中。命令和普通工具的失败文字放在 `output`，文件改动按 `file_change` 的字段表输出变更和失败状态。
- 14.3 同步更新生成码的 TS 调用点，确保当步类型检查通过。14.5 同步更新 IPC 的生成索引，14.6 再校对模块文档和索引。
- 14.5 在 WebSocket 的 JSON 编码端统一使用 proto 字段名。Connect SDK 的协议错误名称沿用 SDK 本身的写法。
- dev 构建的组合根测试执行脚本化轮次。隔离实例的验收使用已有的 GetInfo、推送、日志和证据接口。

**不在本阶段**

- 会话业务（9.3.21）和存储的重写（9.3.19、9.3.20）；存储设计里的旧说法随存储重写一起改。
- agent 的业务状态码（`202` 段）：`FailureReason`、条目的 `error`、轮次的失败原因保持现状。
- 第二批的内容：后台任务、压缩、子 agent 的条目、Claude 自己开的轮次、触发压缩的方法、轮次结束时补发未完成的条目。
- 生命周期用词里没有列进决策点的部分（前端的启动状态、连接状态本来就符合 9.8，不用改）。

## 阶段 15：agent 对话的 daemon 一侧（第一批）

把 9.3.21–9.3.23 的第一批在 daemon 里实现出来：文件模块、agent 列表和模型、agent 对话，以及它们依赖的 `platform` 改动。做完后，用 `batonctl` 能在一个隔离实例里走通一次完整的对话。

**范围**

- 做：daemon 的 `app`、`biz`、`platform` 三层和 proto；生成的 Go、TS 代码；检查脚本的一处改动；模块文档和索引。
- 不做：渲染进程的 feature、data-service 和界面；主进程的选目录、取拖入文件路径。它们等前端设计定了再加阶段。
- 例外：改了 `stream.proto` 之后，`packages/infra` 的 `daemon-stream` 和主进程里用到这些帧的地方要跟着改到能编译、测试通过，并且让订阅等到 `Subscribed`（4.4）。接口按 9.9.7：`DaemonEvent` 带 `payload`，`subscribe` 返回带 `ready` 的订阅。不加新的前端功能。
- 事件 `payload`、交互的 `request` 和 `answer` 按 9.9.3 实现（线上用下划线），并生成 `samples/agent-conversation/` 的样例。
- 第二批、第三批的内容（9.3.20 的分批表）不做。

**前提和原则**

- 设计以 9.3.16、9.3.19–9.3.23、9.8 为准，3.1、3.2、4.3、4.4 是协议的规则。实现和文档对不上时，以文档为准；确实要偏离时按“执行须知”处理。
- 文档里标“草案”的名字和签名按草案做，实现时可以调整，调整后把文档改成实际的写法。
- 各节“待定”里写了草案的，按草案做；没有草案、第一批又绕不开的，停下来问。
- 一个分支、一个 PR：分支 `codex/agent-conversation-daemon`，从最新的 `main` 切出；按下面的步骤分提交，每个提交都能通过检查。
- 新模块用 `make new-module` 生成，照 `daemon/internal/biz/example` 写。
- 业务规则只写在 biz；app 只做协议转换；常驻工作和 goroutine 只在 platform。

**依赖关系**

```
15.1 platform/agent 的改动 ─────────────┐
15.2 推送、读事务、asyncjobqueue ───────┼─→ 15.5 agent 对话 ─→ 15.6 验证和文档
15.3 文件模块 ─────────────────────────┤
15.4 biz/agent ────────────────────────┘
```

按 15.1 至 15.6 的顺序提交。

**执行须知（给执行本阶段的模型）**

- **先读**：`AGENTS.md`；本文档 3.1–3.2、4.3–4.4、9.3.2–9.3.14、9.3.16、9.3.19–9.3.23、9.7、9.8 和本阶段。阶段 12–14 的“执行须知”里关于生成代码、lint 约束、测试写法的几条同样适用。
- **每个提交结束前必须跑通**：`make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；改了 proto 再跑 `pnpm gen:proto`、`pnpm breaking:proto`；改了接口的 mock 再跑 `make mock`；改了组装再跑 `make wire`；改了业务状态码再跑 `make gen-codes`；新增契约后跑 `make gen-index`。
- **用 batonctl 验证**：`make build-daemon build-devtools` 后按 9.7 起一个隔离实例，走“整体验收”里的流程。
- **不新增依赖**。需要新依赖时停下来问。
- **遇到以下情况停下来问用户**，不要自行决定：
  - 需要改变文档里已确认的做法，或者发现两处已确认的内容互相冲突。
  - 出现 9.8 没有覆盖、又会进协议、数据库、日志的新词（文档里已经写成草案的除外）。
  - 需要调整 lint 规则、阈值或添加抑制，或者放宽架构检查。本阶段只允许 9.3.23 写明的那一处 GO-MODEL-02 改动。
  - “未验证”的命令行行为实测后和文档写的不一样。
- **偏离方案时**：在 PR 里说明原因，同一个 PR 里把对应的小节、本阶段和第 14 节改成实际的做法。
- **仓库没有 CI**：PR 描述里贴出每条验证命令的结果。

**执行前已核实的事实**（2026-11-21，`main` 在 PR #37 之后）

| 项目                        | 结论                                                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 轮次成对、并发上限 30       | 已经在 `main` 上（9.3.16）                                                                                                  |
| `platform/agent` 的使用方   | 只有 `agentimpl`、`agenttest` 和 `daemon/cmd/daemon` 的 dev 组装，没有 biz、app 使用它                                      |
| `pnpm breaking:proto`       | 只检查 `batonai/server/v1`，改 daemon 的 proto 不会被拦                                                                     |
| 事务                        | 事务挂在 ctx 上，platform 模块在调用方的事务里写库能一起提交；写连接只有一个，`AfterCommit` 在提交后同步执行                |
| `app/server`                | 只有 Connect 和 `/stream` 两类入口，其余路径一律先过 Bearer 校验                                                            |
| `stream.proto`、`app/ws`    | `Event.payload` 还是 `bytes`，`app/ws` 只接受 `[]byte`；没有 `Subscribed` 帧                                                |
| `platform/store`            | 没有读事务：事务外的读走只读连接池                                                                                          |
| `go-layers.mjs`             | GO-LAYER-04 只让 app 引用 `platform/store`、`native`、`stream`、`ticket`；GO-MODEL-02 只让存储目录自己和 biz 的实现引用查询 |
| `shared/errs/prefixes.json` | 已登记 `100`、`200`、`201`（`biz/conversation`）、`202`、`299`、`300`                                                       |

**15.1 `platform/agent` 的改动**

- 改动（清单见 9.8“要改的代码”）：
  - 接口 `Manager` → `Service`；条目的 `AttachmentID` → `FileID`。
  - `Input` 加 `Model`、`ReasoningEffort`、`ServiceTier`，`Model` 加 `ServiceTiers`；`Send` 时比较并切换（9.3.16“每次 `Send` 带设置”）。
  - 新增 `ErrNoRunningTurn`、`ErrTurnLimit`；`Interrupt` 在没有轮次可中断时返回 `ErrNoRunningTurn`。
  - `FailureReason` 和这几个错误对应的 `202` 段业务码。
  - Codex：非图片的文件和目录把路径写进正文；`Close` 结束正在跑的轮次。
  - 脚本化 adapter：交互和条目的标识每次生成；场景文件能声明服务档位、核对收到的设置。
  - `Interaction`、`Approval`、`Question`、`Usage` 加 `json` 标签（9.8 的草案）。
- 先验证再写：用真实的 Claude Code 和 Codex 各跑一次，确认一轮之间能切换模型、推理强度和服务档位（9.3.16“未验证”）。结果写进 `docs/bootstrap-validation.md`。和文档不一致时停下来问。
- 验收：每一项都有测试；用脚本化 adapter 能演出“切换设置”“没有轮次时中断”“达到并发上限”三种情况；全仓库搜不到 `agent.Manager`、`AttachmentID`。

**15.2 推送、读事务和 `platform/asyncjobqueue`**

- 改动：
  - `stream.proto`：`Event.payload` 改成 `string`，新增 `Subscribed` 帧；`platform/stream` 处理完 `Subscribe` 回一帧 `Subscribed`，不进续传缓冲；`app/ws` 用 `encoding/json` 序列化 topic 载荷（4.4、9.3.16）。
  - `packages/infra` 的 `daemon-stream` 和主进程跟着改（见“范围”的例外）。
  - `platform/store` 加读事务，契约和 `app` 能用的范围不变（`app` 仍只能用 `TxRunner`）。
  - 新模块 `platform/asyncjobqueue`（9.3.16）：按 key 排队、全局并发上限、退出时等任务结束、没执行的任务记日志；启动顺序在 `platform/agent` 之后、`httpserver` 之前。
- 验收：
  - 订阅后能收到 `Subscribed`；发布一个带 `json` 标签的结构体，客户端收到的 `payload` 是 JSON 文本。
  - 读事务里的几次读看到的是同一个时刻的数据（有一个并发写的测试）。
  - `asyncjobqueue`：同一个 key 按顺序、不同 key 并发、达到上限时排队、任务 panic 不影响后面的任务、退出时在预算内等待，各有测试。

**15.3 文件模块**

- 改动（9.3.23）：
  - `platform/store/filestore`（`file`、`file_ref` 两张表和迁移）、`platform/filestore`、`biz/file`、`app/file`。
  - `go-layers.mjs` 的 GO-MODEL-02 放开一处，补正反样例；AGENTS.md“daemon 数据”一条跟着改。
  - `app/server` 加“不走 Connect 的 HTTP 路由”这一类入口；`app/common` 提供这些路由的返回体写法；`POST /files` 过 Bearer 校验，`GET /files/{id}` 验 file key。
  - proto `FileService`（`ImportFile`）；`prefixes.json` 登记 `203`、`204`。
- 验收：
  - 上传、从路径复制、按范围读取都能走通；超过 25 MB 时停止并且不留下文件；内容相同只存一份。
  - `Import` 只接受图片，其他类型返回业务状态码。
  - 不带凭证或 file key 不对的请求被拒绝；file key 调不了其他接口。
  - `Retain`、`Release` 在调用方的事务里一起提交、一起回滚。
  - 架构检查的反例（别的 platform 模块引用 `store/filestore`、app 直接引用 `platform/filestore`）会被拦住。

**15.4 `biz/agent`**

- 改动：`biz/agent`、`app/agent`、proto `AgentService`（`ListAgents`、`ListModels`）；`prefixes.json` 登记 `205`。
- 验收：用脚本化 adapter 的实例调两个方法，能看到 agent 是否可用、不可用的原因，以及每个模型的推理强度和服务档位。

**15.5 agent 对话**

- 改动：
  - `platform/store/agentconversation`：9.3.20 的表和迁移（含 `message_file`、`interaction`、`conversation_list_counter`、轮次的 `interrupt_requested_at`）。
  - `biz/agentconversation`：契约和实现。四个入口、写入步骤和三条规则见 9.3.22“内部设计”；流程见“发出消息的路径”“各种情况的处理”“状态流转”“中断”“第一批的其他接口”。
  - `app/agentconversation` 和 proto `AgentConversationService`：9.3.21 第一批的方法、资源和推送。
  - `prefixes.json` 把 `201` 的目录改成 `daemon/internal/biz/agentconversation`。
  - 组装：sink 由 biz 实现，每次 `Start` 传入；启动时的恢复写成本模块的 Starter。
- 建议的提交顺序：存储和契约 → 对话管理、快照和读取 → 提交、队列和发出 → 回调（条目、交互、收尾）→ 中断、steer、回答交互、删除 → 启动恢复。
- 验收（都用脚本化 adapter，写成测试）：
  - 9.3.22“各种情况的处理”的每一行各有一个测试，断言库里的行、事件的顺序和推送。
  - “状态流转”四张表里的每一条流转至少被一个测试走到；结束状态不会再变。
  - 发出任务：`Start` 失败、`Send` 失败、达到并发上限、`ErrUnknownSession` 后重开、发出期间对话被删除，各有测试。
  - 中断：轮次在跑时中断、发出之前中断、命令行启动期间中断、session 已经不在时中断，最后轮次都是 `interrupted`，不会停在 `running`。
  - 重启：有正在跑的轮次、有没回答的交互、队列里有消息时重启，恢复后的状态和 9.3.22 一致；回答 detached 的交互能开出新的一轮。
  - 回调的事务失败时，轮次被标成 `failed`，不会停在 `running`。
  - 快照的 `last_seq` 和事件对得上；订阅后按 `seq` 补读不丢不重。
- 先验证再写：9.3.20 标“未验证”的两处（恢复一个停在工具调用或等待授权的原生会话）和 9.3.22 的一处（Claude Code 在一轮刚结束时收到 steer）用真实命令行实测，结果写进 `docs/bootstrap-validation.md`。验证不通过时按 9.3.22 写的退路做，并在 PR 里说明。

**15.6 验证和文档**

- 改动：
  - 每个新模块的模块文档；`make gen-index` 更新 AGENTS.md 的模块索引。
  - 把本阶段里调整过的草案（名字、签名、字段）改回对应的小节；9.8 记下新词；第 14 节加决策记录。
  - `docs/status-codes.md` 随 `make gen-codes` 更新。
- 验收：五条检查命令全部通过；文档和代码里的名字一致。

**整体验收**

- 起一个用脚本化 adapter 的隔离实例，用 `batonctl call` 和 `watch` 走通：
  1. `ListAgents`、`ListModels`。
  2. `CreateConversation` → 订阅 `conversation/<id>` → `Submit`，看到 `message.created`、`turn.started`、条目事件和 `turn.completed`。
  3. 一轮进行中再 `Submit` 两条，排进队列；这一轮结束后自动发出下一条。
  4. 一轮里出现授权请求，`AnswerInteraction` 后继续。
  5. 一轮进行中 `Steer`，再 `InterruptTurn`；队列暂停，`UpdateQueue` 恢复后继续。
  6. 上传一张图片并带着它 `Submit`；`GET /files/{id}` 能读回来。
  7. 重启实例后 `GetConversation`，状态和 9.3.22 一致。
  8. `DeleteConversation` 后 agent 的进程和轮次都停了。
- 每一步用 `logs --trace` 和 `db` 核对，证据用 `evidence` 留存（9.7）。
- 用真实的 Claude Code 和 Codex 各走一遍第 2、4、5 步。
- PR 描述里有：每条验证命令的结果、实测过的命令行行为、偏离方案的地方、调整过的草案。

**不在本阶段**

- 前端和主进程（见“范围”）。
- 第二批：fork、side、队列的其余操作、压缩、导航、已读、用量、模型生成标题、预热。
- 第三批：导入、资源面板、项目、预览；“agent 引用的本地图片”的读取路由。
- 文件的清理任务（9.3.23）。
- 把 biz 引用存储目录的规则收紧成只能引用同名目录（9.3.23 待定，要用户同意）。
- Codex 中断超时会连带其他对话的问题（9.3.22 待定）。

## 阶段 16：session 下沉到 `platform/agentrun`（只迁移，行为不变）

按 9.3.24 把 `platform/agent` 改名为 `platform/agentrun`，把对话里的 session、轮次、消息、事件、交互从 `biz/agentconversation` 移进去。做完后对话的行为、协议和前端都不变（除了四个错误码的号码），智能体模块可以直接在 agentrun 上做。

**范围**

- 做：daemon 的 `platform/agentrun`、`platform/store/agentrun`、`biz/agentconversation`、`biz/agent`、`app/agentconversation`（只改依赖和错误码）；迁移 `0004`；组装；错误码和生成文件；模块文档、索引和本文档。
- 前端只改一处：`features/agent-conversation` 的 `conversation-command-manager.ts` 和它的测试，把 `StatusCode.noRunningTurn` 换成新名字（9.3.24“错误码”）。
- 不做：任何新功能（fork、side、智能体都不在本阶段）；proto 的改动。
- 线上的 JSON 不变，由 16.2 的基线测试证明。

**前提和原则**

- 设计以 9.3.24 为准；9.3.20、9.3.22 描述的行为仍然有效，只是执行方按 9.3.24 的表换了。实现和文档对不上时，以文档为准；确实要偏离时按“执行须知”处理。
- 9.3.24 里写明的对 9.3.4、9.3.6 的例外（按种类登记的 `Observer`、在 agentrun 的事务里回调、推送由使用方负责）已经由用户确认，按它做，不用再问。
- 9.3.24 里标“草案”的签名可以调整，调整后把文档改成实际的写法。
- 一个分支、一个 PR：分支 `codex/agentrun-session`，从最新的 `main` 切出；按下面的步骤分提交，每个提交都能通过检查。
- 业务规则只在 biz；常驻工作和 goroutine 只在 platform；跨模块不建外键。

**执行须知（给执行本阶段的模型）**

- **先读**：`AGENTS.md`；本文档 3.1–3.2、9.3.2–9.3.14、9.3.16、9.3.20–9.3.24、9.8、阶段 15 和本阶段；`daemon/internal/biz/agentconversation` 和 `daemon/internal/platform/agent` 的现有代码。
- **每个提交结束前必须跑通**：`make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；改了 mock 跑 `make mock`，改了组装跑 `make wire`，改了业务状态码跑 `make gen-codes`，改了契约跑 `make gen-index`，改了 SQL 跑 sqlc 的生成。
- **用 batonctl 验证**：`make build-daemon build-devtools` 后按 9.7 起一个隔离实例，走“整体验收”。
- **不新增依赖**。
- **遇到以下情况停下来问用户**：需要改变 9.3.24 或其他已确认的做法；出现 9.8 没有的新词；需要调整 lint 规则或放宽架构检查（9.3.23 已放开的 GO-MODEL-02 之外）；现有测试或基线测试的断言必须改（已确认的错误码和文案替换、import 和测试夹具的构造除外）。
- **偏离方案时**：在 PR 里说明原因，同一个 PR 里把 9.3.24 和本阶段改成实际的做法。
- **仓库没有 CI**：PR 描述里贴出每条验证命令的结果。

**依赖关系**

```
16.1 改名 ─→ 16.2 基线测试 ─→ 16.3 契约、存储和迁移 ─→ 16.4 写入搬家 ─→ 16.5 读取搬家 ─→ 16.6 错误码 ─→ 16.7 验证和文档
```

**16.1 改名**

- `platform/agent` → `platform/agentrun`：目录、包名、契约文件、`agent.md` → `agentrun.md`、mock、`prefixes.json` 的 `202`、组装里的单元名、所有 import。
- 行为完全不变，只改名。
- 验收：全仓库搜不到 `internal/platform/agent"` 的 import；`make check` 通过；`conversation_test.go` 只改 import 和测试夹具的构造，断言不改。

**16.2 基线测试**

`samples/agent-conversation/` 是手写类型的样例，`conversation_test.go` 不断言事件的顺序和 `seq`，都证明不了搬家后行为没变。所以在动结构之前，先在现有代码上加一组基线测试：

- 用脚本化 adapter 跑这些场景：提交并完成一轮；一轮进行中再提交两条、结束后自动发下一条；带设置覆盖的提交；一轮失败；发出失败（含达到并发上限）；中断（轮次在跑、发出之前、session 已经不在）；steer；授权和提问的回答；重启后回答 detached 的交互；有排队消息时重启；删除正在运行的对话；带图片的提交和 agent 产出的图片。
- 每个场景记下：推送到 `conversation/<id>` 和 `conversations` 的每一条（类型、`seq`、去掉 ID 和时间之后的 `payload`）、`seq` 是否连续、队列的版本和暂停原因、请求的返回值或错误码。存成测试里的期望值（golden）。
- 验收：在现有代码上全部通过。之后每个提交都不能改这些期望值，只有 16.6 可以按 9.3.24 的对应表替换错误码和对应文案。

**16.3 契约、存储和数据库切换**

- `agentrun.Service` 暴露 session 契约。`agentrunimpl` 内部的 Runtime 管理 provider 进程。
- 先生成 `platform/store/agentrun` 查询。读写统一切换时，`platform/store/agentconversation` 只保留对话、提交和列表游标的查询，并同时启用重建表的 `0004`。
- 验收使用新数据库，检查 session 和 conversation 各一行、对话的 `session_id` 正确关联 session，以及 `PRAGMA foreign_key_check` 返回空结果。

**16.4 写入搬家**

- 按 9.3.24“原来 biz 里的代码去哪”把发出、回调、事件、steer、中断、交互、设置、改目录、删除 session、`Recover` 移进 `agentrunimpl`，启动恢复的流程留在 biz 的 Starter；发出任务和收尾任务的 key 改成 `session/<id>`。
- `biz/agentconversation` 实现 `Observer`，在构造函数里 `Observe("agentconversation", s)`；创建和删除按 9.3.24 的先后；提交后先推送、再执行 `Followup`；`continueDetached` 用 `Send` 带 `ResumesInteractions`；不再依赖 `platform/asyncjobqueue`。
- 写入、读取、错误码和建表在同一提交中切换，确保每次构建使用一套表结构和错误码。
- 验收：
  - 16.2 的基线测试全部通过，期望值不改。
  - `agentrunimpl` 有自己的测试（脚本化 adapter 加临时库），覆盖 9.3.22“各种情况的处理”里归 agentrun 的每一行、轮次和交互的状态流转、回调出错的补救、`Recover`。
  - 重启：biz 的 Starter 对每个对话只用一个事务，只推进一次 `list_seq`，16.2 的重启基线不变（有测试）。
  - `OnEvents`：一轮结束后在回调里 `Send` 下一条，两轮的事件 `seq` 连续、session 行没有被旧值覆盖、推送的摘要是“运行中”；回调返回错误时整个事务回滚，这一轮被标成 `failed`。
  - 使用方自己调的方法不触发 `OnEvents`（有测试）。
  - `Answer`、`Interrupt`、`Delete` 送达失败时，请求方拿到错误（有测试）。
  - 创建或删除中途失败时两边一起回滚；删除后两边都不留行（有测试）。

**16.5 读取搬家**

- 轮次、消息、事件、交互的读取移进 agentrun；biz 的列表、摘要、快照在一个读事务里组合，摘要用 `GetMany` 合并 session 的字段；`Message.submission_id` 改读 `message.submission_id`。
- 验收：基线测试通过；快照的 `last_seq` 和事件对得上；列表的摘要和改造前一致；订阅后按 `seq` 补读不丢不重。

**16.6 错误码**

- 按 9.3.24“错误码”：biz 删掉四个码，agentrun 新增 `202013`、`202014`；`201007`–`201009` 由 biz 从哨兵错误换过来，号码不变；`make gen-codes` 更新生成文件；前端那一处改成新名字。
- 验收：基线测试只有错误码和相应文案按对应表变了；`pnpm typecheck`、`pnpm test` 通过。

**16.7 验证和文档**

- 模块文档 `agentrun.md`（接替 `agent.md`，加上 session、`Observer`、`Followup` 和事务的规则）、`agentconversation` 的模块文档；`make gen-index`。
- 本文档：9.3.24 改成实际的签名；9.8 的“要改的代码”里和 `platform/agentrun` 有关的路径使用新名字；第 14 节加一条决策记录。
- 验收：五条检查命令全部通过；文档和代码里的名字一致。

**整体验收**

- 起一个用脚本化 adapter 的隔离实例，按阶段 15“整体验收”的第 2–8 步走一遍，结果和阶段 15 一致；`db` 里能看到 `session` 和 `conversation` 各一行、`conversation.session_id` 指向 session。
- 用真实的 Claude Code 和 Codex 各走一遍第 2、4、5 步。
- PR 描述里有：每条验证命令的结果、基线测试的期望值在 16.6 的 diff、偏离方案的地方、调整过的草案。

**不在本阶段**

- fork、side 和第二批的其他内容。
- 智能体模块，以及为它准备的 agentrun 扩展（9.3.24“以后”）。
- 模块的正式命名（`agentrun` 是暂定的）。
- 收紧 GO-MODEL-02，让 biz 只能引用同名的存储目录（9.3.23 待定，要用户同意）。

## 阶段 17：agentrun 支持智能体的运行配置

按 9.3.26“agentrun 的扩展”和“继承后覆盖”，给 agentrun 加上 session 的 HOME、启动配置、附加上下文和全局技能列表。普通对话的行为不变。

**范围**

- 做：
  - `platform/agentrun` 的契约、实现、两个适配器；
  - 迁移 `0005`（`session.home`）；
  - 模块文档 `agentrun.md`、索引和本文档。
- 不做：智能体模块（阶段 18）；proto 的改动；前端。

**执行须知**

- **先读**：`AGENTS.md`；本文档 9.3.2–9.3.14、9.3.24、9.3.26、9.8、阶段 16；`daemon/internal/platform/agentrun` 的现有代码。
- **分支和 PR**：分支 `codex/agentrun-launch`，从最新的 `main` 切出，一个 PR，分提交，每个提交都能通过检查。
- **检查命令**：每个提交跑通 `make check`，以及改动涉及的生成命令：`make mock`、`make wire`、`make gen-index`、`make gen-codes`、`make sqlc`。
- **停下来问用户的情况**：需要改变 9.3.26 已确认的做法；需要动用户真实的 `~/.claude`、`~/.codex`、`~/.agents`。
- **实测的规矩**：用真实 CLI 测试时，`CLAUDE_CONFIG_DIR`、`CODEX_HOME` 必须指向临时目录，工作目录也放在临时目录里。本机的 `~/.claude/settings.json`、`~/.codex/config.toml` 只读；`~/.codex/auth.json` 只通过软链接被 Codex 自己刷新，测试代码不写它。

**17.1 契约和存储**

- 加 `CreateInput.Home`、`Session.Home`、`SessionInput.Context`、`SessionInput.Launch`、`Launch`、`Skill`、`RuntimeSkill`、`RuntimeSkills`、`ValidateLaunch`，以及迁移 `0005`。
- `Home` 创建后不能改：`SetCwd` 等方法不碰它。
- `Send` 在有正在运行的轮次时返回 `ErrBusy`，加业务状态码 `202015`；`Steer` 带 `Launch` 或 `Context` 时返回 `ErrInvalid`。
- 验收：普通对话的基线测试（16.2）不改期望值，全部通过；运行中再 `Send` 被拒、`active_turn_id` 不变（有测试）。

**17.2 启动配置和重启**

- 进程启动时用 `Launch`；没有 `Launch` 时沿用 session 上的 `instructions`。
- `Context` 拼进这一轮发给模型的输入，不写进 `message`。
- 为运行句柄记下 `Launch` 的指纹（包括技能的内容）。指纹变了时，关掉这个对话的进程，再用 `native_ref` 恢复启动。
- 环境变量的优先级和保留项按 9.3.26。
- 验收（用脚本化适配器）：
  - 改 `Launch`（包括只改技能）后的下一轮用新配置，而且是恢复启动；
  - 指纹不变时不重启；
  - `Context` 到了适配器的输入里，但不在 `message` 和事件里；
  - 用到保留项时 `Send` 和 `ValidateLaunch` 都报错。

**17.3 适配器**

- 按 9.3.26 的“继承后覆盖”表实现：
  - Claude：`CLAUDE_CONFIG_DIR`、登录变量、`settings.json`、全局技能的软链接、`--mcp-config`、`--allowedTools`；
  - Codex：`CODEX_HOME`、`auth.json` 软链接、按白名单生成的 `config.toml`、MCP 的 `env_vars` 和 `approval_mode`、`[[skills.config]] path`；带 HOME 的对话各用一个 app-server，计入空闲进程上限并回收，不带 HOME 的仍共用全局 app-server。
- 技能落盘：版本目录加软链接的原子替换、清单文件、旧版本在没有运行中进程时清理；按 HOME 加锁。
- 全局技能：关掉的和重名的不建软链接，已有的按清单删掉；Codex 的 `~/.agents/skills` 和自动安装到 HOME 的内置技能中，关掉的和重名的按路径禁用。
- `RuntimeSkills(provider)`：列出 `~/.claude/skills`，或者 `~/.codex/skills` 加 `~/.agents/skills`，返回名字、描述和路径。
- 回收器改成按连接判断是否独占进程；回收独占的 Codex 连接时停掉它的 app-server；`Stop` 停掉所有 app-server。
- 本机目录的位置可以注入，测试用临时目录代替。
- 验收：
  - 单元测试覆盖生成的参数、`config.toml`、技能和软链接，以及重名、关掉、取下、换版本时的处理；
  - 用真实的两个 CLI，在临时 HOME 里各跑一轮，确认：能登录；智能体的技能能被发现，关掉的全局技能不出现；一个测试用的 stdio MCP 服务（记忆子命令在阶段 18 才有）免确认调用成功，并收到按对话传的变量；改了配置后重启并恢复，历史还在；两个 Codex 对话同时运行、跨过令牌刷新时都不报 `agent_auth`（做不到稳定复现就在 PR 里说明）。

**整体验收**

- 运行 `make check` 和本阶段涉及的生成命令 `make mock`、`make wire`、`make gen-index`、`make gen-codes`、`make sqlc`。
- 临时 HOME 中的 Claude Code 2.1.329 和 Codex 0.170.0 均完成技能发现、stdio MCP 免确认调用、按会话传递环境变量和变更配置后的原生历史恢复。Codex 的技能列表中未启用指定的两类 runtime skill。两个并行的 Codex 对话在一个进程刷新令牌时和刷新后均完成轮次。
- PR 描述里有：每条验证命令的结果、真实 CLI 的验证记录（隐去密钥）、偏离方案的地方。

## 阶段 18：智能体模块（后端）

按 9.3.26 做 `biz/agent`：智能体、技能、记忆、记忆 MCP 服务、对话，以及对应的 RPC。界面见阶段 19。

**范围**

- 做：
  - `biz/agent` 改名为 `biz/provider`，连同 proto、app 和前端的 provider 目录；
  - 新的 `biz/agent`、`platform/store/agent`、`platform/agentmemory`、`platform/credential`、迁移 `0006`、`app/agent`；
  - proto 的四个服务和 `MemoryToolService`；
  - daemon 的 `mcp memory` 子命令；
  - 业务状态码 `206`；
  - 组装、模块文档、索引和本文档。
- 不做：界面，以及 9.3.26“以后”里的各项。

**执行须知**

- **先读**：沿用阶段 17 的代码和文档。做 18.3–18.5 时加读 multica 的 `server/internal/daemon/agentmemory/` 和 `memory_context.go`，记忆的规则和提示模板以 multica 为准。
- **分支和 PR**：分两个 PR。第一个用 `codex/agent-module-definitions` 完成 18.1–18.2，迁移 `0006` 一次建完表（包括对话表和游标计数器）。第二个用 `codex/agent-module-sessions` 做 18.3–18.5，复用这些表。
- **检查命令**：改了 proto 跑 `pnpm gen:proto`、`pnpm breaking:proto`；改了业务状态码跑 `make gen-codes`。
- **停下来问用户的情况**：和阶段 17 相同；另外，出现 9.8 没有的新词时也要停下来问。

**18.1 改名**

- 现在的 `biz/agent` 改名为 `biz/provider`，`prefixes.json` 的 `205` 跟着改。
- proto 的 `AgentService`（`ListAgents`、`ListModels`）改名 `ProviderService`（`ListProviders`、`ListModels`），`app/agent` 改名 `app/provider`，前端 `packages/data-service/src/agent-data` 改名 `provider-data`，并改掉它的使用方（如 `agent-catalog-manager.ts`）。
- 这是一次允许的 proto 破坏性改动：产品还没有用户，前端和 daemon 一起发布。`pnpm breaking:proto` 的报错在 PR 里说明。
- 行为不变。这一步要改前端，前端改完跑 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`。

**18.2 表和智能体、技能**

- 迁移 `0006`；智能体的新建、读取、更新、归档和恢复；技能的增删改查、挂载、暂停和全局技能开关；上传的头像走 `file_ref`。
- 保存智能体时用 `ValidateLaunch` 检查 `custom_args`、`custom_env`、`mcp_config`。
- 验收：
  - 名字、路径、描述长度、开场提示条数、保留项的校验；
  - 删除技能时从智能体上取下；
  - 发送时 `Launch.Skills` 和数据库一致，暂停的技能不在里面（有测试）。

**18.3 记忆**

- `platform/agentmemory`：文件存储、索引、FTS、回收站和 30 天的定时清理、冲突检测、同一个智能体的写入串行、快照文件。
- `biz/agent`：分类、路径和长度的规则；快照和提醒的内容；`Send` 提交后才更新已告知的状态；读不到时降级成 `(unavailable)`。
- 验收：
  - 对照 multica 的行为写测试：路径校验、title 和 description 的长度、正文不能为空且最多 8KB、`update` 的规则、快照最多 8KB 且先去最旧的、提醒的 `+ ~ -`、回收站的恢复和冲突、清空；
  - 进程重启、恢复会话后，快照不变；
  - 发送失败时，下一次仍然收到这次的提醒。

**18.4 对话**

- 新建、发送（记忆、组装 `Launch`）、steer、中断、回答交互（包括 detached 的）、改设置、第一次发送前改目录、改标题、归档、删除；
- `Observer`、`list_seq` 和推送；Starter 里的 `Recover`；归档的智能体只读。
- 验收：
  - 用脚本化适配器测：`Launch` 的内容、`Context` 的提醒、归属检查、运行中拒绝发送（`202015`）、发送后改目录被拒、换了 provider 后不带 `custom_args`、删除后两边都不留行、重启恢复、回答 detached 交互时带上 `Launch`；
  - 归档后不能发送、不能新建。

**18.5 记忆 MCP 服务**

- `platform/credential` 的密钥文件和 HMAC；`MemoryToolService` 和它单独的路由（不经过 Bearer 中间件）；`mcp memory` 子命令（在解析参数之前分派，使用官方 Go SDK 提供 stdio MCP，按环境变量里的地址和指纹通过 HTTPS 连回 daemon）。
- 验收：
  - 错误的令牌被拒；
  - 一个令牌只能读写一个智能体的记忆；
  - 对话删除后令牌失效；
  - 用真实的两个 CLI 各让智能体写一条记忆，确认没有弹确认、来源是这个对话、下一轮的提醒里有这一条。

**整体验收**

- 起一个隔离实例（9.7），用 `call` 走一遍：
  1. 建智能体和技能，挂上技能；
  2. 新建对话并发送；
  3. 智能体写入记忆；
  4. 下一轮收到提醒；
  5. 改指令后重启进程；
  6. 归档后只读。
- 第一个 PR 用隔离实例验收第 1 步、技能暂停和删除联动、智能体归档和恢复，并用测试验收 `SkillsForLaunch`。第二个 PR 跑完整流程，并用真实的 Claude Code 和 Codex 各走一遍第 2–5 步。脚本化 adapter 用场景匹配提醒，测试客户端代表这个脚本化对话调用 stdio 工具。真实 CLI 的进程重启以 supervisor 执行记录及恢复后的原生会话引用验证。
- PR 描述里有：每条验证命令的结果、偏离方案的地方。

## 阶段 19：智能体的界面（已实施）

按 design.md 的「智能体页面」和本文 9.10，1:1 复刻 chovy-multica 的智能体和技能页面。和智能体对话的界面不在本阶段。

**范围**

- 做：
  - daemon 的补充（9.10.10）；
  - `packages/ui` 的新组件（9.10.9）；
  - 五个 data-service（9.10.4）；
  - `packages/features/agent`；
  - ui-configuration 的 `resolveIcon` 和桌面端的页面注册（9.10.8）；
  - 模块文档、索引、design.md「共享组合」和本文档。
- 不做：和对话有关的部分（design.md「智能体页面」的「以后再做」）；multica 里只有云端才有的内容。

**依赖关系**

19.1 和 19.2 互不依赖，可以并行。19.3 等 19.1（要用新的 proto）。19.4 等 19.2 和 19.3。19.5 等 19.4（复用列表、详情和弹窗的写法）。

**执行须知**

- **先读**：`AGENTS.md`；design.md 全文，重点是「智能体页面」「页面模式」「容器与浮层选型」「共享组合」「状态记忆」；本文 7.6–7.12、9.3.26、9.8、9.9（写法参照）、9.10；chovy-multica `6503e9f55` 的 `packages/views/agents`、`packages/views/skills`、`packages/views/layout` 和 `packages/views/locales/zh-Hans`。
- **照着画，不搬代码**：尺寸、间距、字号从 multica 的类名换算成本项目的 token；没有对应档位的，先在 `packages/ui` 加档位。
- **脚手架**：新 feature 用 `pnpm new:feature`，新服务（含 data-service）用 `pnpm new:service`。
- **分支和 PR**：每个小节一个分支、一个 PR，按依赖顺序合入；分支名 `codex/agent-ui-<小节>`。
- **检查命令**：
  - 改 Go：`make check`；新增 Go 契约后 `make gen-index`；新增业务状态码后 `make gen-codes`。
  - 改 proto：`pnpm gen:proto`、`pnpm breaking:proto`（19.1 的破坏性改动在 PR 里说明）。
  - 改 TS：`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；改 `packages/ui` 再跑 `pnpm build:storybook`、`pnpm test:browser`。
- **停下来问用户的情况**：要改 design.md「智能体页面」或 9.10 已确认的做法；出现 9.8 和 design.md「术语」里没有的新词；要调整 lint 规则或加抑制。

**19.1 daemon 的补充**

- 开场建议改成 `{label, prompt}`（proto、biz 校验、新迁移）；开场建议和描述长度的状态码；`ReadMemory`、`ReadTrash` 的 `document`，`WriteMemoryDocument`，`GetMemoryIndex`；`ProviderRuntime.command`；`DaemonInfo.hostname`。
- 验收：
  - 开场建议的条数、长度和空白校验有测试，报新的状态码；
  - 新迁移的升级测试覆盖旧的字符串数据；
  - `WriteMemoryDocument` 对合法、缺字段、YAML 写坏、篡改时间和来源、冲突各有测试；
  - `GetMemoryIndex` 返回的索引和智能体运行时看到的一致。

**19.2 ui 组件**

- 9.10.9 的组件，每个都有单测、Storybook 示例、浏览器测试和视觉基线；可复用的组合写进 design.md「共享组合」并链接示例。
- Monaco 加进 `packages/ui` 的依赖，worker 在桌面端的打包里能加载（Electron 的 `app://` 协议）。
- 验收：Storybook 里逐个对照参考截图里同一个控件，版式、尺寸、间距一致，颜色按 token；`pnpm test:boundaries` 通过。

**19.3 data-service 和 feature 的逻辑**

- 五个 data-service，`packages/features/agent` 的服务、manager、model 和 job，ui-configuration 的 `resolveIcon`。先不写视图。
- 验收：9.10.11 里 data-service 和 feature 的测试全部通过；无界面启动测试能组装新服务和 job。

**19.4 智能体的页面**

- 智能体列表、创建流程、详情页、设置弹窗（含记忆），以及页面注册；删掉 `planned-pages.ts` 里的智能体。
- 验收：在隔离实例里走一遍——创建（含挂技能和草稿恢复）、改资料和执行配置、编辑指令、环境变量、自定义参数、MCP、暂停技能、关掉 Provider 自带的技能、记忆的编辑、冲突、删除、恢复和清空、复制一个、归档和恢复。按 9.10.11 对照各页面和交互状态。

**19.5 技能的页面**

- 技能列表、创建弹窗、详情、文件编辑、添加到智能体、删除。
- 验收：在隔离实例中走完创建技能、编辑主文件、增删附属文件、丢弃和保存修改、分配给多个智能体（含部分失败）及删除。按 9.10.11 对照各页面和交互状态。

**整体验收**

- 全部检查命令通过。
- 所有参考场景均有对应的 BatonAI 截图。浅色主题按 9.10.11 逐项比对，另行检查深色主题。
- PR 记录检查命令、截图归档、比对结果和偏离方案的地方。

## 阶段 20：子 session 的父子关系和委派

按 9.3.27 实现 agentrun 的父子关系和普通对话里的委派，前后端一起做。普通对话通过阶段 21 的配置统一发起子智能体。

**范围**

- 做：agentrun、`biz/agentconversation`、app、proto、`mcp delegation` 子命令；前端的 data-service、`agent-conversation` feature 和 `packages/ui` 的新组件；模块文档、索引和本文档。
- 不做：9.3.27“范围和顺序”里不做的几项；阶段 21 的内容。

**依赖关系**

```
20.0 实测 ─→ 20.1 agentrun ─→ 20.2 对话模块 ─→ 20.3 app、proto、子命令 ─→ 20.4 前端 ─→ 20.5 验证和文档
```

**20.0 实测**

- V20.1–V20.4（9.3.27“待验证”），结果写进 `docs/bootstrap-validation.md`。V20.1 不通过时按 9.3.27 的退回做法改，并在本节记下。

**20.1 agentrun**

- 迁移：`session` 加 `kind`、`parent_session_id`、`parent_item_id`、`running_delegations`，删 `source_session_id`、`source_turn_id` 和 `session_source`；`turn` 加 `interrupt_code`；`message` 加 `kind`。
- 契约：`Session`、`CreateInput.Parent`、`CreateResult`、`SessionInput.Kind`、`Interrupt` 的 `StopChildren`、`CancelChild`；条目类型 `delegation` 和它的字段、校验；`202016`。
- 行为：`Create` 带父 session 时校验父 session（`main`、这一轮在运行且没有中断请求），写 `final` 的入口条目并返回父 session 的事件；子 session 第一轮结束后另开任务收尾入口条目、回调父 session 的 owner，可以重复执行，启动时在所有 `Recover` 之后补跑；`Interrupt(StopChildren)`、`StopBackgroundTasks`、`CancelChild` 中断入口条目还在进行中的子 session 并记下 `interrupt_code`；Codex 共用 app-server 按线程传 MCP 配置、按线程记 `Launch` 指纹。
- 脚本化 adapter 能演出：派出、子任务完成、失败、随父停止、重启。

**20.2 `biz/agentconversation`**

- 迁移：`conversation` 加 `parent_conversation_id` 和索引。
- 主对话发出时带 `Launch`（委派的 MCP 服务、免确认工具、说明）；构造时注入 `httpserver`、`credential` 和可执行文件路径。
- `ListDelegationTargets`、`CreateDelegation`（显式传父对话的权限）、`ReadDelegation`、`CancelDelegation`，令牌校验和规则；`OnEvents` 里唤醒父对话（`202016` 不唤醒；启动阶段只入队并暂停）；`openTurn` 发出唤醒消息时现读结果放进 `Context`；`InterruptTurn` 用 `StopChildren = true`，队列的立即发送用 `false`；`StopBackgroundTasks` 包括子任务；摘要带 `running_delegations`；删除和归档的规则；`201013`–`201016`。

**20.3 app、proto 和子命令**

- `agent_conversation.proto`：`Conversation.parent_conversation_id`、`Message.kind`；新的 `DelegationToolService`。
- 照 `MemoryToolRoute`，在 `app/agentconversation` 上加 `DelegationToolRoute`（不经过 Bearer，只检查 Host），`app/server` 只负责挂载。
- `cmd/daemon` 在解析参数前分派 `mcp delegation`，`app/delegationmcp` 照 `app/memorymcp` 写。

**20.4 前端**

- data-service：`parentConversationId`、`Message.kind`、`delegation` 条目，样例和 zod 校验。
- `agent-conversation`：`delegation` 条目出卡片行；`batonai_delegation` 的工具调用不出行（失败的除外）；唤醒消息出通知行；主列表过滤子对话；子对话顶部显示来源；父对话有子任务在跑时可以停止。
- `packages/ui`：子任务卡片和通知行（先查 design.md 的共享组合），带 Storybook 和单测。

**20.5 验证和文档**

- 用 batonctl（9.7）起隔离实例：Claude 对话派给 Codex、Codex 对话派给 Claude 各一次，`watch` 看到入口条目、子对话、唤醒的一轮；`db` 核对 `session`、`conversation` 的新列。
- 停止和删除：父对话运行中停止、父对话空闲停止、`delegation_cancel`、删除父对话。
- 更新 `agentrun.md`、`agentconversation.md`、模块索引和本文档。

## 阶段 21：普通对话统一发起子智能体

Codex 和 Claude Code 的普通对话统一经 `batonai_delegation.delegation_create` 发起子智能体。Provider adapter 在普通对话关闭原生入口。已有对话续发时应用新的启动配置，保留历史。

交互参考 T3 Code 的平台委派。父对话展示子任务卡和状态，点击进入独立的子对话，子对话提供返回父对话的入口。子任务完成后沿用阶段 20 的唤醒机制。自定义智能体的会话另行接入。
