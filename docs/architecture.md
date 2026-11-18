# BatonAI 架构方案

> 一个主智能体调度多个子智能体（“one agent conducts the rest”）。
> 本文档记录项目骨架阶段已经确定的技术方案，后续变更请同步更新。

## 0. 背景与当前状态

**产品**：BatonAI 基于 SuperAgent 的架构思想，以“对话”和“任务”两种形式帮用户做事。任务系统只需要调度一个主智能体，由它在底层调度子智能体完成任务。名字取自乐队指挥的指挥棒（baton）。没有用 “SuperAgent”，因为它和 npm 上流行的 HTTP 库 `superagent` 重名。

**当前状态**：项目骨架已落地，详见 [实施与验收记录](bootstrap-validation.md)。

- pnpm/Turbo workspace、三个 Go module、Protobuf/Connect 生成代码和 Wire 组装已提交。
- bedrock 已按本方案迁移为 `static deps` 与类型化注册表，保留原有基础模块和测试。
- Electron 开发模式、生产 `app://` 页面与 DMG 内的应用均已实测接通 daemon。
- 第一版范围仍以第 11 节为准，尚未实现业务智能体系统。

## 1. 技术选型

| 部分                       | 选型                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------- |
| JS 仓库管理                | pnpm 10 workspace + Turborepo 2.11（只管 `apps/`、`packages/`）                        |
| 桌面端                     | Electron 45 + electron-vite 6 + Vite 8（Rolldown）+ React 19                           |
| 安装包打包                 | electron-builder 26                                                                    |
| Web 端                     | 暂不做，预留 `apps/web`                                                                |
| 服务端 / daemon / 共享代码 | Go 1.27.4，三个独立 module，用 `go.work` 关联                                          |
| 接口                       | Protobuf + Connect：Go 端 connect-go 1.21，TS 端 connect-es 2.3、protobuf-es 2.17      |
| 代码生成                   | buf 1.75（npm 开发依赖）；Go 插件用 `go tool` 锁在 `shared/go.mod`                     |
| Go 依赖注入                | goforj/wire v1.3.1（google/wire 的维护分支，编译前生成代码，见第 7 节）                |
| TS 依赖注入                | `@batonai/bedrock` 的 di 模块（复制自 tutti-lab/web-package，VS Code 风格，见第 7 节） |
| TypeScript                 | 7.x                                                                                    |
| 代码检查与格式化           | TS：Biome；Go：golangci-lint（含 depguard）                                            |

### 1.1 版本清单（2026-11-18 时的最新稳定版）

| 类别       | 包                                                                                   | 版本                             |
| ---------- | ------------------------------------------------------------------------------------ | -------------------------------- |
| 桌面端     | electron / electron-vite / vite / electron-builder                                   | 45.3.3 / 6.0.0 / 8.3.8 / 26.18.0 |
| React      | react / react-dom / @vitejs/plugin-react                                             | 19.3.1 / 19.3.1 / 6.3.0          |
| 工具       | turbo / typescript / @biomejs/biome / vitest                                         | 2.11.11 / 7.0.2 / 2.6.8 / 5.1.0  |
| 接口（TS） | @connectrpc/connect、connect-web / @bufbuild/protobuf、protoc-gen-es / @bufbuild/buf | 2.3.0 / 2.17.0 / 1.75.0          |
| 接口（Go） | connectrpc.com/connect / google.golang.org/protobuf / connectrpc.com/cors            | v1.21.1 / v1.36.12 / v0.1.0      |
| Go 工具    | github.com/goforj/wire / go.uber.org/mock（mockgen）/ golangci-lint                  | v1.3.1 / v0.6.0 / v2.15.0        |
| 运行环境   | Go / Node / pnpm                                                                     | 1.27.4 / ≥ 22.12（本机 24）/ 10  |

**说明**

- Go 的工具（wire、mockgen、protoc 插件）都用 `go.mod` 的 `tool` 指令锁定版本，通过 `go tool` 运行，不需要全局安装。
- golangci-lint 官方不推荐用 `tool` 指令安装，所以由 Makefile 安装到项目的 `.tools/bin/`（已加入 `.gitignore`）。本机现有的 v2.12 是用 Go 1.26 编译的，可能检查不了 Go 1.27 的代码。

## 2. 目录结构

`server/`、`daemon/`、`shared/` 是纯 Go 目录，不放任何 JS/TS 文件（包括 `package.json`）。

```
batonai/
├── AGENTS.md                     # AI 导航入口（见第 8 节）
├── CLAUDE.md                     # 只有一行 @AGENTS.md
├── docs/architecture.md          # 本文档
├── apps/desktop/                 # @batonai/desktop（Electron）
├── packages/
│   ├── bedrock/                  # @batonai/bedrock：依赖注入、事件、dispose、调度器等基础库（见 7.4）
│   ├── proto/                    # @batonai/proto：生成的 TS 代码，提交到仓库
│   ├── core/                     # @batonai/core：服务契约与实现（如 IDaemonClient）、业务逻辑
│   ├── ui/                       # @batonai/ui：共享 React 组件
│   └── tsconfig/                 # @batonai/tsconfig：base / react / node 三份配置
├── proto/                        # .proto 源文件 + buf.yaml / buf.gen.yaml
│   └── batonai/{daemon,server}/v1/
├── shared/                       # github.com/chovy-ai/batonai/shared
│   └── gen/batonai/...           # 生成的 Go 代码，提交到仓库
├── daemon/                       # github.com/chovy-ai/batonai/daemon
│   ├── cmd/daemon/{main.go,wire.go,wire_gen.go}
│   └── internal/<module>/{<module>.go, <module>impl/, <module>test/}
├── server/                       # github.com/chovy-ai/batonai/server
│   ├── cmd/server/{main.go,wire.go,wire_gen.go}
│   └── internal/<module>/{<module>.go, <module>impl/, <module>test/}
├── bin/                          # 编译出的 daemon、server（不提交）
├── .tools/                       # 项目内安装的 golangci-lint（不提交）
├── go.work
├── Makefile                      # Go 这边的统一入口
├── package.json                  # JS 这边的统一入口
├── pnpm-workspace.yaml           # 只包含 apps/* 和 packages/*
└── turbo.json
```

**Go 和 JS 唯一的交叉点**：desktop 运行时需要 daemon 二进制。根 `package.json` 里的 `build:daemon` 脚本执行 `go build -C daemon -o ../bin/ ./cmd/daemon`，在 `turbo.json` 中注册为根任务 `//#build:daemon`（声明 Go 文件作为输入、`bin/daemon` 作为输出，以便缓存），desktop 的 `dev`、`build` 依赖它。

**内部包的引用方式**：前端内部包不单独构建，`package.json` 的 `exports` 直接指向 TS 源码，由 Vite 编译，改完立即生效。

### 2.1 依赖方向

```
Go：
  shared ← server          server 和 daemon 互相不能 import，
  shared ← daemon          它们之间只通过 proto 定义的 Connect 接口通信

TS：
  bedrock ← core ← apps/desktop
  bedrock ← ui   ← apps/desktop     ui 不依赖 core 的实现，只通过 useService 拿接口
  proto   ← core
```

**跨进程的契约**

| 两端              | 契约                                                                  |
| ----------------- | --------------------------------------------------------------------- |
| 渲染进程 ↔ daemon | `proto/batonai/daemon/v1/*.proto`                                     |
| daemon ↔ server   | `proto/batonai/server/v1/*.proto`                                     |
| 渲染进程 ↔ 主进程 | TS 接口 `IDesktopBridge`：preload 用 `contextBridge` 暴露，主进程实现 |

**shared 里放什么**：server 和 daemon 都要用的东西，包括生成的 proto 代码、通用契约（配置、可观测性等）、通用部件的 `ProviderSet`。两边各自的业务模块不放进 shared。

## 3. 接口与代码生成

```
proto/*.proto ──buf generate──┬─ protoc-gen-go          → shared/gen/      （Go 消息类型）
                              ├─ protoc-gen-connect-go  → shared/gen/      （Go 服务端和客户端）
                              └─ protoc-gen-es          → packages/proto/  （TS 类型和服务定义）
```

- `pnpm gen:proto`：先 lint，再生成代码。
- `pnpm breaking:proto`：与 git 中上一版对比，检查不兼容变更。daemon 和 server 会各自升级，旧版 daemon 连新版 server 的情况一定会出现，所以这个检查必须保留。
- 生成代码提交进仓库，不跑代码生成也能编译。
- 渲染进程**只连 daemon**，不直连 server。

**工具细节**

- buf 和 `protoc-gen-es` 是根目录 `package.json` 的开发依赖；Go 的两个插件在 `buf.gen.yaml` 里用 `go tool protoc-gen-go` 等方式调用，版本锁在 `shared/go.mod`。生成代码不需要联网，也不依赖 Buf 的远程服务。
- protobuf-es v2 起，`protoc-gen-es` 一个插件就能生成服务定义，不再需要单独的 Connect 插件。

**proto 约定**

- 包名：`batonai.daemon.v1`、`batonai.server.v1`。
- 第一版示例接口：`batonai.daemon.v1.DaemonService/GetInfo`（返回版本、进程号、启动时间，用来验证整条链路）、`batonai.server.v1.ServerService/GetInfo`。

**为什么选 Protobuf + Connect（而不是 OpenAPI）**

- 一份 `.proto` 同时生成 Go 和 TS，三端类型严格一致；字段编号让新旧版本兼容的规则很清楚。
- daemon 和 server 之间（Go 对 Go）用二进制编码更快，还能用双向流（长连接收任务、回传实时日志）。
- 前端和 daemon 之间性能差别不大；同一个接口同时支持 JSON 和二进制，开发时可以用 JSON 调试。

## 4. Electron 与 daemon 的生命周期

1. 主进程申请单实例锁，生成 32 字节随机 token。
2. 启动 daemon（开发：`bin/daemon`；打包后：`Resources/bin/daemon`），参数 `--listen 127.0.0.1:0 --allowed-origin <页面来源>`，token 通过环境变量 `BATONAI_DAEMON_TOKEN` 传入。
3. daemon 就绪后往 stdout 输出一行 `{"event":"ready","port":N,"version":"..."}`。主进程最多等 10 秒，超时则弹窗报错并退出。
4. 主进程创建窗口；渲染进程通过 `ipcRenderer.invoke('daemon:get-config')` 获取地址和 token（主进程校验请求来源）。不用 `additionalArguments`，避免 token 出现在进程命令行中。
5. 渲染进程用 `@batonai/core` 创建 Connect 客户端，自动带 `Authorization: Bearer <token>`。
6. 退出：正常退出时主进程关闭 daemon 的 stdin，再发 SIGTERM（Windows 直接结束进程），最多等 5 秒；主进程崩溃时 daemon 读到 stdin EOF 后自行优雅退出。

## 5. 本机安全

- daemon 只监听 `127.0.0.1`。
- 每个业务请求都校验 token，使用固定耗时比较；浏览器预检不带 token，但仍严格校验 Host、来源、请求方法和请求头。
- 校验 Host 头必须是 `127.0.0.1:<端口>` 或 `localhost:<端口>`，防 DNS 重绑定。
- CORS 只放行启动参数传入的来源（开发：Vite 地址；生产：`app://batonai`）。
- 页面 CSP 只允许连接 `'self'` 和 `http://127.0.0.1:*`。
- 渲染进程开启沙箱和上下文隔离，关闭 Node 集成。

## 6. 开发与构建命令

| 命令                                     | 作用                                             |
| ---------------------------------------- | ------------------------------------------------ |
| `pnpm dev`                               | 先编译 daemon，再启动 electron-vite 开发模式     |
| `pnpm build`                             | 编译 desktop（含 daemon）                        |
| `pnpm --filter @batonai/desktop dist`    | 打出当前平台安装包，daemon 放进 `Resources/bin/` |
| `pnpm typecheck` / `pnpm lint`           | TS 类型检查 / Biome 检查                         |
| `make build` / `make test` / `make lint` | Go 编译 / 测试 / golangci-lint                   |
| `make wire` / `make wire-check`          | 重新生成 `wire_gen.go` / 检查生成代码是否最新    |
| `make gen-index`                         | 生成 AGENTS.md 中的模块索引（见第 8 节）         |

## 7. 模块设计与依赖注入

### 7.1 原则

**模块之间只依赖契约（接口），不依赖实现。** 目的：

- AI 或开发者想了解相邻模块的能力时，只读接口文件即可，减少阅读量（对 AI 来说就是减少 token 消耗）。
- 需要看实现时，可以按固定规律一次找到。
- 边界由 lint 强制保证，读到的接口就是全部能力，不存在绕过接口的调用。

### 7.2 Go：契约包 + 实现包

每个对外提供能力的模块拆成两个包：

```
daemon/internal/
├── session/                  # 契约包
│   └── session.go            # 包注释、interface、入参出参类型、错误
├── session/sessionimpl/      # 实现包
│   ├── service.go
│   └── wire.go               # ProviderSet
└── agent/agentimpl/          # 只 import session，不 import sessionimpl
```

契约包示例：

```go
// Package session 负责会话的创建、恢复和持久化。
package session

// Service 管理会话生命周期。所有方法并发安全。
type Service interface {
	// Create 创建新会话。workspace 不存在时返回 ErrWorkspaceNotFound。
	Create(ctx context.Context, in CreateInput) (*Session, error)
}
```

实现包示例：

```go
package sessionimpl

var _ session.Service = (*Service)(nil) // 编译期断言，也是 grep 实现的锚点

var ProviderSet = wire.NewSet(New, wire.Bind(new(session.Service), new(*Service)))
```

约定：

- 构造函数的参数**只能是接口**（如 `sessionimpl.New(store session.Store, agents agent.Service)`），不能接收其他模块的具体结构体。构造函数返回具体结构体，用 `wire.Bind` 绑定到接口，方便实现包自己测试时直接用具体类型。
- 契约包只放接口、领域类型和错误，**不引用 proto 生成的类型**。与 proto 类型的转换放在 Connect 处理层（handler），业务模块和通信协议互不影响。
- 测试用 mockgen（`go.uber.org/mock`，`go tool` 锁版本）给契约接口生成 mock，放在 `<module>/<module>test/`，供其他模块写测试用。
- 契约文件名与包名相同：`<module>/<module>.go`；实现包名为 `<module>impl`。
- 契约文件的注释必须写清楚：输入输出含义、可能返回的错误、并发安全性、副作用。这是“只读接口就够”的前提。
- 每个实现类型都要有 `var _ <契约>.<接口> = (*T)(nil)` 断言。
- 只有一两个函数的小模块可以不拆。

### 7.3 Go 依赖注入：goforj/wire

- 使用 `github.com/goforj/wire` v1.3.1（google/wire 的维护分支，用法兼容，支持 `go.work`），通过 `tool` 指令锁在 `daemon/go.mod`、`server/go.mod`，用 `go tool wire gen -generate_command="go tool wire" ./...` 生成。
- 只有 `cmd/*/wire.go`（`//go:build wireinject`）汇总各 `*impl.ProviderSet`；生成的 `wire_gen.go` 提交进仓库，它就是一份可直接阅读的全局依赖组装图。
- 注意事项：
  - 原版 google/wire 已于 2025-08 归档，所以选用维护分支。
  - 原版 google/wire v0.7.0 实测**不支持泛型构造函数**（如 `NewCache[string]` 报 `unknown pattern`），参数和返回值可以是实例化后的泛型类型。goforj/wire v1.3.1 已在本项目 Go workspace 下实测：直接引用泛型构造函数同样报 `unknown pattern`，普通构造函数包装后生成和编译均通过。按“不支持直接泛型构造函数”来写代码：需要泛型的地方包一层非泛型构造函数，比如 `func NewSessionCache() *Cache[string] { return NewCache[string]() }`。
  - wire 只负责构造对象，不管启动和关闭：
    - 关闭：构造函数返回 `(T, func(), error)`，wire 自动合并清理函数，并按创建的反向顺序执行。
    - 启动：在 `main.go` 中手动启动服务、输出就绪信息、监听信号和 stdin EOF，最后调用清理函数。
  - 构造函数里不要做有副作用的事（监听端口、启动 goroutine 等），这些放到 `main.go` 的启动阶段。

### 7.4 TS：bedrock（VS Code 风格的依赖注入）

**来源**：`tutti-lab/web-package` 的 `packages/infra`（提交 `93d1770`），复制到 `packages/bedrock`，包名改为 `@batonai/bedrock`。

- 原仓库是私有仓库，没有 LICENSE 文件，`package.json` 写的是 MIT、作者 Tutti Lab。已确认可以复制进 BatonAI。
- 原仓库只有一个包 `packages/infra`；根目录 README 只有一行标题，不复制。
- 在 `packages/bedrock/README.md` 注明来源仓库、提交号和 MIT 许可。
- 除了 di，event、dispose、async、scheduler 等模块全部保留。network 模块（依赖 axios）我们用不上（接口走 Connect），按“整个仓库复制”保留。

> **本节列出的所有改造（下表、`static deps` 改造、“bedrock 要改的文件”、单元测试和类型测试）都要做**（2026-11-18 确认），按“实施顺序”执行，对应搭建计划的阶段 3（见 10 节）。

**复制时必须做的改造**（不改的话在我们的技术栈里会出问题）

| 改动                                                                                                                                                 | 原因                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `exports` 改为指向 `src/*/index.ts`；去掉 tsup 构建、`dist`、`typesVersions`、`publishConfig`、`.npmignore`、`prepublishOnly`；标记 `private: true`  | 和其他内部包一样由 Vite 直接编译源码                                                                      |
| 把 `@/xxx` 路径别名（共 59 处）改成相对路径                                                                                                          | 以源码形式被 desktop 引用时，`@/` 会被解析成 desktop 自己的别名                                           |
| 拆分 React：`@batonai/bedrock/di` 只导出 `index.common.ts`（不含 React）；新增 `@batonai/bedrock/di/react` 导出 `InstantiationContext`、`useService` | 原来的 `di/index.ts` 会一起导出 React 代码，主进程一引入就把 React 带进来                                 |
| tsconfig 继承 `@batonai/tsconfig`，保留 `useDefineForClassFields: false`；删除 `experimentalDecorators`、`emitDecoratorMetadata`、`baseUrl`          | 依赖声明改成 `static deps` 后不再需要装饰器（见下文）；代码没有用 reflect-metadata；TS 7 已移除 `baseUrl` |
| di 模块的依赖声明从参数装饰器改为 `static deps`，注册表改为带类型的 `ServiceRegistry<Have>`                                                          | 让依赖错误在编译时发现，详见下文“依赖声明：static deps”                                                   |
| vitest 1.0.1 → 5.1.0，TypeScript 5.0 → 7，eslint/prettier → Biome；删除包内的 `pnpm-lock.yaml` 和 `.eslintrc.js`                                     | 与整个仓库统一                                                                                            |
| react、axios、lodash-es 保持为可选的 peer 依赖                                                                                                       | 只有 `di/react`、network、lodash-es 模块用到                                                              |

**各进程怎么用**

| 进程     | 用法                                                                                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 渲染进程 | `ServiceRegistry` 注册服务 → 创建 `InstantiationService` → React 根组件外包 `<InstantiationContext>` → 组件里 `useService(IXxx)`                                                          |
| 主进程   | 只用不含 React 的 `di` 入口。服务包括 `IDaemonProcessService`（启动 daemon、握手、退出）、`IWindowService`、`IProtocolService`、`ILifecycleService`；退出时用 bedrock 的 dispose 统一释放 |
| preload  | 不用依赖注入，只用 `contextBridge` 暴露几个函数                                                                                                                                           |

服务放置：跨平台的服务（契约和实现）放 `packages/core`，以后 Web 端可以直接复用或替换实现；只属于桌面端的服务放 `apps/desktop/src/{main,renderer}/services/`。测试时用 `ServiceCollection` 注册假实现替换真实服务。

**目录约定**

```
packages/core/src/daemon-client/
├── daemon-client.interface.ts   # 契约：IDaemonClient 标识 + 接口 + 相关类型
├── daemon-client.ts             # 实现：class DaemonClient implements IDaemonClient
└── index.ts                     # 只导出契约
packages/core/src/register.ts    # registerCoreServices(registry)：唯一碰实现的导出
apps/desktop/src/{main,renderer}/services.ts   # 各进程的组装入口
```

```ts
// daemon-client.interface.ts（契约）
export interface IDaemonClient extends BrandedService {
  getInfo(): Promise<GetInfoResponse>;
}
export const IDaemonClient = createServiceId<IDaemonClient>()('daemonClient');

// daemon-client.ts（实现）
export class DaemonClient implements IDaemonClient {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [ILogger, IDesktopBridge] as const; // 依赖清单，固定写在类的第一行
  constructor(
    private readonly logger: ILogger, // 普通构造函数，只依赖接口
    private readonly bridge: IDesktopBridge,
  ) {}
}

// packages/core/src/register.ts：在参数类型里声明“需要外部先提供 desktopBridge”
export const registerCoreServices = defineModule(
  (r: ServiceRegistry<'instantiation' | 'desktopBridge'>) =>
    r.register(ILogger, Logger).register(IDaemonClient, DaemonClient),
);

// apps/desktop/src/renderer/services.ts（组装入口）
const registry = registerCoreServices(new ServiceRegistry().register(IDesktopBridge, Bridge));
```

- 构造函数的参数**只能是接口**。
- 服务标识和接口同名（`IXxx`），名字字符串用接口名去掉 `I` 后的小驼峰形式；接口继承 `BrandedService`，防止普通对象被当成服务注入；实现类用 `declare readonly _serviceBrand: undefined`。
- 父子容器：`container.childRegistry()` 注册子容器的服务，再 `container.createChild(registry)`。
- React：`<InstantiationContext>` 包住根组件，组件里用 `useService(IXxx)`。
- `package.json` 的 `exports` 只暴露契约入口和 `registerXxx` 注册函数。

**容器的语义（和 VS Code 一致）**：服务在**注册它的那个容器**里创建。注册在父容器的服务，即使从子容器获取，用的也是父容器的依赖；子容器覆盖的依赖只对注册在子容器（或其后代）里的服务生效。所以按窗口、按会话区分的服务要注册在对应的子容器里。

#### 依赖声明：static deps

原版 bedrock 用参数装饰器声明依赖（`constructor(@ILogger logger: ILogger)`）。实测（TS 7.0.2、Vite 8.3.8、Vitest 5.1.0、Biome 2.6.8）发现以下问题，所以改成 `static deps`：

| 问题                                                             | 原版（参数装饰器）                      | 改造后（static deps）                        |
| ---------------------------------------------------------------- | --------------------------------------- | -------------------------------------------- |
| 注册的实现和标识类型不符                                         | ✅ 编译报错                             | ✅ 编译报错                                  |
| 声明的依赖和参数类型对不上（`@IDaemon x: ILogger`）              | ❌ **运行时注入错误的服务，而且不报错** | ✅ 编译报错                                  |
| 缺少依赖                                                         | ❌ 运行时才报错                         | ✅ 编译报错：`{ 缺少依赖: "desktopBridge" }` |
| 通过 `SyncDescriptor` 注册不匹配的实现                           | ❌ 检查不出                             | ✅ 编译报错                                  |
| 同一个 id 重复注册或重复声明                                     | ❌ 不报错                               | ✅ 编译报错：`{ 重复注册: "logger" }`        |
| 父容器的服务依赖只有子容器才有的服务                             | ❌ 运行时才报错                         | ✅ 编译报错                                  |
| 子类改了构造函数却沿用父类的依赖                                 | ❌                                      | ✅ 编译报错                                  |
| `createInstance` 的静态参数类型                                  | ⚠️ 部分检查                             | ✅ 由构造函数推断                            |
| 需要旧式装饰器（`experimentalDecorators`、Biome 的 unsafe 开关） | 需要，以后可能要迁移                    | 不需要                                       |

改造后的类型层已用原型在 TS 7.0.2 上验证：以上错误写法都能编译报错，报错原因也逐条核对过，正常写法都能通过。原版其余能力实测正常：Vite 8 能正确处理参数装饰器；Vitest 5 下自带的 58 个测试文件、321 个用例全部通过。

**对写服务的人来说，变化只有三处**

1. 每个服务类多一行 `static readonly deps = [...] as const`，构造函数参数去掉装饰器。
2. 声明标识：`createDecorator<IXxx>('xxx')` 改成 `createServiceId<IXxx>()('xxx')`（多一对括号，名字要保留成字面量类型）。
3. 包的注册函数用 `defineModule` 包一层，在参数类型里写明需要外部先提供的服务。

`useService`、父子容器、`createInstance`、延迟创建、按归属释放、`invokeFunction` 的用法都不变。

**写法规则**

- `deps` 必须加 `as const`。
- 构造函数参数顺序：先写静态参数，再按 `deps` 的顺序写注入的服务。
- 注册必须链式调用，或者用新变量接住返回值：每注册一次，注册表的类型就会变，只调用 `r.register(...)` 不接返回值，类型信息就丢了。

**编译时仍然发现不了的情况**：`useService(IXxx)`、`accessor.get(IXxx)`、在服务内部调用 `createInstance`。这些地方编译器不知道运行时用的是哪个容器、里面注册了什么，所以要保留“所有服务都能创建”的单元测试：对每个进程的组装入口，逐个创建注册的服务。

**bedrock 要改的文件**

| 文件                                    | 改动                                                                                                                                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `di/base.ts`                            | `createDecorator` 改为 `createServiceId<T>()('name')`，标识带上名字的字面量类型；删除参数装饰器和 `$di$dependencies` 相关代码；`getServiceDependencies(ctor)` 改为读 `ctor.deps`；去掉按字符串名字去重的全局 Map |
| `di/descriptor.ts`                      | `SyncDescriptor<T, S>` 带上静态参数的类型                                                                                                                                                                        |
| `di/service-registry.ts`                | 改为带类型的 `ServiceRegistry<Have>`：`register` / `registerWithArgs` / `registerInstance` 返回类型扩展后的注册表（运行时还是同一个对象），并检查缺依赖和重复注册；新增 `defineModule`                           |
| `di/instantiation-service.ts`           | `_createInstance` 简化为“静态参数 + 按 `deps` 顺序取到的服务”，删除按装饰器位置对齐参数的逻辑。依赖图、循环检测、父子容器、延迟创建、释放的逻辑都不用动，它们只通过 `getServiceDependencies` 拿依赖              |
| `di/instantiation-service.interface.ts` | 改为 `IInstantiationService<Have>`；`createInstance` 推断静态参数类型；新增 `childRegistry()`，子容器的注册表在类型上继承父容器已有的服务                                                                        |
| `di/context.web.tsx`                    | 移到 `di/react` 入口，`useService` 签名不变                                                                                                                                                                      |
| 测试                                    | DI 的测试从装饰器写法改为 `static deps`；新增类型测试文件，用 `@ts-expect-error` 覆盖上表里的每种错误写法，防止以后改 DI 时类型检查退化                                                                          |

**实施顺序**

1. 类型层和类型测试（原型已有，直接移植）。
2. 运行时：`getServiceDependencies`、`_createInstance`。
3. 改写 DI 测试，在 Vitest 5 上跑通 bedrock 的全部测试。
4. 把写法规则同步到 AGENTS.md。

**已知不足**

- 依赖要写两遍：`deps` 一遍，构造函数参数一遍。编译器会检查两边一致。
- 忘写 `as const` 时会报错，但提示是 `缺少依赖: string`，看不出真正原因。后续改进类型的提示，或者加一条 lint 规则。
- 200 个服务的链式注册已实测通过，完整类型检查约 0.27–0.77 秒（含 pnpm 启动），当前不需要拆分注册表。脚本：`pnpm benchmark:di`。

### 7.5 边界检查

- Go 通过 `make arch-check` / `scripts/arch-check.mjs` 检查 `go list` 的 Imports、TestImports 和 XTestImports。除 `cmd/` 组合根和实现包自身（含测试）外，任何包引用 `*impl` 都会失败；同时检查 daemon/server 互相引用及 shared 反向依赖。
- depguard v2.2.1 的导入包匹配是前缀或 `$` 精确匹配，无法直接表达任意 `*impl` 后缀与对应自身包的关系，因此采用阶段 0 约定的 arch-check 兼容方案。
- TS 通过同一脚本使用 TS 7 词法扫描器读取 import、export-from、动态 import 和 require，按契约文件位置验证实现边界；包间入口继续由 `exports` 限制。模块自身、测试及 `register.ts` / `services.ts` 组合根可以引用相应实现，契约 barrel 不导出实现。
- Biome 的 `noRestrictedImports` 支持字符串模式，但不按文件系统解析模块归属，不能自动关联任意契约与实现。采用阶段 0 约定的小脚本方案，并接入 `pnpm lint`。
- `pnpm test:boundaries` 写入临时违规样例，确认 `make lint` / `pnpm lint` 确实拒绝，再删除样例。运行结果见实施记录。

## 8. 面向 AI 的代码导航

### 8.1 AGENTS.md

根目录的 `AGENTS.md` 是 AI 每次开始任务时读的地图。由于每次会话都会完整读入，**只写规则和索引，保持简短**。内容：

1. 仓库结构（几行）。
2. 模块设计规则（第 7 节的精简版）。
3. 查找顺序：
   1. 先看模块索引，找到目标模块；
   2. 读契约文件，了解能力，大多数情况到这一步就够了；
   3. 需要修改或调试实现时，才进入实现目录；
   4. 想看全局怎么组装：`cmd/*/wire_gen.go`（TS 看各进程的 `services.ts` 和各包的 `register.ts`）。
4. 模块索引表：

```markdown
## 模块索引

<!-- 由 `make gen-index` 生成，不要手改 -->
| 模块           | 契约                               | 实现                                 | 职责                   |
| -------------- | ---------------------------------- | ------------------------------------ | ---------------------- |
| daemon/session | daemon/internal/session/session.go | daemon/internal/session/sessionimpl/ | 会话创建、恢复、持久化 |
```

### 8.2 配套做法

- **职责描述只写一处**：索引里的“职责”一列由 `make gen-index` 从契约包的包注释（`// Package session ...` 的第一句）生成；lint 时检查索引是否过期。
- **兼容不同 AI 工具**：`CLAUDE.md` 只写一行 `@AGENTS.md`，Claude Code 会把它一起读入；Codex 等工具直接读 `AGENTS.md`。只维护一份。
- **模块很多时再拆分**：在 `daemon/`、`server/`、`packages/` 下各放一份 `AGENTS.md`，只写各自的模块索引；根目录只保留通用规则。
- **跨进程的契约**：渲染进程与 daemon、daemon 与 server 之间的能力只看 `proto/`，不需要读对方的实现。

### 8.3 这样设计为什么方便 AI 查找

| AI 想找         | 怎么找                                                                  |
| --------------- | ----------------------------------------------------------------------- |
| 模块能做什么    | 读 `internal/<module>/<module>.go`，几十行，不会顺带读进实现            |
| 实现在哪        | `internal/<module>/<module>impl/`，或 grep `<module>.Service)(nil)`     |
| 所有模块列表    | 读 AGENTS.md 的模块索引                                                 |
| 谁在用这个模块  | grep 契约包的 import 路径，结果全是消费方                               |
| 全局怎么组装    | 读 `cmd/*/wire_gen.go`                                                  |
| TS 服务能做什么 | 读 `*.interface.ts`                                                     |
| TS 服务依赖什么 | 读实现类的第一行 `static readonly deps = [...]`，不用读构造函数和方法体 |
| TS 服务在哪组装 | 各包的 `register.ts`、各进程的 `services.ts`                            |

## 9. 细化设计

本节的取值是第一版的默认值，搭建时如果发现问题，可以改，但要同步更新本文档。

### 9.1 根目录配置

**`package.json` 脚本**

| 脚本                          | 内容                                                                     |
| ----------------------------- | ------------------------------------------------------------------------ |
| `dev`                         | `turbo run dev --filter=@batonai/desktop`                                |
| `build`                       | `turbo run build`                                                        |
| `build:daemon`                | `go build -C daemon -ldflags "<注入版本号>" -o ../bin/ ./cmd/daemon`     |
| `typecheck` / `lint` / `test` | `turbo run typecheck` / `turbo run lint` / `turbo run test`              |
| `format`                      | `biome check --write .`                                                  |
| `gen:proto`                   | `cd proto && buf lint && buf generate`                                   |
| `breaking:proto`              | `node scripts/proto-breaking.mjs`（默认 HEAD，可用 PROTO_BASE 指定基线） |

- 写明 `packageManager: pnpm@10.x` 和 `engines.node: >=22.12`（electron-vite 6 要求的最低版本）。

**`pnpm-workspace.yaml`**

- `packages`：`apps/*`、`packages/*`。
- `catalog`：统一管理多个包共用的依赖版本，包括 react、typescript、vitest、@connectrpc/*、@bufbuild/protobuf。各包写 `"react": "catalog:"`。
- `onlyBuiltDependencies`：只允许 `electron` 执行安装脚本（它要下载 Electron 本体）。其他需要安装脚本的依赖，在搭建时按 pnpm 的提示逐个确认后再加。

**`turbo.json`**

| 任务                          | 配置                                                                                                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `//#build:daemon`             | 输入：`daemon/**/*.go`、`shared/**/*.go`，以及 `daemon/`、`shared/` 的 `go.mod`、`go.sum` 和 `go.work`；输出：`bin/daemon*` |
| `build`                       | 依赖 `^build`。desktop 在自己的 `apps/desktop/turbo.json` 里额外依赖 `//#build:daemon`                                      |
| `dev`                         | 不缓存，常驻运行，依赖 `//#build:daemon`                                                                                    |
| `typecheck` / `lint` / `test` | 无前置依赖（内部包直接引用源码，不需要先构建）                                                                              |

**其他文件**

- `.gitignore`：`node_modules/`、`.turbo/`、`out/`、`dist/`、`bin/`、`.tools/`、`apps/desktop/release/`、`*.log`、`.DS_Store`。
- `.editorconfig`：UTF-8、换行符 LF、缩进 2 个空格；Go 文件和 Makefile 用 Tab 缩进。

### 9.2 Go 配置

**Makefile 命令**

| 命令                            | 作用                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| `make build`                    | 编译 daemon 和 server，输出到 `bin/`，注入版本号                                         |
| `make run-server`               | 编译并启动 server                                                                        |
| `make test`                     | `go test -race ./shared/... ./daemon/... ./server/...`                                   |
| `make lint`                     | 检查 `.tools/bin/golangci-lint` 是否是 v2.15.0，不是就安装；然后在三个 module 里分别运行 |
| `make fmt`                      | 用 golangci-lint 的格式化功能（gofumpt + goimports）                                     |
| `make wire` / `make wire-check` | 重新生成 `wire_gen.go` / 重新生成后用 `git diff --exit-code` 检查有没有变化              |
| `make mock`                     | 运行 `go generate`，执行各契约包里的 mockgen 指令                                        |
| `make tidy`                     | 对三个 module 分别运行 `go mod tidy`                                                     |
| `make gen-index`                | 生成 AGENTS.md 里的模块索引                                                              |
| `make check`                    | 依次运行 `wire-check`、`lint`、`test`，作为提交前的完整检查                              |

**版本号注入**：`shared/buildinfo` 包里定义 `Version`、`Commit` 两个变量，编译时用 `-ldflags "-X github.com/chovy-ai/batonai/shared/buildinfo.Version=$(git describe --tags --always --dirty)"` 写入。daemon 的就绪信息和 `GetInfo` 返回的版本都来自这里。

**`.golangci.yml`（v2 格式）**

- 检查器：默认的 `standard` 一组（errcheck、govet、ineffassign、staticcheck、unused），另外开启：
  - `depguard`：模块边界（见 7.5）；
  - `errorlint`：错误要用 `errors.Is` / `errors.As` 判断；
  - `revive` 的 `exported` 规则：导出的标识必须有注释，保证契约包注释完整。
- 格式化：gofumpt + goimports，本项目的 import 单独分一组（前缀 `github.com/chovy-ai/batonai`）。
- 排除：`shared/gen/`、`wire_gen.go`、`<module>test/` 里生成的 mock。

### 9.3 daemon 的设计

**命令行接口**

| 项目     | 规定                                                                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 参数     | `--listen`（默认 `127.0.0.1:0`）、`--allowed-origin`（可以写多个）、`--log-level`（默认 `info`）、`--exit-on-stdin-eof`（默认 `true`）、`--version` |
| 环境变量 | `BATONAI_DAEMON_TOKEN`：必填，为空时直接退出                                                                                                        |
| stdout   | **只输出握手信息**，每条一行 JSON。第一版只有一条：`{"event":"ready","port":N,"version":"...","pid":N}`                                             |
| stderr   | 日志，用 `log/slog` 输出 JSON。主进程把它写入 `app.getPath('logs')/daemon.log`                                                                      |
| 退出码   | `0` 正常退出；`1` 运行时错误；`2` 配置错误（比如缺 token、参数不对）                                                                                |
| 退出流程 | 收到 stdin EOF、SIGTERM 或 SIGINT 后，调用 `http.Server.Shutdown`（最多等 3 秒），再执行 wire 合并的清理函数，最后退出                              |

`--listen` 如果不是回环地址，daemon 拒绝启动，退出码为 2。这样从配置上就杜绝了对外暴露端口。

**第一版的模块**（`daemon/internal/`）

| 模块         | 是否拆分契约和实现    | 职责                                                                  |
| ------------ | --------------------- | --------------------------------------------------------------------- |
| `config`     | 不拆                  | 解析参数和环境变量，得到 `Config`                                     |
| `auth`       | 拆：`auth.Middleware` | 校验 token（固定耗时比较）和 Host 头，以 HTTP 中间件的形式提供        |
| `info`       | 拆：`info.Service`    | 返回版本、进程号、启动时间                                            |
| `rpc`        | 不拆                  | Connect 处理层：实现 `DaemonService`，在 proto 类型和领域类型之间转换 |
| `httpserver` | 不拆                  | 组装路由、CORS、中间件，构造 `http.Server`，**不在构造时监听端口**    |

`cmd/daemon/main.go` 的流程：解析配置 → 调用 wire 生成的 `initApp` → 监听端口 → 输出就绪信息 → 等待退出信号 → 关闭服务 → 执行清理。

### 9.4 server 的设计（第一版）

- 结构和 daemon 相同：模块有 `config`、`info`、`rpc`（实现 `ServerService`）、`httpserver`。
- 参数：`--listen`，默认 `:8080`。
- 第一版只实现 `GetInfo`，不连数据库，没有账号体系。

**shared 第一版的内容**：`gen/`（生成的 proto 代码）、`buildinfo`（版本号）、`logging`（slog 的初始化，提供 `ProviderSet`）。

### 9.5 TS 配置

**`@batonai/tsconfig`**

- `base.json`：
  - `strict`、`noUncheckedIndexedAccess`、`verbatimModuleSyntax`、`isolatedModules`、`skipLibCheck`；
  - `target: ES2023`、`module: preserve`、`moduleResolution: bundler`；
  - `useDefineForClassFields: false`，和 bedrock 保持一致，避免同一个类在不同包里编译结果不同。
- `react.json`：在 base 基础上加 `jsx: react-jsx` 和 DOM 类型库。
- `node.json`：在 base 基础上加 Node 类型，给 Electron 主进程用。

**`biome.json`**

- 格式化：缩进 2 个空格，行宽 100，单引号，总是加分号，尾随逗号全部加上（和 bedrock 现有的风格一致）。
- 代码检查：开启推荐规则；模块边界由 7.5 中已验证的架构脚本检查。
- 排除：`packages/proto/src/`（生成的代码）、`out/`、`release/`。
- 不需要开启参数装饰器相关的开关，因为 bedrock 已经改成 `static deps`。

**测试**：每个包用自己的 `vitest run`，由 Turbo 统一调度。bedrock 的类型测试通过 `tsc --noEmit` 执行，包含在 `typecheck` 任务里。

### 9.6 桌面端的设计

**electron-vite 的三个构建目标**

| 目标     | 入口                      | 说明                                                 |
| -------- | ------------------------- | ---------------------------------------------------- |
| main     | `src/main/index.ts`       | 输出 ESM；依赖 externalize（不打进产物）             |
| preload  | `src/preload/index.ts`    | **输出 CommonJS**，因为开了沙箱的 preload 不支持 ESM |
| renderer | `src/renderer/index.html` | React 插件                                           |

**窗口安全设置**

- `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`、`webSecurity: true`。
- 拦截所有页面跳转（`will-navigate`）；用 `setWindowOpenHandler` 拒绝打开新窗口，外部链接交给系统浏览器打开。

**app:// 协议**

- 用 `protocol.registerSchemesAsPrivileged` 把 `app` 注册为 standard、secure、支持 fetch 的协议。
- 用 `protocol.handle('app', ...)` 读取 `out/renderer` 下的文件，并防止 `../` 之类的路径跳出这个目录。
- 页面来源固定为 `app://batonai`。

**IPC 和 `IDesktopBridge`**

- 第一版只有一个 IPC 通道 `daemon:get-config`，返回 `{ baseUrl, token }`。
- 主进程检查 `event.senderFrame.url` 的来源：开发时必须是 Vite 地址，生产时必须是 `app://batonai`。来源不对就拒绝。
- `IDesktopBridge` 的第一版接口只有 `getDaemonConfig(): Promise<DaemonConfig>`。以后新增能力都加在这个接口上，不直接暴露 `ipcRenderer`。

**主进程的服务**（`src/main/services/`）

| 服务                    | 职责                                                          |
| ----------------------- | ------------------------------------------------------------- |
| `ILifecycleService`     | 单实例锁，以及启动、退出各阶段的事件                          |
| `IDaemonProcessService` | 启动 daemon、握手、转存日志、退出时关闭；监控 daemon 意外退出 |
| `IProtocolService`      | 注册 `app://` 协议                                            |
| `IWindowService`        | 创建主窗口、应用安全设置                                      |
| `IIpcService`           | 注册 IPC 处理函数，校验来源                                   |

**daemon 运行中意外退出**：第一版弹窗提示，给出日志路径，然后退出 app。自动重启策略以后再定，已列入第 13 节。

**`electron-builder.yml`**

- `appId: ai.batonai.desktop`，`productName: BatonAI`，输出目录 `release/`，开启 asar。
- `extraResources`：把 `../../bin/daemon` 放进 `bin/`。运行时的路径是 `process.resourcesPath/bin/daemon`。
- 第一版只打 macOS arm64 的 dmg 和 zip；签名和其他平台以后再做。

## 10. 搭建计划

每个阶段完成并通过检查后，提交一次 git。阶段 0 的验证随对应阶段实现完成；验收证据统一记录在 `docs/bootstrap-validation.md`。

### 阶段 0：验证（先验证，再在上面盖楼）

| 编号 | 验证内容                                                                               | 通过标准                                              | 不通过怎么办                                                       |
| ---- | -------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------ |
| V1   | goforj/wire 在 `go.work` 下用 `go tool wire` 生成代码；是否支持泛型构造函数            | 生成成功；泛型的支持情况写回 7.3                      | 生成失败就退回 google/wire v0.7.0；不支持泛型就按 7.3 的方法包一层 |
| V2   | depguard 能不能表达“只有 `cmd/` 和实现包自己能 import `*impl`”                         | 故意写一个违规 import，`make lint` 报错               | 改用 `make arch-check`（见 7.5）                                   |
| V3   | Biome 的 `noRestrictedImports` 能不能表达“只有 `register.ts` 能 import 实现文件”       | 故意写一个违规 import，`pnpm lint` 报错               | 改用一个小脚本检查，接进 `lint` 任务                               |
| V4   | TS 7 能否对 electron-vite 6 的项目（主进程、preload、渲染进程三份 tsconfig）做类型检查 | `tsc --noEmit` 通过                                   | 记录问题，类型检查暂时退回 TS 6.x（构建不受影响）                  |
| V5   | bedrock 改成 `static deps` 后，服务很多时类型检查的速度                                | 生成 200 个服务的链式注册，记录类型检查耗时，写回 7.4 | 按模块拆分注册表的类型，或者减少链式调用的长度                     |

### 阶段 1：仓库基础

**内容**：根目录的 `package.json`、`pnpm-workspace.yaml`、`turbo.json`、`biome.json`、`.gitignore`、`.editorconfig`；`packages/tsconfig`；`Makefile`、`.golangci.yml`。

**检查**：`pnpm install`、`pnpm lint`、`make lint` 都通过（这时候还没有业务代码）。

### 阶段 2：proto 和代码生成

**内容**：`buf.yaml`、`buf.gen.yaml`，`daemon/v1`、`server/v1` 两份 proto，生成 `shared/gen` 和 `packages/proto`。

**检查**：

- `pnpm gen:proto` 再跑一遍，git 里没有任何变化；
- `buf lint` 通过；
- 生成的 Go 代码能编译，生成的 TS 代码能通过类型检查。

### 阶段 3：bedrock

**内容**：复制并改名，完成 7.4 节的全部改造，按 7.4 的“实施顺序”进行。

**检查**：

- bedrock 原有测试在 Vitest 5 下全部通过；
- 类型测试（`@ts-expect-error` 覆盖所有错误写法）通过；
- `pnpm typecheck` 通过。

### 阶段 4：Go 的 server 和 daemon

**内容**：shared 的 `buildinfo`、`logging`；按 9.3 和 9.4 实现 daemon 和 server 的模块；`wire.go` 和生成的代码；mockgen。

**检查**：

- `make check` 通过；
- 测试要覆盖：token 错误或缺失、Host 头不对、CORS 来源不对、就绪信息格式、stdin EOF 后退出、`--listen` 不是回环地址时拒绝启动；
- 手动验证：带 token 用 curl 以 JSON 方式调用 `GetInfo` 能拿到结果，不带 token 返回 401。

### 阶段 5：桌面端

**内容**：

- `packages/core` 的 `IDaemonClient`（契约、实现、`register.ts`）；
- 9.6 节里主进程的服务、preload 和 `IDesktopBridge`；
- 渲染进程显示 `GetInfo` 结果的页面；
- 各进程的 `services.ts`；
- “所有服务都能创建”的单元测试（见 7.4）。

**检查**：`pnpm dev` 能打开窗口并显示 daemon 的版本和进程号；`pnpm typecheck`、`pnpm test`、`pnpm lint` 都通过。

### 阶段 6：打包和 AI 导航

**内容**：`electron-builder.yml`；`AGENTS.md`、`CLAUDE.md`；`make gen-index` 用的生成脚本。

**检查**：见下面的验收标准。

### 第一版验收标准

1. 全新克隆仓库后，执行 `pnpm install && pnpm dev`，能打开窗口并显示 daemon 信息。
2. `make check`、`pnpm lint`、`pnpm typecheck`、`pnpm test` 全部通过；`pnpm gen:proto` 和 `make wire` 执行后 git 没有变化。
3. 在任何非 `cmd/` 的代码里 import 一个 `*impl` 包，`make lint` 会失败；TS 里跨模块 import 实现文件，`pnpm lint` 会失败。
4. `pnpm --filter @batonai/desktop dist` 打出的 dmg 安装后能正常运行，用的是 `Resources/bin/daemon`。
5. 用 `kill -9` 强杀 Electron 主进程，daemon 在 2 秒内退出；正常退出 app 时 daemon 也会退出。
6. 用 `lsof -iTCP -sTCP:LISTEN` 检查，daemon 只监听 `127.0.0.1`。
7. 阶段 0 的验证结果已经写回本文档。

## 11. 第一版范围

**包含**

- 上述目录、配置和工具链（含 wire、depguard、Biome、AGENTS.md、索引生成脚本）。
- 完整链路：Electron 启动 → 拉起 daemon → 界面通过 Connect 调用 `DaemonService/GetInfo` 并显示结果。
- daemon 的鉴权和退出逻辑有 Go 单元测试。

**不包含（以后再加）**

- `apps/web`
- daemon 连接 server 的实际逻辑（只有 proto 定义和 server 示例接口）
- 数据库、自动更新、代码签名、CI、跨平台交叉编译

## 12. 验证结论

阶段 0 的 V1–V5 已全部验证，命令和结果见 [实施与验收记录](bootstrap-validation.md)。

- V1：goforj/wire 支持工作区和 `go tool`，直接泛型构造函数不支持；采用普通包装函数。
- V2/V3：采用预定的架构检查脚本兼容方案，违规导入验证通过。
- V4：TS 7.0.2 对 Electron main / preload / renderer 的三份配置检查通过，无需退回 TS 6。
- V5：200 服务链式注册检查通过，约 0.27–0.77 秒（含 pnpm 启动）。

## 13. 待讨论

1. daemon 和 server 怎么通信：长连接双向流还是轮询、断线重连、daemon 如何向 server 证明身份。
2. 账号和登录：用户在哪里登录，凭证是否由 daemon 保存。
3. 数据存储：server 用什么数据库，daemon 是否需要本地存储（如 SQLite）。
4. 核心业务模型：对话、任务、主智能体、子智能体分别跑在 daemon 本地还是 server 上。
5. 工程配套：CI、版本号管理、自动更新、代码签名。
6. Web 端框架（Vite + React SPA 还是 Next.js 等）。
7. daemon 运行中意外退出时，是否自动重启、最多重启几次（第一版是弹窗后退出 app）。

## 14. 决策记录

| 日期       | 决策                                                                                  | 主要理由                                                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-18 | 名字定为 BatonAI                                                                      | 指挥棒：一个主智能体指挥其余智能体；避开与 npm `superagent` 重名                                                                                                                                               |
| 2026-11-18 | Electron 构建用 electron-vite 6 + Vite 8（Rolldown），打包用 electron-builder         | 调研约 45 个高星 Electron 项目：新项目基本都转向 Vite，多数已升到 Vite 8；Rsbuild、Farm 在 Electron 领域几乎没人用；electron-builder 用得最多                                                                  |
| 2026-11-18 | JS 用 pnpm workspace + Turborepo，只管 `apps/`、`packages/`                           | 以后加 Web 端和共享包方便                                                                                                                                                                                      |
| 2026-11-18 | daemon 用 Go；server、daemon、shared 是三个独立 Go module，用 go.work 关联，Go 1.27.4 | daemon 和 server 解耦，又能共享代码                                                                                                                                                                            |
| 2026-11-18 | Go 目录不放任何 JS/TS 文件，Go 侧用 Makefile                                          | 两种语言的工具链互不掺和                                                                                                                                                                                       |
| 2026-11-18 | 接口用 Protobuf + Connect                                                             | 三端类型一致、Go 之间性能更好、支持双向流、兼容性检查清楚                                                                                                                                                      |
| 2026-11-18 | 主进程先拉起 daemon，等就绪再开窗口；daemon 跟着 app 一起退出                         | 窗口打开时 daemon 一定可用；生命周期简单                                                                                                                                                                       |
| 2026-11-18 | 渲染进程只连 daemon，暂不直连 server                                                  | 先保持单一连接                                                                                                                                                                                                 |
| 2026-11-18 | TypeScript 7；Biome + golangci-lint                                                   | 用最新版；Biome 不依赖 TS 内部 API                                                                                                                                                                             |
| 2026-11-18 | Go 依赖注入用 goforj/wire                                                             | google/wire 已归档；goforj/wire 兼容原版、在维护、支持 go.work                                                                                                                                                 |
| 2026-11-18 | TS 依赖注入用 bedrock（复制自 tutti-lab/web-package）                                 | VS Code 风格，支持父子容器；已实测可在 TS 7、Vite 8、Vitest 5 下工作                                                                                                                                           |
| 2026-11-18 | Go 和 TS 的模块之间都只依赖接口，实现只在组合根组装                                   | 边界清晰、方便测试和替换；AI 只读契约就能了解模块                                                                                                                                                              |
| 2026-11-18 | 7.4 节列出的 bedrock 改造全部要做；goforj/wire 的泛型支持在搭建时验证                 | 用户确认                                                                                                                                                                                                       |
| 2026-11-18 | bedrock 的依赖声明从参数装饰器改为 `static deps`，注册表带类型                        | 参数装饰器发现不了依赖类型写错、缺依赖、重复注册；改造后这些都能在编译时发现，也不再需要旧式装饰器。成熟开源库里，InversifyJS 类型不严格，brandi 父子容器里的单例行为取决于调用顺序，所以保留 bedrock 自己改造 |
