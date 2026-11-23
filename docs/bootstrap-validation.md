# 初始化实施与验收记录

2026-11-18，在 macOS arm64 上实施 `docs/build-plan.md`（当时是 `docs/architecture.md` 第 10 节）的阶段 0–6。分支：`codex/bootstrap-batonai`。

## 已实现的范围

- pnpm 10 + Turborepo，Electron 45.3.3 / electron-vite 6.0.0 / Vite 8.3.8 / React 19.3.1；TypeScript 7.0.2。
- Go 1.27.4 的 shared、daemon、server 三个独立 module；Wire、mockgen、本地 protoc 插件锁版本。
- 两份 GetInfo proto、Go/TS 生成代码、Buf lint 与 breaking 检查。
- daemon 随 Electron 启动和退出；就绪握手后才开窗口；受限 IPC 传递临时凭证，renderer 直接调用 Connect。
- loopback 地址限制、固定耗时 token 比较、Host 端口校验、精确来源 CORS、沙箱 preload、CSP 与 app 协议路径检查。
- Go/TS 模块边界检查、服务组装测试、AI 导航与模块索引生成。
- macOS arm64 DMG / ZIP 打包，daemon 放入 `Contents/Resources/bin/daemon`。

## 参考路径和迁移映射

方案：`docs/architecture.md` 第 7.4、9、10 节。源模块：`tutti-lab/web-package/packages/infra`，固定提交 `93d17705f44d9ca30c33267a8ff5dd8186393652`。读取了 DI 容器、注册表、描述符、父子容器、延迟服务、React context 和原有测试。

| 源概念                     | BatonAI 概念 / 处理                                          |
| -------------------------- | ------------------------------------------------------------ |
| `@tutti-os/infra`          | `@batonai/bedrock`，私有源码包                               |
| `createDecorator<T>('id')` | `createServiceId<T>()('id')`，携带字面量名称的服务标识       |
| 构造参数装饰器             | `static readonly deps = [...] as const`，构造函数保持普通 TS |
| 无类型 ServiceRegistry     | `ServiceRegistry<Have>`，内部另追踪本层已注册名称            |
| 装饰器位置对齐             | 静态参数前缀 + 按 deps 顺序解析服务                          |
| React 混合出口             | `di` 与 `di/react` 分离；main 不加载 React                   |
| `@/` 源包别名              | 包内相对路径                                                 |
| tsup / dist 出口           | exports 直接指向源码，由应用构建                             |
| 包含网络等基础模块的 infra | 保留全部基础模块；axios、React、lodash-es 仍是可选 peer      |

沿用基础模块职责、事件/释放机制、依赖图、循环检测、延迟创建和所有原有测试覆盖。重写标识、注册类型层、依赖声明、实例参数组装与包入口。构造函数依赖类型不符、缺依赖、重复注册、描述符类型不符、静态参数不符、子类沿用错误 deps，以及重复调用模块注册，均由 `@ts-expect-error` 类型反例验证。

父服务首次从子容器请求时，先转到服务所属容器解析依赖，避免子容器的覆盖污染父服务创建。新增运行时回归测试覆盖这一行为。

迁移还适配了严格数组索引检查、Vitest Mock 类型、Node 环境中可选 console profiling 和 scheduler 的最小结构类型。类型检查保留 strict 与 noUncheckedIndexedAccess。泛型 JobScheduler 的测试显式实例化类型参数。

这里迁移的是基础库和 React DI context，没有迁移源项目的页面、按钮、样式或图标。GetInfo 页面是新建的验证页，初始化当时尚未接入共享 UI 组件或样式。

## 保持的协议

| 边界         | 实际约定                                                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| daemon RPC   | `batonai.daemon.v1.DaemonService/GetInfo`                                                                                          |
| server RPC   | `batonai.server.v1.ServerService/GetInfo`                                                                                          |
| GetInfo 字段 | `version = 1`、`pid = 2`、`started_at = 3`；分别为 string、int64、Timestamp                                                        |
| 启动参数     | `--listen 127.0.0.1:0`、重复的 `--allowed-origin`；支持 log-level、exit-on-stdin-eof、version                                      |
| token        | 32 随机字节，环境变量 `BATONAI_DAEMON_TOKEN`，HTTP `Authorization: Bearer <token>`                                                 |
| ready stdout | 一行 JSON：event=ready、port、version、pid；普通日志仅写 stderr                                                                    |
| IPC          | 仅 `daemon:get-endpoint`，`IDesktopBridgeService.getDaemonEndpoint()` 返回 `{ baseUrl, wsUrl, token }`；校验顶层 sender frame 来源 |
| 浏览器来源   | 开发为实际 Vite origin，生产为 `app://batonai`                                                                                     |
| 退出码       | 0 正常、1 运行错误、2 配置错误                                                                                                     |
| 生命周期     | 正常退出先关闭 stdin 并 SIGTERM；强杀主进程后通过 stdin EOF 退出                                                                   |

原方案只定义了 GetInfo 响应的语义；本次为首份 proto 分配字段编号，没有修改已有对接协议。renderer 不直接连接 server。业务契约保持领域类型，与 proto 的转换位于 RPC handler。

## 阶段 0 结果

| 项目 | 证据和结论                                                                                                                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1   | `.tools/verify/wire` 下的独立工作区，`go tool wire gen` 对 `NewCache[string]` 报 `unknown pattern`；改为普通函数 `NewStringCache` 后生成、`go test` 通过。实际两个进程也已用 goforj/wire v1.3.1 生成成功。 |
| V2   | depguard 的包规则使用前缀或 `$` 精确匹配，不能直接表达通用的实现后缀和对应自身包；采用计划中的 arch-check。`pnpm test:boundaries` 实际写入违规 Go import，确认 `make lint` 失败。                          |
| V3   | Biome 的导入字符串限制不解析任意契约/实现归属；采用计划中的脚本，使用 TS 7 词法扫描器。相同反例脚本确认 `pnpm lint` 拒绝违规 TS import。                                                                   |
| V4   | `pnpm typecheck` 检查 main、preload、renderer 三份配置以及所有源码包，TS 7.0.2 通过。                                                                                                                      |
| V5   | `pnpm benchmark:di` 生成 200 个依次依赖的服务并链式注册，类型检查约 0.27–0.77 秒（包含 pnpm 启动），无须降低类型约束。                                                                                     |

## 验证命令与结果

| 命令 / 操作                    | 结果                                                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                 | 成功，生成根锁文件；仅允许 Electron 安装脚本。Buf 本体由平台依赖提供，无须开放其安装脚本。                                                    |
| `make check`                   | Wire 输出一致、模块索引一致、边界检查、三个 module 的 golangci-lint、Go race 测试通过。                                                       |
| `pnpm typecheck`               | 所有包和 Electron 三个目标通过。                                                                                                              |
| `pnpm test`                    | bedrock 323、core 1、desktop 10，共 334 个用例通过。包含原有 321 个基础库用例。                                                               |
| `pnpm lint`                    | Biome 检查与架构边界通过；迁入基础库仍有非阻断的显式 any、非空断言等警告，未全局关闭规则。                                                    |
| `pnpm test:boundaries`         | Go / TS 违规样例分别被 make lint / pnpm lint 拒绝，临时文件自动清理。                                                                         |
| `pnpm gen:proto` + `make wire` | 重复运行后生成文件无 diff。                                                                                                                   |
| `pnpm breaking:proto`          | 与 HEAD 中已提交的协议比较通过；可用 PROTO_BASE 指定分支/标签/提交。                                                                          |
| `pnpm build`                   | main ESM、沙箱 preload CommonJS、renderer 和 daemon 编译成功。                                                                                |
| 干净工作区                     | 从已提交版本建立独立工作区，`pnpm install --frozen-lockfile` 后直接运行 `pnpm dev` 成功，窗口显示真实 daemon 信息；已退出并清理临时工作区。   |
| `pnpm dev`                     | 实际 Electron 窗口显示 daemon 版本、进程号、启动时间；Vite 实测地址为 127.0.0.1:5173。                                                        |
| 生产页面                       | 实际窗口在 app://batonai/index.html 显示 GetInfo 结果。                                                                                       |
| `kill -9` 主进程               | 对本次启动的 Electron 实测，daemon 约 21 ms 退出。                                                                                            |
| 关闭窗口                       | 正常应用退出流程中，daemon 约 22 ms 退出。                                                                                                    |
| `lsof`                         | daemon 仅监听 IPv4 127.0.0.1 的随机端口。                                                                                                     |
| desktop dist                   | 生成 DMG 与 ZIP；校验并只读挂载 DMG，从其中启动应用，窗口显示 GetInfo；进程路径确认为 Contents/Resources/bin/daemon。完成后已退出并卸载镜像。 |

Go 测试包含缺失/错误 token、错误 Host 和端口、拒绝来源/方法/header 的 CORS、就绪 JSON、实际 JSON Connect 请求、stdin EOF、非 loopback 地址拒绝与配置退出码。desktop 测试覆盖所有服务可创建、IPC 来源、路径穿越/符号链接、正常/非法握手、10 秒启动超时、spawn 失败和 daemon 意外退出。

## 兼容处理与未覆盖范围

- 为了三个 Go module 分别运行 tidy 和独立构建，在 daemon/server 的 go.mod 中加入 shared 的本地 replace，工作区内仍使用同一份 shared 源码。
- Electron 45 已移除 npm postinstall 下载，electron-vite 6 却仍直接读取 path.txt。干净工作区实际复现 Electron uninstall 后，dev / preview 脚本先 require 官方 electron 包，触发它的首次下载，再运行 electron-vite。
- TS 7 不再提供旧 Compiler API；边界脚本使用它提供的词法扫描接口。注册类型测试继续使用 TS 7，没有降级。
- 架构检查脚本是方案预定的兼容路线，未假称 depguard/Biome 原生表达了所有边界；未来引入路径别名时应扩展解析与反例。
- Turbo 缓存显式包含依赖源码、公共配置与锁文件；构建入口先计算 VERSION / COMMIT，让缓存随源代码修订变化。
- Vite 开发服务器使用开发 nonce 和 HMR WebSocket 白名单；生产页面只允许 self 与 loopback HTTP，不允许内联脚本。
- DMG 中的应用已实测直接运行，没有向系统 Applications 目录安装或替换现有应用；签名、公证、自动更新和其他平台仍不在第一版范围。
- 没有实现账号、数据库、智能体业务、daemon-server 实际连接、Web 应用或 CI。
- 性能与退出时延来自本机单次/少量实测，并非压力或长时间稳定性测试。

## 阶段 15 的 agent 对话验证

| 环境                | 操作                                                                                                       | 结果                                                                                                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scripted adapter    | 用 `batonctl up` 启动隔离实例，订阅列表和对话，上传并导入图片，提交、回答授权、排队、steer、中断、恢复队列 | 收到订阅确认和逐条资源事件。图片按内容去重，范围请求返回对应字节。无效 file key 返回 401，超出文件长度的 Range 返回 416。中断后队列暂停，恢复后发出队首。SQLite 中有两轮 `completed` 和一轮 `interrupted`。 |
| Scripted adapter    | 在有空等授权和排队消息时停止实例，用同一 home 重新启动                                                     | 原轮次为 `interrupted`，交互继续为 `pending` 且带 `detached`，队列保持暂停。回答后创建新轮次。删除后对话行数为 0。查到中断请求的 trace，证据包含 manifest、daemon 日志、调用和 WebSocket 帧。               |
| Claude Code 2.1.329 | stream-json 接连发送两轮，用 `apply_flag_settings` 在轮次间从 Sonnet/low 切到 Opus/high/fast               | 控制请求和两轮均成功，模型使用记录包含切换后的 Opus。初始化响应带 `supportedEffortLevels` 和 `supportsFastMode`。                                                                                           |
| Codex 0.170.0       | app-server 在同一线程用 `turn/start` 从 gpt-6.2-sol/low/default 切到 gpt-6.2-astra/high/priority           | 两轮完成。模型列表返回对象形式的 `supportedReasoningEfforts` 和档位。后台命令轮询用 `terminalInteraction` 引用原条目和 `processId`，结束事件也沿用原条目。                                                  |
| 两个真实 provider   | 在隔离目录发起需要授权的操作，在请求待回答时停止原生进程，然后恢复原会话                                   | Claude Code 的 `--resume` 和 Codex 的 `thread/resume` 均接受新一轮输入并完成。                                                                                                                              |
| 两个真实 provider   | 在真实 daemon 实例走两个普通轮次、拒绝授权，随后在另一轮待授权时 steer 并中断                              | 两家普通轮次和拒绝授权后的轮次均完成，中断轮次均为 `interrupted`。本次 Codex 实例通过临时启动配置使用 `on-request` 和 `read-only`。                                                                         |

Claude Code 在一轮已结束后收到普通 stream-json 用户消息会开始下一轮。BatonAI 在已处理结束事件时拒绝 steer 并允许前端回退到 `Submit`。CLI 结束与 daemon 读取结束通知之间的边界竞态未做确定性复现。

## 阶段 20 的实测（2026-11-23）

用一个最小的 stdio MCP 探针（工具 `whoami` 返回环境变量 `PROBE_ID`，工具 `fail` 返回 `isError: true`）验证 9.3.27 的前提。

| 编号  | 环境                | 操作                                                                                                                                                     | 结果                                                                                                                                                                                                      |
| ----- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V20.1 | Codex 0.170.0       | 同一个 app-server 上 `thread/start` 两个线程，`config` 分别传 `mcp_servers.probe`（`env` 直接写 `PROBE_ID=A`、`B`），用 `mcpServer/tool/call` 按线程调用 | 两个线程分别拿到 `A`、`B`，按线程的 MCP 配置可用。                                                                                                                                                        |
| V20.1 | Codex 0.170.0       | 线程 A 跑完一轮后 `thread/fork`：不带 `config`；带 `config`（`D`）；不带 `config` fork 后 `thread/unsubscribe` 再带 `config`（`C`）`thread/resume`       | 不带 `config` 的 fork 没有这个 MCP 服务（`unknown MCP server`），不会继承源线程的令牌；带 `config` 的 fork 拿到 `D`；resume 后拿到 `C`；源线程仍是 `A`。没有 turn 的线程不能 fork（`no rollout found`）。 |
| V20.1 | Codex 0.170.0       | `tools.<tool>.approval_mode = "approve"` 只配给其中一个工具，默认授权策略下让模型调用                                                                    | 配了的工具直接调用；没配的需要授权（策略为 `never` 时失败：`MCP tool call requires approval`）。                                                                                                          |
| V20.2 | Claude Code 2.1.329 | 没有 HOME 的 `claude -p` 加 `--mcp-config` 一项探针                                                                                                      | `init` 里同时有用户本机的 `multica-verification` 和 `probe`，都是 `connected`。                                                                                                                           |
| V20.4 | Codex 0.170.0       | 模型调用返回 `isError: true` 的工具                                                                                                                      | `mcpToolCall` 条目 `status: failed`，`error` 为空，`result` 带原文。现有映射（`codexItemStatus`）记成 `failed`。                                                                                          |
| V20.4 | Claude Code 2.1.329 | 同上，`--allowedTools` 放行两个工具                                                                                                                      | `tool_result` 带 `is_error: true`。MCP 工具先经 ToolSearch 查到再调用（`tool_reference`），和 9.3.26 的“工具延迟加载”一致。                                                                               |

V20.3 在 20.5 的端到端验证里做（2026-11-23，隔离的 batonlab 实例，真实 provider）：

- Claude Code 父对话派 Codex 子任务：父对话派出后结束本轮；子任务完成后唤醒消息开新的一轮，父对话读附上的结果并验收文件内容，通过。
- Codex 父对话派 Claude（haiku）子任务写 `hello.txt`：父对话回复“交给 Claude Haiku”后结束本轮；唤醒消息“子任务「…」已完成”开第二轮，父对话检查文件内容为 `hi from claude` 后结束。子 session 只有第一轮，状态 completed。日志没有新增的错误。
