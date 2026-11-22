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
- **第一期只做 daemon，不开发 server**（2026-11-19）。daemon 是本机后端，负责执行 agent 和保存本地数据。对渲染进程来说它就是服务端，分为 `app`、`biz`、`platform`、`infra` 四层，见 9.3；面向 agent 的验证能力见 9.7；迁移步骤见第 10 节阶段 12。
- **渲染进程与 daemon 的通信**使用 HTTPS（长期证书和指纹锁定）、Connect 和 WebSocket，见第 4、5 节。
- **TS 服务约定已于 2026-11-18 修订**（7.6–7.8）：服务一律是继承 `Disposable` 的 class，名字以 `Service` 结尾；模块顶层只放契约，实现、model、manager 放 `impl/`；文件名用中划线；渲染层状态用 MobX 贫血 model；约定由 Biome 插件、架构脚本、测试和 pre-commit 钩子强制。现有服务改造清单见第 10 节阶段 8。
- **第三方检查规则已启用**（7.9）。Go 跨包返回错误使用 `%w` 包装，测试默认并行。TS 使用 Biome，`LINT-01` 约束抑制范围和理由。阶段 9 记录了验证结果。
- **前端分层与渲染进程启动已实施**（7.10、7.11）。`infra` 提供连接和启动机制，`data-service` 交换外部业务数据，`features` 组织状态和视图。桌面端使用现有 daemon 状态页验证分层和无界面启动。
- **React 组件规范已实施**（7.12）。组件规则由 Biome 和架构检查执行，脚手架生成 `observer` 视图。样式用 Tailwind 和 `@batonai/ui` 的共享组件（2026-11-18 修订，与 `design.md` 一致）。只有 ui 组件写单测（2026-11-19 修订）。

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
| 渲染层状态管理             | MobX 6 + mobx-react-lite，只用于 `packages/features/*` 和渲染进程（见 7.7、7.10）      |
| TypeScript                 | 7.x                                                                                    |
| 代码检查与格式化           | TS：Biome（含 GritQL 插件）；Go：golangci-lint（含 depguard）；提交前由 lefthook 执行  |

### 1.1 版本清单（2026-11-18 时的最新稳定版）

| 类别                | 包                                                                                                                      | 版本                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 桌面端              | electron / electron-vite / vite / electron-builder                                                                      | 45.3.3 / 6.0.0 / 8.3.8 / 26.18.0 |
| React               | react / react-dom / @vitejs/plugin-react                                                                                | 19.3.1 / 19.3.1 / 6.3.0          |
| 工具                | turbo / typescript / @biomejs/biome / vitest                                                                            | 2.11.11 / 7.0.2 / 2.6.8 / 5.1.0  |
| 接口（TS）          | @connectrpc/connect、connect-web / @bufbuild/protobuf、protoc-gen-es / @bufbuild/buf                                    | 2.3.0 / 2.17.0 / 1.75.0          |
| 接口（Go）          | connectrpc.com/connect / google.golang.org/protobuf / connectrpc.com/cors                                               | v1.21.1 / v1.36.12 / v0.1.0      |
| Go 工具             | github.com/goforj/wire / go.uber.org/mock（mockgen）/ golangci-lint                                                     | v1.3.1 / v0.6.0 / v2.15.0        |
| daemon 存储及生成   | modernc.org/sqlite / github.com/sqlc-dev/sqlc                                                                           | v1.62.0 / v1.31.1                |
| daemon 追踪及 ID    | go.opentelemetry.io/otel API、SDK / github.com/google/uuid                                                              | v1.47.0 / v1.6.0                 |
| daemon 主目录与日志 | github.com/gofrs/flock / gopkg.in/natefinch/lumberjack.v2                                                               | v0.13.2 / v2.2.1                 |
| dev 反射            | connectrpc.com/grpcreflect                                                                                              | v1.3.1                           |
| WebSocket（Go）     | github.com/gorilla/websocket（Go 生态星数最高的 WebSocket 库，24.9k★）                                                  | v1.5.3                           |
| WebSocket（主进程） | ws（Node 生态最常用的 WebSocket 库，22.8k★；Electron 45.3.3 内置 Node 24.22.3，自带的 WebSocket 不方便自定义 TLS 校验） | 8.23.0                           |
| 状态管理与钩子      | mobx / mobx-react-lite / lefthook                                                                                       | 6.16.1 / 4.1.1 / 2.2.2           |
| 运行环境            | Go / Node / pnpm                                                                                                        | 1.27.4 / ≥ 22.12（本机 24）/ 10  |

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
│   ├── infra/                    # @batonai/infra：与业务无关的基建（daemon 连接、推送、平台契约），见 7.10
│   ├── data-service/             # @batonai/data-service：和外部交换业务数据的唯一出入口，按领域分 XxxDataService
│   ├── features/<名字>/          # @batonai/feature-<名字>：业务模块，业务逻辑 + model + 视图，每个模块一个包
│   ├── ui/                       # @batonai/ui：纯展示的共享 React 组件
│   └── tsconfig/                 # @batonai/tsconfig：base / react / node 三份配置
├── proto/                        # .proto 源文件 + buf.yaml / buf.gen.yaml
│   └── batonai/{daemon,server,lab}/v1/
├── shared/                       # github.com/chovy-ai/batonai/shared
│   └── gen/batonai/...           # 生成的 Go 代码，提交到仓库
├── daemon/                       # github.com/chovy-ai/batonai/daemon
│   ├── cmd/daemon/{main.go,wire.go,wire_gen.go}
│   └── internal/{app,biz,platform,infra}/…（见 9.3.2）
├── devtools/                     # 面向 agent 的验证工具：启动库、batonlab、batonctl（独立 Go module，见 9.7）
├── server/                       # github.com/chovy-ai/batonai/server
│   ├── cmd/server/{main.go,wire.go,wire_gen.go}
│   └── internal/<module>/{<module>.go, <module>impl/, <module>test/}
├── bin/                          # 编译出的 daemon、server（不提交）
├── .tools/                       # 项目内安装的 golangci-lint（不提交）
├── go.work
├── Makefile                      # Go 这边的统一入口
├── package.json                  # JS 这边的统一入口
├── pnpm-workspace.yaml           # 包含 apps/*、packages/* 和 packages/features/*
└── turbo.json
```

**Go 和 JS 唯一的交叉点**：desktop 运行时需要 daemon 二进制。根 `package.json` 里的 `build:daemon` 脚本执行 `go build -C daemon -o ../bin/ ./cmd/daemon`，在 `turbo.json` 中注册为根任务 `//#build:daemon`（声明 Go 文件作为输入、`bin/daemon` 作为输出，以便缓存），desktop 的 `dev`、`build` 依赖它。

**内部包的引用方式**：前端内部包不单独构建，`package.json` 的 `exports` 直接指向 TS 源码，由 Vite 编译，改完立即生效。

### 2.1 依赖方向

```
Go：
  shared ← server          server 和 daemon 互相不能 import，
  shared ← daemon          它们之间只通过 proto 定义的 Connect 接口通信

TS（2026-11-18 修订，见 7.10；箭头指向使用方）：
  bedrock → infra → data-service → features/* → apps/*
  proto   → data-service（infra 只用连接层的消息）
  ui      → features/*、apps/*      ui 是纯展示组件，不用服务
  features 之间只依赖对外服务的契约，不能有环，视图不能跨 feature 引用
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
- `pnpm breaking:proto`：与 git 中上一版对比，检查不兼容变更。**只对 `batonai/server/v1` 严格检查**：daemon 和 server 会各自升级，旧版 daemon 连新版 server 的情况一定会出现。`batonai/daemon/v1` 不做严格检查：daemon 和 Electron 打在同一个安装包里，版本必然一致，可以自由修改（2026-11-18 确认）。
- 生成代码提交进仓库，不跑代码生成也能编译。
- 渲染进程**只连 daemon**，不直连 server。

**工具细节**

- buf 和 `protoc-gen-es` 是根目录 `package.json` 的开发依赖；Go 的两个插件在 `buf.gen.yaml` 里用 `go tool protoc-gen-go` 等方式调用，版本锁在 `shared/go.mod`。生成代码不需要联网，也不依赖 Buf 的远程服务。
- protobuf-es v2 起，`protoc-gen-es` 一个插件就能生成服务定义，不再需要单独的 Connect 插件。

**proto 约定**

- 包名：`batonai.daemon.v1`、`batonai.server.v1`。
- 第一版示例接口：`batonai.daemon.v1.DaemonService/GetInfo`（返回版本、进程号、启动时间，用来验证整条链路）、`batonai.server.v1.ServerService/GetInfo`。
- WebSocket 的消息不走 Connect，但同样定义在 proto 里（`proto/batonai/daemon/v1/stream.proto` 的 `ClientFrame`、`ServerFrame`），Go 和 TS 共享类型，见 4.4。
- 换取 WebSocket 票据的接口：`DaemonService/IssueStreamTicket`，见 4.4。
- 响应消息的结构见 3.1，业务状态码见 3.2。

**为什么选 Protobuf + Connect（而不是 OpenAPI）**

- 一份 `.proto` 同时生成 Go 和 TS，三端类型严格一致；字段编号让新旧版本兼容的规则很清楚。
- daemon 和 server 之间（Go 对 Go）用二进制编码更快。（推送和流式内容走 WebSocket，见 9.4。）
- 前端和 daemon 之间性能差别不大；同一个接口同时支持 JSON 和二进制，开发时可以用 JSON 调试。

### 3.1 返回体（2026-11-20 确认）

适用于 daemon（`batonai.daemon.v1`）和 server（`batonai.server.v1`）的所有 Connect 方法。devtools 的 `LabService` 是我们自己包的管理工具接口，不套这层；`batonctl call` 转发的是 daemon 的业务接口，拿到的就是下面的返回体。

**结构**

```json
{
  "code": 0,
  "msg": "ok",
  "trace_id": "0af7651916cd43dd8448eb211c80319c",
  "data": {
    "conversation": { "id": "c1", "title": "修复登录", "updated_at": "2026-11-20T08:00:00Z" }
  }
}
```

| 字段       | 含义                                                |
| ---------- | --------------------------------------------------- |
| `code`     | 业务状态码，整数。`0` 表示成功，非 `0` 的取值见 3.2 |
| `msg`      | 成功时是 `"ok"`，失败时是错误说明                   |
| `trace_id` | 成功和失败都带，用来在日志里找到这次请求的完整经过  |
| `data`     | 这个方法的结果。没有内容或失败时为 `null`           |

proto 没有泛型，每个响应消息都写这四个字段，编号固定：

```proto
message ReorderQueueResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  ReorderQueueData data = 4;
}
```

- `data` 的类型是每个方法自己的 `XxxData`。没有返回内容的方法把 `data` 声明成 `google.protobuf.Empty`，并且不给它赋值，这样所有响应的字段完全一致。
- JSON 编码打开“输出零值”，成功时的 `code: 0` 和空的 `data: null` 都会出现在 JSON 里；字段名用 proto 里的写法（`trace_id`、`updated_at`），不转成驼峰。做法见 3.3。

**`code` 是业务状态码，不是调用的状态码**

| 情况                                                    | HTTP 状态码      | Connect 层 | 返回体的 `code` |
| ------------------------------------------------------- | ---------------- | ---------- | --------------- |
| 业务成功                                                | 200              | 成功       | `0`             |
| 业务失败，如队列已满                                    | 200              | 成功       | 非 `0`          |
| 没进入业务处理，如 token 无效、方法不存在、进程正在关闭 | 401、404、503 等 | 失败       | 没有返回体      |

- 进入业务处理的请求一律返回 HTTP 200。Connect 的失败响应有自己固定的结构，要让成功和失败是同一个结构，失败也必须作为正常响应返回。
- 没进入业务处理的失败包括：token 无效、来源或 Host 不允许、方法不存在、请求体解不开、处理时 panic、进程正在关闭。这时没有响应消息可以填，由 HTTP 状态码或 Connect 错误表达，响应体不是上面的结构（纯文本，或 Connect 自己的错误 JSON）。
- 这类失败的 `trace_id`：请求进入了 Connect 拦截器的（panic、handler 漏出的 error），在响应头 `X-Trace-Id` 里；在拦截器之前就被拒绝的（鉴权、来源、方法不存在、请求体解不开、进程正在关闭）没有 `trace_id`。

**谁来包，谁来拆**

- Go：biz 照常返回“值和 error”。app 层的 handler 用同一个辅助函数生成响应，业务失败时也返回响应消息，不返回 error。
- 前端：`daemon-transport` 统一拆包。`code` 为 `0` 时把 `data` 交给 data-service；非 `0` 时抛出 `DaemonRequestError`（带 `code`、`msg`、`trace_id`）。没进入业务处理的失败也在这里转成同一种错误，`code` 用通用段的码（3.2）。data-service 和 feature 看不到返回体。
- 前端只判断 `code` 是否为 `0`。个别需要特殊处理的错误（如路径在目录之外时重新选目录），和生成的 TS 常量比较（3.2）。需要现场数据时再查一次，比如队列版本不符时调用 `GetQueue`，不从错误里读。

**`data` 的形状**

| 方法                               | `data` 里的内容                                            |
| ---------------------------------- | ---------------------------------------------------------- |
| `Get`                              | 一个以资源命名的字段，如 `data.conversation`，不直接放资源 |
| `List`                             | `repeated` 的资源字段，分页时加 `next_page_token`          |
| `Create`、`Update`、改变资源的动作 | 改完之后的完整资源                                         |
| 长任务（4.3）                      | 创建出来的资源                                             |
| `Delete`、没有结果的动作           | `null`                                                     |

- 方法名：查询用 `Get`、`List`；增删改用 `Create`、`Update`、`Delete`；其他动作用动词，如 `Submit`、`InterruptTurn`。每个方法有自己的 `XxxRequest`、`XxxResponse`，不共用。
- 分页有两种，不混用。普通列表：请求带 `page_size`、`page_token`，响应带 `next_page_token`，为空表示到底；数量很少的列表（如 agent、模型）不分页。按序号补读：请求带 `after_seq`、`limit`，响应带 `last_seq`（当前最新的序号），客户端据此判断是否读完。
- 部分更新用 `optional` 字段，不带表示不改，不用 `FieldMask`。

**字段**

- ID 是字符串。资源上叫 `id`，引用别的资源叫 `<资源>_id`。
- 时间用 `google.protobuf.Timestamp`，名字以 `_at` 结尾；时长用毫秒整数，名字以 `_ms` 结尾。
- 状态值（如轮次的 `running`、`completed`、`failed`）用字符串，取值写在注释里，不用 proto 枚举。它和数据库里的值、事件的 `type` 是同一种写法；权限模式、模型这类取值来自 provider，本来就列不全。
- JSON 字段是 `string`，注释里写明 `// JSON`（9.3.21）。
- 响应消息里不出现 `success`、`error` 这类表示成败的字段。资源自己的失败状态（如轮次失败）是资源的字段，见 3.2。

**不走 Connect 的 HTTP 路由**

- 返回 JSON 的路由（如上传附件）用同样的返回体，同样返回 HTTP 200。
- 读文件字节的 `GET`：成功时返回字节；失败时返回对应的 HTTP 状态码，响应体是同样的 JSON。用 HTTP 状态码是为了让 `<img>`、`<video>` 按失败处理。
- 这些路由的凭证（token、file key）校验不过时，和 Connect 一样算“没进入业务处理”，只有 HTTP 状态码，没有返回体。

**检查**

- 一个测试读 proto 的描述信息，确认 daemon 和 server 的每个 `XxxResponse` 都有这四个字段，编号和类型一致（3.3）。
- 现有的三个响应（daemon 的 `GetInfoResponse`、`IssueStreamTicketResponse`，server 的 `GetInfoResponse`）要跟着改。server 的 proto 有严格的兼容检查，这次改动会报不兼容；server 还没有部署过，直接改。

### 3.2 业务状态码（2026-11-20 确认）

**编号**

六位整数，分三段：

```
2 01 003
│ │  └── 序号：模块内从 001 开始，只增不改，不复用
│ └───── 模块：每个模块占一个两位数
└─────── 归属：1 通用，2 daemon，3 server
```

| 前缀     | 模块                           | 内容                                                                         |
| -------- | ------------------------------ | ---------------------------------------------------------------------------- |
| `100`    | 通用，daemon 和 server 共用    | 内部错误、参数不合法、未鉴权、来源不允许、方法不存在、超时、已取消、服务关闭 |
| `200`    | daemon 的基础设施              | 数据库繁忙等                                                                 |
| `201`    | daemon `biz/agentconversation` | 会话不存在、轮次运行中、队列已满、队列版本不符等                             |
| `202`    | daemon `platform/agent`        | provider 不可用等                                                            |
| `203`    | daemon `biz/file`              | 文件过大、这种文件不能复制进来等（9.3.23）                                   |
| `204`    | daemon `platform/filestore`    | 文件不存在等（9.3.23）                                                       |
| `205`    | daemon `biz/provider`          | provider 列表和模型查询的错误（9.3.26）                                      |
| `206`    | daemon `biz/agent`             | 智能体、技能、记忆和对话的错误（9.3.26）                                     |
| `300`    | server 的基础设施              |                                                                              |
| `301` 起 | server 的业务模块              | 以后加                                                                       |

- 新增模块登记一个新前缀。每个模块有 999 个序号，每个归属能容纳 99 个模块。
- 第一批编号见 3.3“初始编号”；会话（`201`）和 agent（`202`）的编号随各自的模块实现时登记。编号登记后不改。
- `201` 属于 agent 对话模块 `biz/agentconversation`（2026-11-21 改名，原来写作 `biz/conversation`，见 9.3.22）。只改模块的名字，前缀不变。

**定义**

- 前缀登记在一处：`shared/errs/prefixes.json` 是“前缀 → 模块目录”的表，新模块在这里取号。
- 具体的码写在模块自己的契约里，和哨兵错误一起定义：

  ```go
  // biz/agentconversation/agentconversation.go（编号仅为示例）
  var ErrQueueFull = errs.New(201004, "queue_full", "queue is full")
  ```

- 每个 `code` 对应一个 `reason`（小写下划线，“对象_情况”，仓库内唯一）。`reason` 是 `code` 的可读名字，出现在码表和日志里，不出现在返回体里。
- 模块返回错误时照常用 `%w` 包装。需要记下现场数据时用 `ErrQueueChanged.With("expected_revision", "6", "current_revision", "7")`，它同时记下调用处的文件和行号。
- app 层在一处（daemon 是 `app/common/errmap`，server 是 `rpc` 的拦截器）从错误链里取出 `code`。没有定义业务状态码的错误，用通用段的“内部错误”码。
- 不分类别。前端只判断 `code` 是否为 `0`，daemon 内部也不需要类别：有业务状态码的失败记 `Warn`，内部错误记 `Error`。

**码表**

- 从这些定义生成一张码表（`code`、`reason`、模块、说明），同时生成一份 TS 常量给前端用。拿到一个 `code` 可以直接查到是哪个模块的哪个错误。生成的位置在实现时定。
- 生成码表的命令同时做检查：`code` 不重复、`reason` 不重复、前缀和定义它的目录一致、生成的文件没有过期（3.3）。

**排查靠 `trace_id`**

返回体里只有 `code`、`msg`、`trace_id`。其余信息写进日志：

- 失败请求的访问日志带上 `code`、`reason`、`source`（定义这个错误的模块）、`at`（抛出处的文件和行号）、方法名、完整的错误链，以及模块附带的现场数据。
- 查法：`batonctl logs --trace <trace_id>`，能看到这条日志和这次请求经过的其他日志。
- daemon 只在本机为当前用户服务，`msg` 是完整的错误链（9.3.14）。server 在公网上，`msg` 只是这个错误自己的说明，完整的错误链只进 server 的日志。

**其他地方的错误**

| 地方                         | 形状                                                                        |
| ---------------------------- | --------------------------------------------------------------------------- |
| 资源上的运行失败，如轮次失败 | `{code, msg}`，是资源的状态，随事件推送，也能查询到；排查时按资源 ID 查日志 |
| WebSocket 的错误帧           | `StreamError{code, msg}`，只用于连接本身的问题，业务失败不通过它传（4.4）   |
| WebSocket 的关闭码           | 登记在一张固定的表里（4.4）                                                 |
| daemon 进程退出              | fatal 行的 `reason` 和退出码（9.3.16），是另一套取值，写法相同              |

### 3.3 返回体和业务状态码的实现约定（2026-11-20）

本节记录 3.1、3.2 的实现。实施步骤和验收见第 10 节阶段 13。

**proto**

- 四个字段的编号和类型固定：`int32 code = 1`、`string msg = 2`、`string trace_id = 3`、`XxxData data = 4`。响应消息不能有别的字段。
- `XxxData` 和方法同名（`GetInfo` → `GetInfoData`），和响应消息定义在同一个文件。没有返回内容的方法写 `google.protobuf.Empty data = 4`。
- 现有三个响应改成：

  ```proto
  // batonai/daemon/v1/daemon.proto
  message GetInfoResponse {
    int32 code = 1;
    string msg = 2;
    string trace_id = 3;
    GetInfoData data = 4;
  }
  message GetInfoData { DaemonInfo info = 1; }       // Get 的 data 里多包一层
  message DaemonInfo {
    string version = 1;
    int64 pid = 2;
    google.protobuf.Timestamp started_at = 3;
  }

  message IssueStreamTicketResponse {
    int32 code = 1;
    string msg = 2;
    string trace_id = 3;
    IssueStreamTicketData data = 4;
  }
  message IssueStreamTicketData { string ticket = 1; }
  ```

  server 的 `GetInfoResponse` 同样处理，资源消息叫 `ServerInfo`。
- 检查：`shared/envelope` 的测试遍历 `batonai.daemon.v1`、`batonai.server.v1` 两个包里所有 service 的方法，要求输出消息恰好是上面四个字段，并且没有流式方法。`batonai.lab.v1` 不检查。
- `pnpm breaking:proto` 只检查 server 包，对比的是 `HEAD`。改 server 的 `GetInfoResponse` 时它会报不兼容，这是预期的：server 没有部署过，直接改；提交后再跑一次应当通过，两次的输出都写进 PR。

**JSON 编码**

- `shared/envelope` 提供 Connect 用的 JSON 编码器：输出用 `protojson.MarshalOptions{EmitUnpopulated: true, UseProtoNames: true}`，读入用 `protojson.UnmarshalOptions{DiscardUnknown: true}`（和 connect-go 默认的读入一致）。
- `envelope.JSONCodec() connect.HandlerOption` 用 `connect.WithCodec` 注册 `json` 和 `json; charset=utf-8` 两个编码器。daemon 和 server 的所有 Connect handler 都带这个选项。
- 效果：
  - 响应的字段名是 proto 里的写法（`trace_id`、`started_at`），不是驼峰。
  - 零值也输出；没有赋值的消息字段输出 `null`；`optional` 的标量没有赋值时不输出。
  - 请求的字段名两种写法都接受。
  - 二进制编码不受影响。WebSocket 帧的编码另见 4.4。
- 手写 JSON 解析的地方要跟着改：主进程的 `attach-manager.ts`（版本号在 `data.info.version`，并且要先判断 `code`）、`devtools/internal/daemonapi`（票据在 `data.ticket`）、`daemon/cmd/daemon/main_test.go`、`devtools/cmd/batonctl/lab_test.go`。

**Go：生成返回体**

- `shared/envelope`（daemon 和 server 共用，不含业务）：
  - `Fill(message proto.Message, code int32, msg, traceID string)`：按字段编号填前三个字段；`code` 非 `0` 时清空第四个字段。
  - JSON 编码器（见上）。
  - 检查响应消息结构的测试（见上）。
- daemon 的 `app/common/reply`：handler 用的唯一辅助函数。

  ```go
  // Of 生成响应。err 为 nil 时 code 为 0、msg 为 "ok"；否则填业务状态码和错误链，data 置空。
  func Of[T any, PT interface {
      *T
      proto.Message
  }](ctx context.Context, message PT, err error) *connect.Response[T]
  ```

  ```go
  func (h *Handler) IssueStreamTicket(ctx context.Context, _ *connect.Request[daemonv1.IssueStreamTicketRequest]) (*connect.Response[daemonv1.IssueStreamTicketResponse], error) {
      credential, err := h.tickets.Issue()
      message := &daemonv1.IssueStreamTicketResponse{}
      if err != nil {
          err = fmt.Errorf("issue stream ticket: %w", err)
      } else {
          message.Data = &daemonv1.IssueStreamTicketData{Ticket: credential}
      }
      response := reply.Of(ctx, message, err)
      response.Header().Set("Cache-Control", "no-store")
      return response, nil
  }
  ```

- handler 一律经 `reply.Of` 返回，不直接返回 error。
- `app/common/errmap` 改成两个函数：
  - `Classify(err error) *errs.Error`：从错误链里取最外层的 `*errs.Error`；没有时，`context.DeadlineExceeded` 对应“超时”，`context.Canceled` 对应“已取消”，其余对应“内部错误”。
  - `Protocol(ctx, err, message) *connect.Error`：daemon 内统一构造 Connect 协议错误的入口，用于拦截器里的无返回体失败。
- `app/server` 的拦截器（现有的 `accessLog`）：
  - 调用 handler 之前，用 `reply.Track` 在 ctx 里放结果记录和 token 脱敏函数。`reply.Of` 用它处理 `msg`，并在其中记录原始错误和分类。
  - handler 返回后写访问日志：`method`、`request_id`、`elapsed_ms`、`code`；失败时加上 `reason`、`source`（定义错误的包）、`at`（抛出处，可能为空）、`error`（完整的错误链）和 `With` 附带的键值。有业务状态码的失败记 `Warn`，内部错误记 `Error`，成功记 `Info`。
  - handler panic，或者漏出了 error：经 `errmap.Protocol` 转成 Connect 的 `internal` 错误（HTTP 500），日志记 `Error`（panic 带调用栈）。这是没有返回体的情况。
  - 进入拦截器的请求，响应头都带 `X-Trace-Id`（现在就是这样）。CORS 的 `Access-Control-Expose-Headers` 加上 `X-Trace-Id`，渲染进程才读得到。
- 拦截器之前就拒绝的请求不变：`infra/auth` 和 `app/server` 的 CORS 检查仍然用 `http.Error` 返回纯文本和状态码。
- GO-ERR 检查不变（`connect.NewError` 只出现在 `app/common/errmap`）。

**`shared/errs`**

```go
package errs

// New 定义一个带业务状态码的哨兵错误，只在包级变量里调用，三个参数都写字面量。
// 它用调用者的运行时函数元数据获取定义包，作为 source。
func New(code int32, reason, msg string) *Error

func (e *Error) Code() int32
func (e *Error) Reason() string
func (e *Error) Source() string   // 如 daemon/internal/biz/agentconversation
func (e *Error) At() string       // 文件:行号；只有经 With 抛出的才有
func (e *Error) Fields() []any    // With 附带的键值，写进日志
func (e *Error) Error() string    // msg

// With 返回一份副本，记下调用处的文件和行号，以及键值对（键是字符串）。
func (e *Error) With(keyValues ...any) *Error

// Is 让 errors.Is 认副本：code 相同就是同一个错误。
func (e *Error) Is(target error) bool

// Find 返回错误链里最外层的 *Error。
func Find(err error) (*Error, bool)
```

- 模块照常用 `fmt.Errorf("做什么: %w", ErrX)` 包装；需要位置和现场数据时写 `ErrX.With("id", id)`，外面仍可以再包装。两种写法下 `errors.Is(err, ErrX)` 都成立。
- 需要同时保留底层原因时，用两个 `%w`：`fmt.Errorf("read record: %w: %w", ErrNotFound, err)`。
- `errs` 不保存全局的登记表，`New` 也不做校验；唯一性和前缀由码表生成命令检查（见下）。
- 通用段的哨兵错误定义在 `shared/errs` 里（如 `errs.ErrInternal`、`errs.ErrInvalidArgument`）。app 层的输入校验失败用 `errs.ErrInvalidArgument.With(...)`。
- 现有哨兵错误的去向：

  | 错误                                                                                   | 处理                                                       |
  | -------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
  | `sqlite.ErrBusy`（`infra/store/sqlite`）                                               | 改用 `errs.New`，编号 `200001`                             |
  | `example.ErrNotFound`（`biz/example`）                                                 | 改用 `errs.New`，编号 `299001`                             |
  | `agent.ErrBusy`、`ErrUnknownSession`、`ErrUnavailable`、`ErrInvalid`                   | 本阶段不动；`202` 段随会话迁移登记。在此之前对外是内部错误 |
  | 不会返回给客户端的（`lifecycle.*`、`migrate.ErrDatabaseNewer`、`stream.ErrClosed` 等） | 保持普通的哨兵错误                                         |

- `gochecknoglobals` 现有的排除项已经放行名字以 `Err` 开头的包级变量，不需要改 lint 配置。

**初始编号**

| `code`   | `reason`            | 说明                                  | 定义在               |
| -------- | ------------------- | ------------------------------------- | -------------------- |
| `100001` | `internal`          | 内部错误：没有业务状态码的错误、panic | `shared/errs`        |
| `100002` | `invalid_argument`  | 参数不合法，含请求体解不开            | `shared/errs`        |
| `100003` | `unauthenticated`   | 没有凭证或凭证无效                    | `shared/errs`        |
| `100004` | `forbidden`         | 来源或 Host 不允许                    | `shared/errs`        |
| `100005` | `method_not_found`  | 方法不存在                            | `shared/errs`        |
| `100006` | `timeout`           | 超时                                  | `shared/errs`        |
| `100007` | `cancelled`         | 已取消                                | `shared/errs`        |
| `100008` | `unavailable`       | 服务连不上或正在关闭                  | `shared/errs`        |
| `200001` | `database_busy`     | 数据库写入繁忙                        | `infra/store/sqlite` |
| `299001` | `example_not_found` | 示例记录不存在                        | `biz/example`        |

- 前缀 `299` 留给示例模块，免得占用真实模块的号。
- `shared/errs/prefixes.json` 的初始内容：`100` → `shared/errs`；`200` → `daemon/internal/infra`、`daemon/internal/app`；`201` → `daemon/internal/biz/agentconversation`；`202` → `daemon/internal/platform/agent`；`299` → `daemon/internal/biz/example`；`300` → `server/internal`。`201` 在文件里现在还登记为 `daemon/internal/biz/conversation`，实现模块时改成新名字（2026-11-21，9.3.22）。

**码表生成**

- 命令：`make gen-codes`（`node scripts/gen-codes.mjs`），做法照 `gen-index`。它用一个只依赖标准库的 Go 小程序（`scripts/codes/main.go`，用 `go/parser`）扫描 `shared/`、`daemon/`、`server/` 里所有 `errs.New(...)` 调用，参数不是字面量时报错。
- 输出两个文件，都提交仓库：
  - `docs/status-codes.md`：码表（`code`、`reason`、定义的包、说明），按 `code` 排序。
  - `packages/infra/src/daemon-transport/status-codes.interface.ts`：TS 常量 `StatusCode`（如 `StatusCode.internal === 100001`）。多词属性使用 camelCase，如 `StatusCode.invalidArgument`，对应的日志 reason 是 `invalid_argument`。常量从 `@batonai/infra` 导出。码表是生成的数据，不算业务接口，所以放在 infra；feature 的 service 本来就可以引用 infra。
- 检查：`make codes-check`（`node scripts/gen-codes.mjs --check`）并入 `make lint` 和 `pnpm lint`。以下情况失败：`code` 重复；`reason` 重复；`code` 不是六位或前缀没有登记；定义所在的目录不在这个前缀登记的目录之下；两个输出文件和重新生成的结果不一致。

**前端**

- `DaemonRequestError` 定义在 `packages/infra/src/daemon-transport/daemon-transport.interface.ts`，从 `@batonai/infra` 导出：`code`（数字）、`message`（即 `msg`）、`traceId`（可能为空字符串）。
- `IDaemonTransportService.createClient` 返回 `DaemonClient<Service>`：每个方法成功时返回 `data`，失败时抛出 `DaemonRequestError`。实现是在 Connect 客户端外面包一层，不用 Connect 的拦截器：connect-es 2.3.0 会把拦截器里抛出的错误再包成 `ConnectError`。类型上把每个方法的返回值从响应消息换成它的 `data` 字段的类型；没有内容的方法返回 `undefined`。
- 没有返回体的失败（Connect 客户端抛出的 `ConnectError`）在同一处转成 `DaemonRequestError`，`traceId` 取响应头 `X-Trace-Id`，没有就是空字符串。对应关系：

  | Connect 的错误码                 | 来源                              | `code`   |
  | -------------------------------- | --------------------------------- | -------- |
  | `unauthenticated`                | HTTP 401                          | `100003` |
  | `permission_denied`              | HTTP 403                          | `100004` |
  | `unimplemented`                  | HTTP 404                          | `100005` |
  | `invalid_argument`               | 请求体解不开                      | `100002` |
  | `deadline_exceeded`              | 客户端设置的超时到了              | `100006` |
  | `canceled`                       | 调用方中止了请求                  | `100007` |
  | `unavailable`                    | HTTP 503 等                       | `100008` |
  | `unavailable`（fetch 边界标记）  | 未取消的 `fetch` 抛出 `TypeError` | `100008` |
  | 其余（含 `internal`、`unknown`） | panic、漏出的 error 等            | `100001` |

  D5 的验证结果是 connect-es 2.3.0 把 `fetch` 的 `TypeError` 包成 `Unknown`（2），原始异常在 `cause` 中。`daemon-transport` 在实际 `fetch` 边界将未取消的这类异常标为 `Unavailable`，保留 Connect 的取消和超时语义。
- `issueStreamTicket` 改用拆过包的客户端，直接读 `ticket`。
- data-service：
  - `DaemonInfoDataError` 只表示 `invalid-response`。请求失败时 `DaemonRequestError` 原样往上抛。
  - mapper 的输入从 `GetInfoResponse` 改成 `GetInfoData`，缺少 `info` 时抛 `invalid-response`。
- `daemon-status` 遵循 `design.md` 的错误文案规范。状态卡片提示显示失败原因，遇到 `DaemonRequestError` 时提供共享的「复制诊断信息」按钮。复制内容为 `<message>（code <code>，trace <traceId>）`，`traceId` 为空时省略 trace。

**stream**

- `stream.proto`：`message StreamError { int32 code = 1; string msg = 2; }`，原来的 `message` 字段删掉。
- `platform/stream` 的契约：`Frame.Error` 从字符串改成带 `Code int32`、`Msg string` 的结构体指针（没有错误时为 nil）；`Client.ReportError` 的参数改成 `(code int32, msg string)`。契约里不引用 proto，也不引用 `errs`，只是两个字段。
- `app/ws` 四类 `ReportError`（帧解不开、主进程连接发订阅或取消订阅、原生能力结果不合法、帧没有类型）都用 `100002`。
- 渲染进程的 `daemon-stream` 和主进程的 `daemon-channel` 现在都不读错误帧的内容，重新生成 proto 代码即可。

**devtools**

- `LabService` 不套返回体，`batonctl` 调它的方式不变。
- `daemonapi.Client.Call`：HTTP 200 时解析返回体。`code` 为 `0` 返回整个返回体；非 `0` 返回错误，带 `code`、`msg`、`trace_id`。HTTP 不是 200 时，按上面“前端”的对应关系把 HTTP 状态码换成通用段的 `code`，`msg` 取 Connect 错误 JSON 里的 `message`，取不到就用 HTTP 状态行。
- `batonctl call`：
  - 成功：stdout 输出 `{"result": <整个返回体>, "trace_id": "…"}`，退出码 `0`。
  - daemon 返回失败（`code` 非 `0`，或没有返回体）：stderr 输出 `{"code": <数字>, "msg": "…", "trace_id": "…"}`，退出码 `1`。
  - 证据文件 `calls.jsonl` 两种情况都记下返回体或错误。
- `batonctl` 自己的错误和 `LabService` 的错误不是业务状态码：stderr 输出 `{"msg": "…", "connect_code": "<Connect 错误码的名字>"}`，不带 `code`（默认）；退出码规则为 `2` 用法错误，`3` 连不上 batonlab 或实例不存在，其余 `1`。daemon 启动失败的 fatal reason 仍保存在实例状态中，也附在启动错误的 `msg` 中。
- 票据在 `data.ticket`。

**server**

- 架构检查仍然不覆盖 server（阶段 12 的 D28），只做最小的改动：
  - `server/internal/rpc` 加一个 Connect 拦截器和一个同样用途的辅助函数，用 `shared/envelope` 和 `shared/errs`。
  - `trace_id`：拦截器从有效的 `traceparent` 取 trace id。缺失或无效时，用 `crypto/rand` 生成 32 位十六进制随机数。返回体、响应头 `X-Trace-Id` 和访问日志使用同一个值。随机数读取失败时记录内部错误。
  - `msg`：有业务状态码时是这个错误自己的说明（`Error()`），内部错误固定为 `internal error`；完整的错误链只写访问日志。
  - server 的 handler 漏出错误或 panic 时，拦截器记录原始错误并返回固定的 `internal error`。Connect 按默认方式把这个 Go error 编码为 HTTP 500，已经取得的 trace ID 通过 Connect 的调用上下文写入响应头。

## 4. Electron 与 daemon：生命周期和通信

> 2026-11-18 修订。现有代码尚未按本节实现，迁移任务见第 10 节阶段 7。

### 4.1 进程之间的通道

| 通道              | 方式                                                | 内容                                                                                                                                                            |
| ----------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 主进程 → daemon   | 子进程的 stdin、stdout、信号                        | 管理进程：启动、读取就绪信息、监控意外退出、退出时关闭                                                                                                          |
| daemon → 主进程   | **WebSocket**（`wss://`，主进程作为客户端连接）     | **原生能力请求**：daemon 让主进程发系统通知、设置 Dock 角标、更新托盘状态等（见 4.7）。主进程只订阅这类请求并回报执行结果，**不调用 Connect，也不获取业务数据** |
| 主进程 → 渲染进程 | 窗口、`app://` 协议、证书校验函数、IPC              | 打开窗口；只放行 daemon 证书；把 daemon 的地址和 token 交给渲染进程                                                                                             |
| 渲染进程 → daemon | **HTTPS**：Connect（HTTP/2）+ WebSocket（`wss://`） | 业务通道：获取数据、命令、流式内容和推送                                                                                                                        |
| 渲染进程 → 主进程 | `IDesktopBridge`（IPC）                             | 用户在界面上触发的原生能力（选文件、打开文件夹等，见 4.7）                                                                                                      |

### 4.2 启动流程

**程序入口是 Electron 主进程**（应用身份、签名、自动更新、单实例都依赖这一点），但**daemon 要最先启动**（2026-11-18 确认）：

- 第 1、2 步在主进程一启动就执行，**不等 `app.whenReady()`**。单实例锁、`app.getPath()` 在 ready 之前就能用。
- daemon 启动和 Electron 自身初始化**同时进行**，总耗时取两者中较慢的那个，而不是两者相加。
- 第 5 步（证书校验函数需要 session）和第 7 步（创建窗口）要等 `app.whenReady()`；窗口只在 **Electron 已 ready 且 daemon 已就绪** 两个条件都满足后才创建。
- 就绪等待的 30 秒超时（9.3.8）从拉起 daemon 时开始计时。

1. 主进程申请单实例锁，生成 32 字节随机 token。
2. 启动 daemon（开发：`bin/daemon`；打包后：`Resources/bin/daemon`），参数为 `--listen 127.0.0.1:0 --allowed-origin <页面来源>`，token 通过环境变量 `BATONAI_DAEMON_TOKEN` 传入。
3. daemon 加载或生成长期证书（见 4.5），开始监听后往 stdout 输出一行：`{"event":"ready","port":N,"version":"...","pid":N,"cert_sha256":"...","cert_pem":"..."}`。`cert_pem` 是证书本身（公开信息，不含私钥），给主进程的 Node 端 TLS 客户端用。主进程最多等 30 秒（9.3.8），超时就弹窗报错并退出。
4. 主进程检查 daemon 版本与 app 版本是否一致：生产环境不一致就报错退出，开发时只打警告。
5. 主进程用 `session.setCertificateVerifyProc` 设置证书校验：只放行 daemon 的证书（见 4.5）。
6. 主进程用 `ws` 库连接 `wss://127.0.0.1:N/stream`，订阅原生能力请求（见 4.4、4.7）。连接失败不阻塞窗口打开，后台按重连策略继续尝试。
7. 主进程创建窗口。渲染进程通过 `ipcRenderer.invoke('daemon:get-endpoint')` 获取 `{ baseUrl: "https://127.0.0.1:N", wsUrl: "wss://127.0.0.1:N/stream", token }`，主进程会校验请求来源。不用 `additionalArguments`，避免 token 出现在进程命令行中。
8. 渲染进程用 `@batonai/core` 创建 Connect 客户端（自动带 `Authorization: Bearer <token>`），再换票据，建立 WebSocket（见 4.4）。

### 4.3 Connect 和 WebSocket 的分工

| 用途               | 走哪条           | 说明                                                                                                                                     |
| ------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 获取数据           | Connect 普通调用 | 例如 `GetSession`、`ListTasks`                                                                                                           |
| 命令               | Connect 普通调用 | 例如 `Submit`、`UpdateConversation`、`InterruptTurn`。短操作直接返回结果，长任务返回创建的资源（见下）；失败时返回业务状态码（3.1、3.2） |
| 流式内容、主动推送 | WebSocket        | 智能体逐字输出、任务进度、状态变化等。推送让界面更快看到变化；推送的每样内容都能用 Connect 查到                                          |

- 每个窗口**只开一条 WebSocket**，所有推送都走这一条，靠帧的类型区分。主进程另外有自己的一条 WebSocket，只接收原生能力请求。
- 渲染进程通过 WebSocket 发出的帧，只用于订阅、取消订阅、确认收到和续传，**不用来发命令**。
- 关闭 WebSocket 或关闭窗口**不会取消任务**；取消任务必须显式调用 `CancelTask`。
- Connect 在渲染进程里只用普通调用，不用 Connect 的服务端推流。
- **命令默认不做幂等**（2026-11-20 确认）：不带客户端生成的请求 ID，不保存回执，重复调用就是重复执行。只有需求明确要求时，才为那一个命令单独设计。
- **短操作和长任务**（2026-11-20 确认）：按“完成时间由谁决定”来分。
  - 只读写本地库和文件，或只向 provider 发一条控制指令的，是短操作：同步执行，响应里直接返回结果。
  - 要等 agent 运行，或等外部进程产出结果的，是长任务：命令创建一个资源（如一次提交、一个 fork 出的会话）并立即返回它，进度和结果通过 Connect 查询这个资源得到。
- **补读走 Connect**（2026-11-20 确认）：WebSocket 只做主动推送。客户端发现推送不连续、重连或收到 `ResyncRequired` 时，用 Connect 取缺的部分。

### 4.4 WebSocket 设计

**鉴权：两类客户端**

`/stream` 有两类客户端，daemon 按握手请求区分，规则互斥：

| 客户端                 | 怎么识别                              | 鉴权                                                                                            | 能收到什么       |
| ---------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------- |
| 渲染进程（浏览器）     | 握手**带 `Origin`**（浏览器一定会带） | `Origin` 必须在白名单里，并带一次性票据                                                         | 业务事件         |
| 主进程（Node 的 `ws`） | 握手**不带 `Origin`**                 | 必须带 `Authorization: Bearer <token>`（Node 客户端可以设置请求头，token 本来就是主进程生成的） | 只有原生能力请求 |

- 带了 `Origin` 却用 Bearer token，或者没带 `Origin` 却用票据，一律拒绝。
- 同一时间只允许一条主进程连接；新的主进程连接建立时，旧的那条被关闭。

**渲染进程的一次性票据**

浏览器的 `WebSocket` 不能设置 `Authorization` 请求头，所以：

1. 渲染进程调用 `DaemonService/IssueStreamTicket`（带 token），拿到票据。
2. 连接 `wss://127.0.0.1:N/stream?ticket=<票据>`。
3. daemon 校验票据：32 字节随机数，**30 秒内有效，只能用一次**，用过或过期立即作废。票据即使出现在日志里也没有价值。
4. 每次重连都重新换一张票据。

**消息格式**（`proto/batonai/daemon/v1/stream.proto`）

WebSocket 使用 JSON 时按 proto 字段名编码。开发中的双方与 batonctl 发送的键都是下划线写法，二进制帧的字段编号保持原样。

```proto
message ClientFrame {           // 渲染进程 → daemon
  oneof kind {
    Subscribe subscribe = 1;    // 订阅某些主题（会话、任务等）
    Unsubscribe unsubscribe = 2;
    Resume resume = 3;          // 断线重连后，从 after_seq 之后续传
    Ack ack = 4;
    NativeResult native_result = 5;   // 只有主进程发：原生能力请求的执行结果
  }
}

message ServerFrame {           // daemon → 渲染进程 / 主进程
  uint64 seq = 1;               // 递增序号，用于续传
  oneof kind {
    Event event = 2;            // 业务事件（逐字输出、任务进度……），只发给渲染进程
    Heartbeat heartbeat = 3;
    ResyncRequired resync_required = 4;
    StreamError error = 5;
    NativeRequest native_request = 6; // 原生能力请求，只发给主进程（见 4.7）
    Subscribed subscribed = 7;  // 订阅已生效，只发给发出 Subscribe 的那条连接
  }
}

message Event {
  string topic = 1;
  string payload = 2;           // JSON 对象的文本，里面带 type；为空表示只通知 topic 有变化
}

message Subscribed { repeated string topics = 1; }

message StreamError {
  int32 code = 1;               // 业务状态码（3.2）
  string msg = 2;
}
```

**业务事件用通用的 `Event`**（2026-11-20 确认）

- stream 不认识任何业务类型。`payload` 里的 `type` 说明这是哪种推送，由前端的业务层处理：data-service 解析，feature 按 `type` 分流。
- 新增一种推送不用改 proto。
- 原生能力仍是强类型，随需要逐步加入 `NativeRequest`。

**订阅**（2026-11-20 确认）

- 业务层按需订阅：用到哪个 topic 才订阅，不用时取消。topic 精确匹配，不支持通配符。
- daemon 按连接记录订阅的 topic，发布时只放进订阅了这个 topic 的连接的发送队列。订阅只跟着连接走，不落库；重连后渲染进程把当前的 topic 重新订阅一遍。
- daemon 处理完 `Subscribe` 后回一帧 `Subscribed`，带上这次生效的 topic。这一帧不进入续传缓冲。
- 业务层等到 `Subscribed` 再用 Connect 取当前状态。订阅走 WebSocket，取状态走 Connect，两条通道的先后没有保证；不等确认的话，两者之间产生的事件可能既不在取到的状态里，也没有推送过来。

**错误帧和关闭码**（2026-11-20 确认）

- `StreamError` 只用于连接本身的问题，如帧的编码和握手协商的不一致。业务失败不通过它传：WebSocket 只推送，轮次失败是一条事件，失败原因在事件的载荷里。
- 握手被拒（来源不允许、票据无效）发生在升级之前，属于“没进入业务处理”（3.1）：只有 HTTP 状态码，没有返回体。
- 关闭码登记在下表，新增的关闭码都加在这里。

  | 关闭码 | 含义                               |
  | ------ | ---------------------------------- |
  | `4000` | 新的主进程连接建立，旧的那条被关闭 |
  | `4008` | 发送队列满了（见“背压和合并”）     |

**断线续传**

- daemon 保留最近一批事件（最近 1 万条，或最近 5 分钟，以先到为准）。
- 重连后渲染进程发送 `Resume(after_seq = 上次收到的序号)`，daemon 补发漏掉的事件。
- 漏掉的事件已经被清掉时，daemon 发送 `ResyncRequired`：渲染进程先用 Connect 重新获取当前状态，再继续订阅。
- 会触发重连的情况：开发时页面热更新、页面刷新、电脑休眠后唤醒、连接被断开。
- 重连间隔：0.5 秒起，每次翻倍，最多 10 秒，加随机抖动。

**心跳**

- daemon 每 15 秒发一次 WebSocket ping，并设置读超时：30 秒内没收到 pong 就断开。
- 浏览器的 JS 看不到 ping/pong，所以 daemon 同时每 15 秒发一个 `Heartbeat` 帧。渲染进程 30 秒内没收到任何帧，就主动重连。

**背压和合并**

- 每个连接的发送队列最多 1024 帧。队列满了，daemon 用关闭码 `4008` 断开连接；渲染进程重连后通过 `Resume` 或重新同步恢复。一个慢窗口不会拖慢整个 daemon。
- 智能体逐字输出这类高频事件随业务模块引入，届时 daemon 每 30–50 毫秒合并一次再发送。

**Go 端实现要点（gorilla/websocket v1.5.3）**

- `Upgrader.CheckOrigin` 必须自定义为白名单（只放行 `--allowed-origin`）。gorilla 默认要求 `Origin` 和 `Host` 相同，会把 `app://batonai` 和 Vite 地址都拒掉。
- 每个连接用一个 goroutine 负责写（gorilla 不允许并发写），每次写设置 10 秒的写超时；用 `SetReadLimit` 限制单帧大小（1 MiB）。
- gorilla 不支持 `context`，连接关闭用读写超时和 `Close` 处理。
- WebSocket 走单独的 HTTP/1.1 连接（TLS 协商 `http/1.1`），Connect 走 HTTP/2。Go 的 TLS 服务端默认同时支持两者。

### 4.5 HTTPS 与长期证书

**为什么用 HTTPS**：Chromium 只在 HTTPS 上使用 HTTP/2。用 HTTPS 后，Connect 的普通调用并发不受 HTTP/1.1 每个地址 6 个连接的限制，本机流量也是加密的。

**证书**（2026-11-18 确认使用长期证书）

| 项目         | 规定                                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| 存储位置     | daemon 写入自己的 `<home>/tls/`。开发和正式版的根目录以及 `BATONAI_HOME` 的约定见 9.3.11。            |
| 文件权限     | 目录 0700，私钥文件 0600；Windows 上设置为只有当前用户能访问。写入时先写临时文件再改名，避免写一半    |
| 证书内容     | ECDSA P-256；**只作服务端证书**（不是 CA，不能签发其他证书）；只对 IP `127.0.0.1` 有效                |
| 有效期       | 生效时间往前推 1 天（防止时钟偏差），有效期 10 年                                                     |
| 自动重新生成 | 文件缺失、损坏、私钥和证书不匹配、参数不符合上一行要求、剩余有效期不足 30 天时                        |
| 指纹传递     | daemon 每次启动都在就绪信息里输出 `cert_sha256`，主进程**只信任这次握手拿到的指纹**，不自己读证书文件 |
| 系统信任     | **绝不加入系统的证书信任列表**                                                                        |

**主进程的证书校验函数**

- 请求的主机是 `127.0.0.1`、证书指纹与握手拿到的一致：返回 `0`（放行）。
- **其他所有请求返回 `-3`**，交回 Chromium 的默认校验。不能一律放行，否则 app 访问其他网站时会失去证书保护。
- 只比对指纹，**不看有效期**，所以就算证书过期或用户改了系统时间，也不影响连接。

**主进程 WebSocket 客户端的证书校验**（Node 的 TLS，`setCertificateVerifyProc` 管不到）

- `ws` 的 TLS 选项使用握手拿到的 `cert_pem` 作为唯一的 `ca`。先确认 PEM 指纹与 `cert_sha256` 一致，再用 `allowPartialTrustChain: true` 让 Electron 内置 Node 信任这个非 CA 证书，并在 `checkServerIdentity` 中校验主机名和指纹。
- 证书校验发生在 TLS 握手阶段，**早于发送 HTTP 请求**，所以 token 不会发给冒充者。不能用“先关闭校验、连上后再比对指纹”的做法，那样 token 已经发出去了。
- 这条路**会检查有效期**（Node 的限制）。靠证书参数兜底：有效期 10 年、剩余不足 30 天就重新生成、生效时间往前推 1 天。只有用户把系统时间往回调超过 1 天才会连不上，表现为连接失败并记日志，不会造成安全问题。

**风险说明**：私钥长期存放在磁盘上，同一用户下的其他程序能读到。但冒充 daemon 还需要占住它的端口，并且每个请求还要带每次启动都会变的 token；TLS 用的是临时密钥交换，私钥泄露也解不开以前的通信。

### 4.6 编码

- **开发时用 JSON，生产用二进制**（2026-11-18 确认），Connect 和 WebSocket 都一样。
- Connect：渲染进程按构建模式设置 `useBinaryFormat`。daemon 两种格式都接受。
- WebSocket：用子协议协商，`batonai.v1.proto`（二进制帧）或 `batonai.v1.json`（文本帧，内容是 protobuf 的 JSON 格式）。daemon 两种都支持。

### 4.7 原生能力分工

“原生能力”指只有 Electron 主进程才能调用的系统功能，比如系统通知、Dock 角标、托盘图标、文件选择框。

**daemon 发起的原生能力，由 daemon 通过 WebSocket 直接请求主进程**（2026-11-18 确认），不经过渲染进程转发。这样即使没有窗口，也能正常发通知、更新角标。

| 场景                                       | 做法                                                                                                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| daemon 发起：系统通知（如“任务完成”）      | daemon 发 `NativeRequest.show_notification`，主进程用 Electron 的 `Notification` 发送。用户点击通知时，主进程显示并聚焦窗口，再通过 IPC 让渲染进程跳转到通知里指定的位置 |
| daemon 发起：Dock 角标、托盘状态           | daemon 发 `NativeRequest.set_badge` 等，主进程调用 `app.setBadgeCount` 等接口                                                                                            |
| 用户在界面上操作触发（选文件、打开文件夹） | 渲染进程直接调用 `IDesktopBridge`，不经过 daemon                                                                                                                         |
| 系统休眠和唤醒                             | daemon 自己检测（时钟跳变、连接断开后重试）；真的需要主进程通知时，复用 stdin 管道发一行 JSON（如 `{"event":"resume"}`）                                                 |

**约定**

- 每个 `NativeRequest` 带 `request_id`；主进程执行后回一个 `NativeResult`（成功，或带错误原因）。daemon 不阻塞等待结果，只用来记录日志和重试。
- 主进程只执行 `NativeRequest` 里定义好的操作，**不执行任意命令**。新增原生能力必须先在 proto 里加类型。
- 主进程连接断开期间产生的请求，重连后按序号续传（和渲染进程相同的机制）。过期没有意义的请求（比如很久以前的通知），daemon 在续传时可以丢弃。
- 依赖方向：daemon 通过推送“请求”主进程做事，主进程只回报结果，不反过来调用 daemon 的业务接口。

### 4.8 窗口和退出

**关闭窗口 ≠ 退出 app**（2026-11-18 确认）：

- 点窗口的关闭按钮时**只隐藏窗口**。渲染进程继续运行，WebSocket 保持连接。通知和角标由主进程负责（见 4.7），和窗口是否存在无关。
- macOS：点 Dock 图标时重新显示窗口。
- **只有明确退出才退出**：`Cmd+Q`、菜单里的“退出 BatonAI”（以后支持 Windows、Linux 时加托盘菜单的“退出”）。
- 实现：在 `before-quit` 里设置“正在退出”的标志；窗口的 `close` 事件在没有这个标志时调用 `preventDefault()` 并隐藏窗口。
- 第一版只打 macOS 安装包。以后支持 Windows、Linux 时**必须同时加托盘图标**，否则窗口隐藏后用户找不回来。

**退出流程**

1. 明确退出时，主进程销毁窗口，然后关闭 daemon 的 stdin，再发 SIGTERM（Windows 直接结束进程），最多等 10 秒（9.3.8）。
2. 主进程崩溃时，daemon 读到 stdin EOF，自己优雅退出。
3. daemon 运行中意外退出：第一版弹窗提示（收到 fatal 行时按 `reason` 给出提示），给出 daemon 的日志目录（`<home>/logs/`，见 9.3.11），然后退出 app（自动重启策略见第 13 节）。

## 5. 本机安全

- daemon 只监听 `127.0.0.1`。`--listen` 不是回环地址时拒绝启动。
- **HTTPS**：长期证书 + 指纹锁定，主进程只放行这一张证书（见 4.5）。
- **Connect 请求**：每个请求都校验 token，用固定耗时比较；浏览器预检不带 token，但仍严格校验 Host、来源、请求方法和请求头。
- **WebSocket**：渲染进程用一次性票据 + `Origin` 白名单；主进程不带 `Origin`，必须带 Bearer token（见 4.4）。**WebSocket 不受 CORS 保护**，所以 daemon 必须在握手时自己检查 `Origin`，防止跨站 WebSocket 劫持。
- 主进程只执行 proto 里定义好的原生能力请求，不执行任意命令（见 4.7）。
- 所有请求（包括 WebSocket 握手）都校验 Host 头必须是 `127.0.0.1:<端口>` 或 `localhost:<端口>`，防 DNS 重绑定。
- CORS 只放行启动参数传入的来源（开发：Vite 地址；生产：`app://batonai`）。
- 页面 CSP：`connect-src 'self' https://127.0.0.1:* wss://127.0.0.1:*`。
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

**尽量少做数据转换**（2026-11-21 确认，全局适用）。同一份数据每多转一次，就多一份要维护的结构、多一处可能出错和变慢的地方。

- **只在跨层防腐的边界转换**：
  - daemon：provider 的原生协议在 `platform/agent` 的 adapter 里转成统一的条目和事件；契约和 proto 在 app 层互转（9.3）。provider 各自的特殊情况（多余的提示、重复的报错、改名的工具）都在这里处理掉。
  - 前端：只有 data-service 把 proto 转成领域类型（7.10），JSON 载荷用 zod 校验。
- **转换只做隔离需要的最小量**：结构跟协议保持一致，不改名、不重新组装。唯一的例外是键名的写法：daemon、proto 和线上的 JSON 用下划线，前端的领域类型用驼峰，由 data-service 改（2026-11-21 确认，9.9.3）；provider 原样透传的内容（工具的 `input`、`result` 等）不改。
- **data-service 以上不再转换**：feature 的 model 直接持有领域对象，不复制成另一种结构；不建 view model 层，不做多级投影。
- **派生值按需计算**：分组、折叠、选出最终回答这类界面需要的结果，写成 model 的 getter（computed）或纯函数，结果引用原来的对象，不复制字段。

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

服务放置：跨平台的服务（契约和实现）放 `packages/core`，以后 Web 端可以直接复用或替换实现；只属于桌面端的服务放 `apps/desktop/src/{main,renderer}/services/`。2026-11-18 修订：跨平台的服务按 7.10 放进 infra、data-service 或 features。测试时用 `ServiceCollection` 注册假实现替换真实服务。

**目录约定**（2026-11-18 修订，完整规则见 7.6）

```
packages/core/src/daemon-client/
├── daemon-client.interface.ts          # 契约：IDaemonClientService 标识 + 接口 + 相关类型
├── index.ts                            # 只导出契约
└── impl/
    └── daemon-client-service.ts        # 实现：class DaemonClientService extends Disposable implements IDaemonClientService
packages/core/src/register.ts           # registerCoreServices(registry)：唯一碰实现的导出
apps/desktop/src/{main,renderer}/services.ts   # 各进程的组装入口
```

```ts
// daemon-client.interface.ts（契约）
export interface IDaemonClientService extends BrandedService {
  getInfo(): Promise<DaemonInfo>;
}
export const IDaemonClientService = createServiceId<IDaemonClientService>()('daemonClientService');

// impl/daemon-client-service.ts（实现）
export class DaemonClientService extends Disposable implements IDaemonClientService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [ILoggerService, IDesktopBridgeService] as const; // 依赖清单，固定写在类的第一行
  constructor(
    private readonly logger: ILoggerService, // 普通构造函数，只依赖接口
    private readonly bridge: IDesktopBridgeService,
  ) {
    super();
  }
}

// packages/core/src/register.ts：在参数类型里声明“需要外部先提供 desktopBridgeService”
export const registerCoreServices = defineModule(
  (r: ServiceRegistry<'instantiation' | 'desktopBridgeService'>) =>
    r.register(ILoggerService, LoggerService).register(IDaemonClientService, DaemonClientService),
);

// apps/desktop/src/renderer/services.ts（组装入口）
const registry = registerCoreServices(
  new ServiceRegistry().register(IDesktopBridgeService, DesktopBridgeService),
);
```

- 构造函数的参数**只能是接口**。
- 服务标识和接口同名（`IXxxService`），名字字符串用接口名去掉 `I` 后的小驼峰形式（`'xxxService'`）；接口继承 `BrandedService`，防止普通对象被当成服务注入；实现类用 `declare readonly _serviceBrand: undefined`。
- 父子容器：`container.childRegistry()` 注册子容器的服务，再 `container.createChild(registry)`。
- React：`<InstantiationContext>` 包住根组件，组件里用 `useService(IXxxService)`；读 model 的组件用 `observer` 包住（见 7.7）。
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
- 2026-11-18 修订：TS 的边界规则改为按 `impl/` 目录判断，并新增目录、命名、服务写法、MobX 等约定检查；`test:boundaries` 改为固定的样例目录。详见 7.8，Go 部分不变。

### 7.6 TS：服务、Manager 与 Model 的约定（2026-11-18 确认）

**模块结构**

```
packages/core/src/daemon-stream/
├── daemon-stream.interface.ts        # 契约：IDaemonStreamService、IDaemonStreamModel、相关类型、服务标识
├── index.ts                          # 只导出契约（只有包才需要；apps 里的模块没有 index.ts）
└── impl/
    ├── daemon-stream-service.ts      # class DaemonStreamService extends Disposable implements IDaemonStreamService
    ├── daemon-stream-model.ts        # class DaemonStreamModel implements IDaemonStreamModel
    ├── connection-manager.ts         # class ConnectionManager extends Disposable
    ├── subscription-manager.ts       # class SubscriptionManager extends Disposable
    └── daemon-stream-service.test.ts
```

- 每个模块一个目录。**顶层只放 `<模块>.interface.ts` 和 `index.ts`**；service、model、manager、纯函数和测试都放在 `impl/` 里。
- **一个 service 一个目录**（全仓库适用，2026-11-18 补充）：service 和它的 model、manager、mapper 放在同一个目录的 `impl/` 里；一个包里有几个 service 就有几个目录。manager 按归属放：只有哪个 service 创建它，就放在哪个 service 的目录里。
- 契约由另一个包实现时（如 infra 定义的 `IDaemonEndpointService` 由桌面端提供），实现方的模块目录里只有 `impl/`，不再重复写契约。
- 2026-11-18 修订：`packages/core` 拆分为 infra、data-service、features（7.10）。本节示例里的 `packages/core/src/daemon-stream` 迁移到 `packages/infra/src/daemon-stream`，迁移后不再有 model（infra 不用 MobX，见 7.10）。
- 主进程的服务同样每个一个目录：`apps/desktop/src/main/services/<模块>/{<模块>.interface.ts, impl/}`。

**命名**

| 对象             | 文件                                                                               | 名字                                                                    |
| ---------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 服务契约         | `<模块>.interface.ts`                                                              | `IXxxService`，标识字符串 `'xxxService'`                                |
| model 契约       | 同上（和服务契约放在一起）                                                         | `IXxxModel`                                                             |
| 服务实现         | `impl/<模块>-service.ts`                                                           | `XxxService`                                                            |
| model 实现       | `impl/<名字>-model.ts`                                                             | `XxxModel`                                                              |
| manager          | `impl/<名字>-manager.ts`                                                           | `XxxManager`                                                            |
| 数据服务（7.10） | 契约 `<模块>.interface.ts`，实现 `impl/<模块>-service.ts`，模块目录以 `-data` 结尾 | `IXxxDataService`，标识字符串 `'xxxDataService'`；实现 `XxxDataService` |
| 数据转换（7.10） | `impl/<名字>-mapper.ts`                                                            | 纯函数                                                                  |
| 测试             | `<被测文件名>.test.ts(x)`                                                          | —                                                                       |
| 其他（纯函数）   | `impl/<名字>.ts`                                                                   | —                                                                       |

- 文件名一律中划线（kebab-case）。**除 `.interface.ts`、`.test.ts(x)` 和 Storybook 的 `.stories.tsx` 外不允许其他点号后缀**（不写 `.service.ts`、`.model.ts`、`.manager.ts`）。
- 2026-11-18 修订（7.12）：样式改用 Tailwind 类名，不再使用 `.module.css`，文件名规则不新增点号后缀。
- 豁免：`packages/bedrock`（复制来的基础库，有 `index.common.ts`、`context.web.tsx` 等）、`packages/proto`（生成的 `*_pb.ts`）、工具规定的文件名（`env.d.ts`、`*.config.ts`）。

**服务**

- 服务**一律是 class**，`extends Disposable implements IXxxService`。不允许用对象字面量实现服务；**只有测试里的假实现可以用对象字面量**。
- 服务持有的子对象（manager、`reaction` 的返回值、Emitter、定时器包装等）都用 `this._register(...)` 交给 `Disposable` 统一释放。只有需要特定释放逻辑（如先关闭 socket 再清队列）时才重写 `dispose()`，并且必须调用 `super.dispose()`。
- 生产代码不用 `registerInstance`。原来用对象注册的两处改为 class：
  - `IDesktopEnvironmentService`：`class DesktopEnvironmentService`，在构造函数里从 `app` 计算路径，主进程入口不再手写对象。
  - `IDesktopBridgeService`：`contextBridge` 传对象时**会丢掉原型**，class 的方法过不去。所以 preload 只暴露一个普通函数对象（类型 `DesktopBridgeApi`，它是 IPC 通道，不是服务）；渲染进程用 `class DesktopBridgeService` 包装 `window.desktopBridge` 并正常注册。

**Manager**

- 什么时候拆：
  - **按功能拆**：一个服务内部有几块相对独立的逻辑（如连接管理和订阅管理），各拆成一个 manager。
  - **多实例**：服务需要管理一组同类对象（如多个会话），用 `XxxManager` 负责这组对象的创建、查找和释放，对象本身也用 `createInstance` 创建。
  - 一两百行以内、逻辑单一的服务不用拆。
- Manager 是 `impl/` 内部的 class，`extends Disposable`，写 `static readonly deps`；**由服务通过 `IInstantiationService.createInstance` 创建，不注册到容器，不从模块导出**。

```ts
export class DaemonStreamService extends Disposable implements IDaemonStreamService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IInstantiationService] as const;
  private readonly _model = new DaemonStreamModel();
  readonly model: IDaemonStreamModel = this._model;
  private readonly subscriptions: SubscriptionManager;
  private readonly connection: ConnectionManager;
  constructor(binary: boolean, instantiation: IInstantiationService) {
    super();
    this.subscriptions = this._register(instantiation.createInstance(SubscriptionManager));
    this.connection = this._register(
      instantiation.createInstance(ConnectionManager, binary, this._model, this.subscriptions),
    );
  }
}
```

- 两条风险和对策：
  - bedrock **不会自动释放** `createInstance` 创建的对象，所以创建结果必须交给 `_register`（由 lint 检查，见 7.8）。
  - `createInstance` 的依赖编译时检查不出来（见 7.4“编译时仍然发现不了的情况”）。按功能拆的 manager **在服务构造函数里创建**，这样“所有服务都能创建”的组装测试会顺带检查 manager 的依赖；运行中按需创建的实例（多实例的情况）要有单元测试覆盖创建过程。

**Model（贫血模型）**

- 契约里声明只读接口 `IXxxModel`（所有属性 `readonly`），**class 放在 `impl/`**。契约不依赖 MobX。
- `class XxxModel implements IXxxModel`：只有字段和 getter，构造函数里调用 `makeAutoObservable(this)`。**getter 会自动成为 computed**；getter 必须是纯计算，不能有副作用。不允许普通方法、setter 和 action。
- 性能优先（2026-11-21 修订）：尽量用性能最高的写法。可以传 overrides，即 `makeAutoObservable(this, { data: observable.ref })`：整体替换的字段用 `observable.ref`，Map 和数组只在增删时通知的用 `observable.shallow`，界面不读的字段写 `false`。数据量大的 model 按读取的粒度拆开（例如按轮次建索引），让一处变化只通知读它的组件（9.9）。
- 服务通过契约只暴露 `readonly model: IXxxModel`；修改只发生在本模块的 service 或 manager 里，并且包在 `runInAction` 里。

```ts
// daemon-stream.interface.ts
export interface IDaemonStreamModel {
  readonly status: DaemonStreamStatus;
  readonly connected: boolean;
}

// impl/daemon-stream-model.ts
export class DaemonStreamModel implements IDaemonStreamModel {
  status: DaemonStreamStatus = 'connecting';
  get connected(): boolean {
    return this.status === 'connected';
  }
  constructor() {
    makeAutoObservable(this);
  }
}
```

**状态和事件分开**：持续存在、界面要显示的状态放进 model，不再提供 `onXxxChanged` 之类的事件（`IDaemonStream` 的 `status` + `onStatus` 改为 `model.status`）；服务之间需要监听状态变化时用 `reaction`，返回值交给 `_register`。一次性的事件（主题推送、resync 请求）继续用 bedrock 的 `Emitter`。

2026-11-18 修订：这条只适用于 features 和渲染进程。infra 不用 MobX，状态对外用“读值 + 事件”（7.10）；`IDaemonStreamService` 迁到 infra 后由 `model.status` 改为 `status` + `onDidChangeStatus`，feature 用事件更新自己的 model。

### 7.7 渲染层状态管理：MobX（2026-11-18 确认）

- 范围：**只用于 `packages/features/*` 和渲染进程**。主进程、preload、bedrock 不引入 MobX，主进程的状态通知继续用 `Emitter`。
- 不用装饰器：用 `makeAutoObservable`，与 7.4 去掉 `experimentalDecorators` 的决定一致；贫血 model 不会被继承，正好满足 `makeAutoObservable` 的限制。需要时传 overrides，选性能最高的写法（7.6，2026-11-21 修订）。
- 渲染进程入口在创建服务之前调用 `configure({ enforceActions: 'always' })`：在 action 之外修改 observable 会发出警告。
- React：组件用 `useService` 取服务，读 `service.model`；读 model 的组件用 `mobx-react-lite` 的 `observer` 包住。组件里不保存从 model 复制出来的状态。
- `IDaemonStatusService` 在连接成功和 resync 时通过 `IDaemonInfoDataService` 刷新数据，视图读取连接状态、信息和错误。
- 测试：feature 包和桌面端 Vitest 的 setup 文件同样设置 `enforceActions: 'always'`，并且**把 `[MobX]` 开头的警告变成测试失败**，用来发现在 action 之外修改 model 的代码。

### 7.8 约定的检查与 AI 引导（2026-11-18 确认）

分三层：先让 AI 一开始就写对（引导），写错了一定被拦住（检查），报错本身告诉 AI 怎么改（反馈）。

#### 引导

1. **AGENTS.md 只写硬规则**，约 10 行，见 8.1；理由和示例都在本节和 7.6、7.7，AGENTS.md 只给链接。
2. **标准示例模块**：infra 的 `packages/infra/src/daemon-stream`（service + manager）、data-service 的 `packages/data-service/src/daemon-info-data`（DataService + mapper）、feature 的 `packages/features/daemon-status`（service + model + views）。
3. **脚手架 `pnpm new:service`**：

   ```
   pnpm new:service <infra|data-service|feature:包名|main|renderer> <模块名> [--model] [--manager a,b] [--dry-run]
   pnpm new:feature <名字> [--dry-run]
   ```

   - 生成契约、实现和测试。`--model` 用于 feature 和 renderer，data-service 额外生成 mapper 和测试。
   - 在 `register.ts` / `services.ts` 的标记注释（`// new:service:register`、`// new:service:ids`）处插入注册语句和组装测试的服务列表，然后执行 `make gen-index` 和 Biome 格式化。
   - 契约的注释里写入占位符 `TODO(new:service)`，lint 要求必须替换成真实说明（输入输出、错误、并发、副作用）。
   - 模块名不是中划线或目录已存在时直接报错退出。
   - `pnpm test:scaffold` 在临时目录生成 feature 和各层服务，填好契约说明后执行 lint、类型检查和测试。
   - `new:feature` 创建 workspace 包、对外服务、注册入口和 Tailwind 视图，更新桌面端的组装和依赖。
4. **模块索引自动生成**：`gen-index` 改为在各 `impl/*-service.ts` 里查找 `implements IXxxService` 来确定实现路径，去掉现在给 preload 和 `services.ts` 写死的例外；`--check` 发现索引过期时 lint 失败。

不加子目录 AGENTS.md，也不加只对某一个 AI 工具生效的 skill 或 hook。规则只维护一份，脚手架和 lint 对所有 AI 工具都有效。

#### 检查

单个文件内的写法交给 **Biome GritQL 插件**（`biome-plugins/*.grit`，在 `biome.json` 的 `plugins` 里用 `includes` 限定路径）；路径、目录和跨文件关系交给**架构脚本**（拆成 `scripts/arch/<规则>.mjs`，入口仍接在 `pnpm lint` 里）；静态检查做不到的部分交给**测试**。

| 编号       | 规则                                                                                                                                                                                                                                                                                                                                  | 工具                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| TS-SVC-01  | 非测试文件不能用对象字面量实现服务：`const x: IXxxService = {…}`、`{…} satisfies IXxxService`、`{…} as IXxxService`                                                                                                                                                                                                                   | GritQL                                                            |
| TS-SVC-02  | `impl/*-service.ts` 导出的类以 `Service` 结尾、`extends Disposable`、`implements IXxxService`，第一个成员是 `static readonly deps`                                                                                                                                                                                                    | GritQL                                                            |
| TS-SVC-03  | 非测试文件不能 `new XxxService(…)` / `new XxxManager(…)`，要用容器或 `createInstance`                                                                                                                                                                                                                                                 | GritQL                                                            |
| TS-SVC-04  | 生产代码不能调用 `registerInstance`                                                                                                                                                                                                                                                                                                   | GritQL                                                            |
| TS-SVC-05  | 重写了 `dispose()` 的服务或 manager 必须调用 `super.dispose()`                                                                                                                                                                                                                                                                        | GritQL                                                            |
| TS-MGR-01  | `impl/*-manager.ts` 的类以 `Manager` 结尾、`extends Disposable`、有 `static readonly deps`；`createInstance(...)` 的结果必须交给 `this._register(...)`                                                                                                                                                                                | GritQL                                                            |
| TS-MDL-01  | `impl/*-model.ts` 的类以 `Model` 结尾、`implements IXxxModel`、构造函数调用 `makeAutoObservable(this)`（可带 overrides，9.9 要改检查）；除构造函数和 getter 外没有其他成员方法，也没有 setter                                                                                                                                         | GritQL                                                            |
| TS-MDL-02  | `*.interface.ts` 里 `IXxxModel` 的属性都是 `readonly`                                                                                                                                                                                                                                                                                 | GritQL                                                            |
| TS-MDL-03  | `runInAction`、`makeAutoObservable`、`reaction` 只出现在 `impl/` 里                                                                                                                                                                                                                                                                   | GritQL                                                            |
| TS-MOBX-01 | `apps/desktop/src/{main,preload}/**`、`packages/bedrock/**`、`**/*.interface.ts` 不能引入 `mobx`、`mobx-react-lite`；`mobx-react-lite` 只能在渲染进程和 `packages/ui` 的组件里用。阶段 10 修订：MobX 只能在 `packages/features/*` 和渲染进程里用，`mobx-react-lite` 只能在 features 的 `views/` 和渲染进程里用（见 7.10 TS-LAYER-04） | Biome `noRestrictedImports`（overrides 按路径配置）               |
| TS-DIR-01  | `/impl/` 只能被本模块、`register.ts`、`services.ts` 引用（替代现在按同名文件配对的规则）                                                                                                                                                                                                                                              | 架构脚本                                                          |
| TS-DIR-02  | 模块顶层只允许 `*.interface.ts` 和 `index.ts`；`*-service.ts`、`*-model.ts`、`*-manager.ts` 只能在 `impl/` 里                                                                                                                                                                                                                         | 架构脚本                                                          |
| TS-DIR-03  | 每个 `IXxxService` 契约在某个 `impl/*-service.ts` 里有且只有一个生产实现                                                                                                                                                                                                                                                              | 架构脚本                                                          |
| TS-NAME-01 | 文件名中划线；点号后缀只允许 `.interface`、`.test`；豁免范围见 7.6                                                                                                                                                                                                                                                                    | Biome `useFilenamingConvention`（大小写）+ 架构脚本（后缀白名单） |
| TS-NAME-02 | 服务接口以 `Service` 结尾，`createServiceId` 的字符串与接口名一致；模块目录名是接口名去掉 `I` 和 `Service` 后的中划线形式（`IDaemonStreamService` → `daemon-stream/`）；model 接口以 `Model` 结尾                                                                                                                                     | 架构脚本                                                          |
| TS-DOC-01  | 服务契约接口必须有文档注释，且不能残留 `TODO(new:service)`                                                                                                                                                                                                                                                                            | 架构脚本                                                          |
| TS-DI-01   | 组合根注册的每个服务标识都出现在组装测试的服务列表里                                                                                                                                                                                                                                                                                  | 架构脚本                                                          |

**测试兜底**

- MobX 警告即失败（7.7），发现在 action 之外修改 model。
- 测试工具函数 `expectAnemicModel(model)`：检查 model 原型上的每个 getter 都是 computed（`isComputedProp`），且没有其他方法。脚手架生成的测试默认调用它。
- “所有服务都能创建”的组装测试，顺带覆盖构造函数里创建的 manager 的依赖。

**只能靠代码评审的**：读 model 的组件有没有包 `observer`；状态有没有被错写成事件。这两条写进 AGENTS.md 的规则里。

- 2026-11-18 修订（7.12）：“读 model 的组件有没有包 `observer`”改由 TS-CMP-01 检查，只剩“状态有没有被错写成事件”靠评审。

**提交前钩子**：用 lefthook。根目录 `package.json` 的 `prepare` 脚本执行 `lefthook install`（不依赖依赖包的 postinstall，pnpm 10 默认不执行它们）。`pre-commit` 按暂存文件的类型执行：TS、JSON、`.grit`、`.mjs` 有改动时跑 `pnpm lint`，Go 有改动时跑 `make lint`。AGENTS.md 规定不允许用 `--no-verify` 跳过。

**检查本身的测试**：`test:boundaries` 不再往仓库里写临时违规文件，改为写在 `scripts/arch-check-test.mjs` 里的样例表：每个规则编号有 `good` 和 `bad` 两组“路径 → 文件内容”，测试时写到临时目录，再对两个目录分别运行 Biome（指定 `--config-path`）和架构脚本，`bad` 必须报出对应编号，`good` 必须没有任何报错。新增或修改规则时必须同时补正反两面的样例。

- 2026-11-19 修订：样例从 `scripts/arch/fixtures/` 下的 158 个文件合并进 `scripts/arch-check-test.mjs` 的样例表，报出次数不是 1 的规则在表里写 `badCount`。检查方式不变。

#### 反馈

所有报错（GritQL 插件的 message 和架构脚本的输出）使用统一格式，直接写出改法：

```
[TS-SVC-02] packages/infra/src/daemon-stream/impl/daemon-stream-service.ts:12
DaemonStreamService 没有 implements IDaemonStreamService。
修复：在类声明后加 implements <契约接口>。见 docs/architecture.md 7.6“服务”。
```

### 7.9 第三方检查规则（2026-11-18 确认）

7.8 的 GritQL 插件和架构脚本只检查本项目自己的约定，通用的写法交给 golangci-lint 和 Biome 自带的规则。本节记录生效的规则、阈值和例外。实施验证见第 10 节阶段 9。

#### 参考来源

| 语言 | 参考                                                                                                                      | 用法                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Go   | [Uber Go Style Guide](https://github.com/uber-go/guide)、[Google Go Style Guide](https://google.github.io/styleguide/go/) | 有对应检查器的条目就开检查器；检查不了但重要的写进 AGENTS.md，其余不管       |
| Go   | maratori 的 golangci-lint “golden config”                                                                                 | 作为检查器清单的基础，按下面的原则删减                                       |
| TS   | typescript-eslint 的 `strict-type-checked`、Google TypeScript Style Guide（gts）                                          | Biome 规则文档标注了对应的 ESLint / typescript-eslint 规则，按清单逐条找对应 |

不参考 Airbnb 规范：它以 JS 为主，并且和 ESLint 绑定。

#### 原则：对 AI 友好

1. **告警会让检查失败**。新增规则设为 error，Biome 推荐集中的 warning 同样阻断检查。
2. **一次报出全部问题**。去掉 Biome 默认 20 条、golangci-lint 默认每个检查器 50 条和同类 3 条的上限，避免 AI “修一批、跑一次”地反复循环。
3. **先自动修复，再检查**。优先选带自动修复的规则；约定先跑 `make fmt` / `pnpm format`，再跑 lint。
4. **抑制必须写明规则和原因**，不允许整文件抑制（见下方“抑制”）。
5. **误报多的不开**。误报会让 AI 为了通过检查把代码改得别扭；复杂度阈值偏宽松也是这个原因。
6. **能检查的不写文档**。AGENTS.md 只写 lint 做不到的几条，不贴整本规范。

#### Go（`.golangci.yml`）

在现有的 `standard`、`errorlint`、`revive` 之上增加：

| 类别          | 检查器                                                                                      | 说明                                                   |
| ------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 错误          | `errorlint`（已有）、`wrapcheck`、`nilerr`、`nilnil`、`errname`、`errchkjson`               | `wrapcheck` 见下                                       |
| 上下文和 HTTP | `noctx`、`contextcheck`、`bodyclose`                                                        |                                                        |
| 正确性        | `exhaustive`、`forcetypeassert`、`makezero`、`durationcheck`、`recvcheck`、`gochecknoinits` |                                                        |
| 安全          | `gosec`                                                                                     | 排除项在配置里逐条写明原因                             |
| 本项目相关    | `sloglint`、`protogetter`                                                                   | `sloglint` 禁止全局 logger，每条日志使用同一种参数形式 |
| 新写法        | `modernize`、`usestdlibvars`、`perfsprint`、`usetesting`、`thelper`                         | 大多可自动修复                                         |
| 综合          | `gocritic`（只开 `diagnostic`、`performance` 两类标签）、`revive`（见下）                   |                                                        |
| 结构          | `gocognit` 20、`nestif` 5、`funlen` 80 行 / 50 条语句、`funcorder`、`godot`                 | 测试文件不查 `funlen`                                  |
| 测试          | `paralleltest`、`tparallel`                                                                 | 见下                                                   |
| 禁用写法      | `forbidigo`                                                                                 | 见下                                                   |
| 抑制          | `nolintlint`                                                                                | `require-specific`、`require-explanation`              |

输出设置：`issues.max-issues-per-linter: 0`、`issues.max-same-issues: 0`。生成代码继续按 `exclusions.generated: strict` 排除。

**`revive`**：配置里列出的规则才会启用，所以要完整列出：`exported`（已有）、`package-comments`、`var-naming`、`receiver-naming`、`error-strings`、`error-naming`、`errorf`、`context-as-argument`、`context-keys-type`、`early-return`、`indent-error-flow`、`superfluous-else`、`if-return`、`unused-parameter`、`unexported-return`、`redefines-builtin-id`、`use-any`。

**`wrapcheck`：别的包返回的错误必须包装**

- 返回来自其他包的错误时（标准库、第三方库、本项目的契约接口方法都算），先用 `fmt.Errorf("<正在做的事>: %w", err)` 包一层。同一个包内部传递的错误不检查。
- 包装文字写正在做的事，小写开头，不写 “failed to”、“error”（Uber 规范），例如 `fmt.Errorf("load tls cert: %w", err)`。这一条检查不了，写进 AGENTS.md。
- RPC 层通过 `connect.NewError` 包装错误。`extra-ignore-sigs` 将该函数加入例外，并保留检查器的默认签名列表。
- 测试文件不查。

**`paralleltest` + `tparallel`：测试强制并行**

- 顶层测试和每个子测试都要调用 `t.Parallel()`（`paralleltest` 的 `ignore-missing-subtests` 保持 `false`）。
- `paralleltest` 能自动识别使用 `t.Setenv` 或 `t.Chdir` 的测试。这类测试遵循 Go 的串行约束。
- 共享全局状态或固定端口的测试要改成可以并行，不能用豁免绕过。

**`forbidigo`**

| 禁止                                            | 范围        | 改用                                                     |
| ----------------------------------------------- | ----------- | -------------------------------------------------------- |
| `fmt.Print*`、内置 `print` / `println`、`log.*` | `cmd/` 以外 | 通过依赖注入拿到的 `*slog.Logger`                        |
| `os.Exit`                                       | `cmd/` 以外 | 返回错误，由 `main` 决定退出码                           |
| `context.Background()`、`context.TODO()`        | `cmd/` 以外 | 调用方传入的 `ctx`；测试用 `t.Context()`                 |
| `time.Sleep`                                    | 测试文件    | 等待 channel 或条件；需要时间推进的用 `testing/synctest` |

**不开的检查器**

| 检查器                                           | 原因                                                    |
| ------------------------------------------------ | ------------------------------------------------------- |
| `ireturn`                                        | wire 的 provider 返回契约接口，与“只依赖接口”的设计冲突 |
| `gochecknoglobals`                               | wire 的 `ProviderSet` 本身就是全局变量                  |
| `wsl`、`varnamelen`、`exhaustruct`、`mnd`、`lll` | 误报多；行宽交给格式化工具                              |
| `depguard`                                       | 模块边界由架构脚本检查（见 7.5）                        |

#### TS（`biome.json`）

**只用 Biome**，不加 oxlint 或 typescript-eslint。在 `recommended` 之外：

| 类别                | 规则                                                                                     | 说明                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 逃生口              | `noExplicitAny`、`noNonNullAssertion`、`noTsIgnore`、`useImportType`                     | 显式配置为 error                                                                         |
| 结构                | `noExcessiveCognitiveComplexity`（20）、`noParameterAssign`、`useBlockStatements`        |                                                                                          |
| 导出和依赖          | `noDefaultExport`、`noImportCycles`                                                      | 要求默认导出的构建工具配置文件（`*.config.ts` 等）用 `overrides` 豁免                    |
| 输出                | `noConsole`                                                                              | `scripts/` 与 Bedrock 的 console 日志适配器豁免                                          |
| 命名                | `useNamingConvention`                                                                    | 与 7.6 对齐。对象键兼容 Electron 导出名、环境变量与 `_serviceBrand`，bedrock、proto 豁免 |
| 类型推断（nursery） | `noFloatingPromises`、`noMisusedPromises`、`useExhaustiveSwitchCases`、`useExplicitType` | Biome 类型推断有漏报。`useExplicitType` 通过文件范围覆盖接口、包入口与注册入口           |

- `pnpm lint` 和 `pnpm format` 均传入 `--max-diagnostics=none --error-on-warnings`。命令输出所有诊断，并在有 warning 时返回失败。
- `useExplicitType` 在 2.6.8 不能按导出修饰符筛选。配置覆盖 `*.interface.ts`、包的 `index.ts` / `register.ts` 和 Bedrock 的平台入口。覆盖文件中的内部声明也会受规则约束。
- nursery 规则可能在 Biome 升级时改名、改行为或移出 nursery。版本已锁定为 2.6.8，升级 Biome 时要检查这几条。
- **升级条件**：一旦出现 Promise 相关规则漏掉的真实 bug，就引入 oxlint 的类型检查模式，只跑需要类型信息的规则（floating / misused promise、await-thenable、no-unsafe-* 等），引入前先验证它对 TS 7 的支持。不考虑 typescript-eslint：它依赖 TS 的 JS API，和 TS 7 能否兼容存疑，而且慢。

#### 抑制

| 场景  | 允许的写法                                        | 不允许                                                     |
| ----- | ------------------------------------------------- | ---------------------------------------------------------- |
| Go    | `//nolint:<检查器> // <原因>`，写在出问题的那一行 | 不写检查器、不写原因、整文件抑制                           |
| Biome | `// biome-ignore lint/<组>/<规则>: <原因>`        | `biome-ignore-all`、`biome-ignore-start` / `-end`          |
| TS    | `// @ts-expect-error <原因>`                      | `@ts-ignore`、`@ts-nocheck`、不写原因的 `@ts-expect-error` |

前两种的格式由 `nolintlint` 和 Biome 自身检查；整文件和区域抑制、`@ts-nocheck`、`@ts-expect-error` 是否写了原因，由架构脚本的 **LINT-01** 检查（报错格式同 7.8）。

#### AGENTS.md 增加的内容

只加 lint 做不到的几条：

- 先跑 `make fmt` / `pnpm format`，再跑 lint。
- lint 报错先看规则说明（`pnpm biome explain <规则>`，或 golangci-lint 文档中对应检查器的页面），按规则改代码；不靠加抑制、调阈值或改 lint 配置来通过检查，确实需要时先征得用户同意。
- 抑制必须写明具体规则和原因。
- Go 包装错误时写正在做的事，小写开头，不写 “failed to”。

### 7.10 前端分层：infra、data-service、features（2026-11-18 确认）

`packages/core` 只说明了“渲染层服务放这里”，没有说明什么不该放，什么都能往里放。现在拆成三层，各自回答一个问题：**infra** 管与业务无关的基建，**data-service** 管和外部交换业务数据，**features** 管业务逻辑和界面。`packages/core` 迁移完成后删除，迁移步骤见第 10 节阶段 10。

#### 总原则：UI 与逻辑分离，逻辑先行

- **逻辑独立运行，UI 只反映状态**。启动、连接、加载数据、订阅推送都由服务和启动 job 完成（7.11），不依赖 React 是否挂载；不挂载任何视图，整个应用也能按阶段启动起来，测试可以只断言 model。
- **视图只做两件事**：读 model 渲染；把用户操作交给服务的方法。视图不用 `useEffect` 启动业务逻辑（发请求、建连接、订阅数据）；只有纯界面的事（焦点、滚动、动画、测量）可以留在组件里。
- **服务的构造函数不发起 IO**：不发请求、不开连接、不启动定时器，只建立内部结构。IO 由启动 job 在对应阶段触发，或者由用户操作触发。这样“服务什么时候被创建”和“什么时候开始干活”分开，启动顺序只看 job。
- 以上两条硬规则只能靠 AGENTS.md 和评审保证，写进 AGENTS.md。

#### 分层和依赖方向

箭头指向使用方，只能从左往右依赖：

```
bedrock ─→ infra ─→ data-service ─→ features/* ─→ apps/*
                         ↑ proto          ↑ ui
```

| 层           | 位置 / 包名                                                                 | 放什么                                                                                                                                              | 可以依赖                                                                           | 不允许                                                                                                               |
| ------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| infra        | `packages/infra`，`@batonai/infra`                                          | 与业务无关的基建：daemon 连接配置、Connect 通道、WebSocket 推送和续传；以后的 IndexedDB 连接、HTTP 客户端、日志、平台环境等                         | bedrock、Connect 和 protobuf 运行时、proto 中**连接层**的消息（换票据、stream 帧） | React、MobX、任何业务接口和业务名词                                                                                  |
| data-service | `packages/data-service`，`@batonai/data-service`（**一个包**）              | 和外部数据源（daemon RPC 与推送、IndexedDB、HTTP 等）交换业务数据的**唯一出入口**；每个领域一个 `IXxxDataService`；proto 到领域类型的转换；领域类型 | bedrock、infra、proto                                                              | React、MobX、**任何状态**（缓存、请求去重也不做）                                                                    |
| features     | `packages/features/<名字>`，`@batonai/feature-<名字>`（**每个模块一个包**） | 一个业务模块的业务逻辑、MobX model 和视图，领域内闭环，不绑定 Web 或桌面端                                                                          | bedrock、infra、data-service、ui、其他 feature 的**对外服务契约**、MobX、React     | proto、Connect、`fetch` / `WebSocket` / `indexedDB` / `localStorage` 等全局 API、Electron、apps、其他 feature 的视图 |
| ui           | `packages/ui`，`@batonai/ui`                                                | 纯展示组件和设计系统，数据只通过 props 传入                                                                                                         | bedrock、React                                                                     | 服务、`useService`、MobX、infra、data-service、features                                                              |
| apps         | `apps/desktop`（以后 `apps/web`）                                           | 组装容器、路由和导航、页面布局、平台契约的实现                                                                                                      | 全部                                                                               | 业务逻辑                                                                                                             |

**infra 和 data-service 的分界看是不是业务数据**，不看用了什么技术：infra 提供通用能力，不知道任何业务接口；data-service 是具体的业务数据。以后 infra 如果提供通用存储（如基于 IndexedDB 的键值存储），业务数据仍然必须通过 data-service 读写。这一条检查拦不住，写进 AGENTS.md，靠引导和评审保证。

#### infra

- **不用 MobX**：状态对外用“读值 + 事件”，例如 `IDaemonStreamService` 的 `status` 加 `onDidChangeStatus`（bedrock 的 `Emitter`）。7.6 的“状态放 model，不提供 `onXxxChanged`”只适用于 features 和渲染进程；feature 需要时自己把 infra 的事件转成 model。
- **平台差异 = infra 的契约 + 宿主的实现**。例如 `IDaemonEndpointService`（取 `baseUrl`、`wsUrl`、`token`）的契约在 infra，桌面端用 preload 的 bridge 实现，以后 Web 端另外实现。只属于桌面端的契约（`IDesktopBridgeService`、通知点击后的跳转）放回 `apps/desktop`。
- Connect 通道是通用的：infra 提供“用某个 proto service 定义创建带鉴权和编码设置的客户端”的能力，不为任何业务接口写方法。

#### data-service

按领域拆服务，每个服务一个目录（7.6），服务之间可以互相依赖契约：

```
packages/data-service/src/
├── index.ts                              导出全部 DataService 契约和领域类型
├── register.ts                           configureDataServices()
├── daemon-info-data/
│   ├── daemon-info-data.interface.ts     IDaemonInfoDataService + 领域类型 DaemonInfo
│   └── impl/
│       ├── daemon-info-data-service.ts   deps: [IDaemonTransportService]
│       ├── daemon-info-mapper.ts         proto → 领域类型，纯函数
│       └── daemon-info-mapper.test.ts
└── conversation-data/                    以后的业务领域，结构相同
```

| 规则             | 说明                                                                                                                                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 无状态           | 除了构造函数注入的依赖，没有任何实例字段；不缓存、不去重。需要缓存或去重时由 feature 的 service 或 manager 负责                                                                                                                                              |
| 契约只有领域类型 | 契约里不出现 proto 类型；proto 的引用只在 `impl/` 里                                                                                                                                                                                                         |
| 双向转换         | RPC 的请求和响应、推送事件的内容都在 `impl/*-mapper.ts` 里转换，只做隔离 proto 需要的最小转换，结构跟协议一致，键名改成驼峰（7.1“尽量少做数据转换”）；失败时原样抛出 `daemon-transport` 的 `DaemonRequestError`（3.1），响应内容不合法时抛出契约里定义的错误 |
| 领域类型的归属   | 领域类型定义在 data-service 的契约里，feature 直接使用，不再定义一份自己的类型再转换一次；界面需要的派生状态放在 feature 的 model 里                                                                                                                         |
| 全部对外         | data-service 是给全局复用的，所有 DataService 都从 `index.ts` 导出                                                                                                                                                                                           |
| 测试             | mapper 写纯函数的单元测试；DataService 的测试替换 infra 的服务                                                                                                                                                                                               |

#### features

一个业务模块是一个包。包里可以有多个 service，每个 service 一个目录，它的 model 和 manager 放在自己目录的 `impl/` 里（7.6）：

```
packages/features/conversation/          @batonai/feature-conversation
├── package.json      exports: "." → src/index.ts；"./views" → src/views/index.ts；"./register" → src/register.ts
└── src/
    ├── index.ts                         只导出对外服务的契约
    ├── register.ts                      注册包里的全部 service
    ├── conversation/                    对外服务：目录名和包名相同
    │   ├── conversation.interface.ts    IConversationService、IConversationModel
    │   └── impl/
    │       ├── conversation-service.ts  deps: [IConversationDataService, ISessionService, …]
    │       ├── conversation-model.ts
    │       ├── message-manager.ts       只有 ConversationService 创建它，放在这里
    │       └── *.test.ts
    ├── session/                         内部服务：注册到容器，但不从 index.ts 导出
    │   ├── session.interface.ts
    │   └── impl/ …
    └── views/
        ├── index.ts                     导出给 app 使用的入口组件
        └── conversation-panel.tsx
```

| 规则         | 说明                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 一个对外服务 | 每个 feature 对外只暴露一个 service，它的能力就是这个模块的全部对外能力。对外服务的目录名和包名相同（`@batonai/feature-conversation` → `conversation/` → `IConversationService`）          |
| 容器         | 默认不用子容器：包里的 service 都注册到 app 的根容器；内部 service 的契约不从 `index.ts` 导出，其他包拿不到它的标识，也就用不了它。大 feature 可以由对外服务在内部启动一个子容器（见下）   |
| 三个入口     | `.` 只有对外服务的契约，任何包都可以引用；`./views` 和 `./register` 只有 apps 能引用                                                                                                       |
| feature 之间 | service 可以依赖其他 feature 的对外契约，依赖写进 `package.json`，包之间不能有环；**视图不能跨 feature 引用**，确实通用的组件放到 `ui`，只用 props 传数据                                  |
| 视图         | 只引用本包对外服务的契约、`ui`、`@batonai/bedrock/di/react`、`mobx-react-lite`、React；不引用 `impl/`、内部服务、data-service、infra。视图需要的东西对外服务没有提供，就补全对外服务的能力 |
| 数据和状态   | 业务数据只能通过 `IXxxDataService` 获取和写入；model 是界面状态的唯一来源，缓存和去重也放在这里                                                                                            |
| 测试         | service 的测试替换 `IXxxDataService`                                                                                                                                                       |

#### 大 feature 的子容器（2026-11-18 补充）

feature 变大时，可以由**对外服务在内部启动一个子容器**，把内部服务注册在子容器里。什么时候用不定硬性标准，由写代码的人判断，常见的情况是内部服务多、想和根容器隔离，或者需要在 feature 范围内覆盖根容器的某个服务。不管用不用子容器，**对外都只有一个大的对外服务**，由它规定这个 feature 暴露的全部能力。

```
根容器
├── infra、data-service、其他 feature 的对外服务
└── IConversationService（对外服务，注册在根容器）
        └── 构造函数里创建子容器，交给 _register
            ├── ISessionService
            ├── IMessageService
            └── ……内部服务只注册在子容器里
```

```
packages/features/conversation/src/
├── conversation/                       对外服务
│   ├── conversation.interface.ts
│   └── impl/
│       ├── conversation-service.ts     创建子容器，调用内部服务，汇总 model
│       └── conversation-container.ts   子容器的注册表、服务标识列表和 job 列表
├── session/                            内部服务（注册在子容器）
│   ├── session.interface.ts
│   └── impl/ session-service.ts、session-job.ts
└── message/ …
```

| 规则     | 说明                                                                                                                                                                                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 创建     | 对外服务在构造函数里用 `instantiation.createChild(registry)` 创建子容器并交给 `_register`。创建容器不算 IO，不违反“构造函数不发起 IO”                                                                                                                       |
| 可见范围 | 子容器能拿到根容器的全部服务（infra、data-service、其他 feature 的对外服务）；根容器和其他包看不到子容器里的服务                                                                                                                                            |
| 依赖方向 | 对外服务调用内部服务；**内部服务不能依赖本 feature 的对外服务**，否则会循环。内部服务要通知对外服务时，用事件或 `reaction`                                                                                                                                  |
| 视图     | 不变：视图只用本包的对外服务，照常从根容器 `useService`，子容器对视图不可见；对外服务负责汇总视图需要的 model                                                                                                                                               |
| 启动 job | 按 service 拆：对外服务创建子容器后，为每个内部服务的 job 调用 `lifecycle.addJob(child.createInstance(XxxJob))`，运行中加入的 job 补跑已经过去的阶段（7.11）                                                                                                |
| 生命周期 | 子容器跟着对外服务释放；启动重试时根容器释放，子容器一起释放                                                                                                                                                                                                |
| 注册表   | 服务注入的 `IInstantiationService` 是运行时版本，它的 `childRegistry()` 只返回只读的来源，不能注册服务。子容器的注册表由 `conversation-container.ts` 新建，并在类型参数里声明需要父容器提供的服务（写法同包的 `register.ts` 里的 `RequiredServices`，见下） |
| 类型检查 | 子容器内部的依赖在编译时检查：缺依赖、重复注册都会报错。“父容器真的提供了声明的服务”在编译时检查不了，由组装测试补上：创建对外服务后，逐个创建它子容器里的服务和 job                                                                                        |

```ts
// conversation/impl/conversation-container.ts
type ParentServices = 'instantiation' | 'lifecycleService' | 'conversationDataService';

export const createConversationRegistry = () =>
  new ServiceRegistry<ParentServices>()
    .register(ISessionService, SessionService)
    .register(IMessageService, MessageService);

export const conversationChildServiceIds = [ISessionService, IMessageService] as const;
export const conversationChildJobs = [SessionJob, MessageJob] as const;

// conversation/impl/conversation-service.ts 的构造函数
const child = this._register(instantiation.createChild(createConversationRegistry()));
for (const Job of conversationChildJobs) {
  this._register(lifecycle.addJob(child.createInstance(Job)));
}
```

按实例创建多个子容器（例如每打开一个会话创建一个、关闭时释放）的结构相同，改由 manager 创建，等需要时再细化。

#### apps

- 路由、导航和页面布局都归 app。feature 只导出视图组件，由 app 决定挂在哪里。
- 渲染进程按层次链式注册，app 自己只注册平台契约的实现：

```ts
const registry = new ServiceRegistry()
  .registerWithArgs(IDesktopBridgeService, DesktopBridgeService, [api])
  .register(IDaemonEndpointService, DaemonEndpointService);   // infra 契约的桌面端实现
const withInfra = configureInfraServices(useBinaryFormat)(registry);
const withData = configureDataServices(withInfra);
return new InstantiationService(configureDaemonStatusFeature(withData));
```

- 每个层的注册入口都导出服务标识列表，app 的组装测试逐个创建全部服务（TS-DI-01）。

#### 检查

在 7.8 的检查之外新增以下规则，报错格式和样例目录同 7.8：

| 编号        | 规则                                                                                                                                           | 工具                                                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| TS-LAYER-01 | 包之间的依赖符合上面的方向：`package.json` 的依赖和实际的 import 都检查                                                                        | 架构脚本                                            |
| TS-LAYER-02 | `@batonai/proto` 只能在 infra 和 data-service 里引用；`@connectrpc/*` 只能在 infra 里引用                                                      | Biome `noRestrictedImports`（overrides 按路径配置） |
| TS-LAYER-03 | features 和 ui 不能使用 `fetch`、`XMLHttpRequest`、`WebSocket`、`EventSource`、`indexedDB`、`localStorage`、`sessionStorage`                   | Biome `noRestrictedGlobals`（overrides 按路径配置） |
| TS-LAYER-04 | infra、data-service、ui 不能引入 `mobx`、`mobx-react-lite`；infra、data-service 不能引入 React（并入 TS-MOBX-01）                              | Biome `noRestrictedImports`                         |
| TS-FEAT-01  | feature 包的 `exports` 只有 `.`、`./views`、`./register`；`./views` 和 `./register` 只能被 apps 引用                                           | 架构脚本                                            |
| TS-FEAT-02  | feature 的 `index.ts` 只导出对外服务目录（目录名 = 包名去掉 `feature-`）里的契约                                                               | 架构脚本                                            |
| TS-FEAT-03  | `views/` 只能引用本包对外服务的契约、`ui`、`@batonai/bedrock/di/react`、`mobx-react-lite`、React；`views/` 内部的相对引用不受限制（7.12 补充） | 架构脚本                                            |
| TS-FEAT-04  | feature 包之间的依赖没有环                                                                                                                     | 架构脚本                                            |
| TS-DS-01    | `impl/*-data-service.ts` 的类除了构造函数参数属性，没有其他实例字段                                                                            | GritQL                                              |
| TS-NAME-03  | DataService 接口以 `DataService` 结尾，模块目录是接口名去掉 `I` 和 `Service` 后的中划线形式（`IDaemonInfoDataService` → `daemon-info-data/`）  | 架构脚本（扩展 TS-NAME-02）                         |

**只能靠引导和评审的**：业务数据不能经过 infra 的通用能力绕开 data-service。

### 7.11 渲染进程的启动流程：Lifecycle + Job（2026-11-18 确认）

按 7.10 的“逻辑先行”，启动完全由逻辑驱动：服务按阶段启动，界面只按启动状态渲染。机制建立在 bedrock 的 `launch` 模块（`JobScheduler`、`AbstractJob`）上：job 登记到某个阶段，到了这个阶段才通过容器创建（可以用 `static deps` 注入服务）；每个阶段先同步调用全部 job 的 `_executePhase(phase)`，再等待 job 登记的异步工作（barrier）全部完成，才推进到下一个阶段。主进程不在本节范围内。

#### 阶段

阶段定义在 infra，与平台无关。阶段编号留有间隔，新增阶段时可以插在已有阶段之间，并同步更新本表。

| 阶段         | 值  | 逻辑里程碑                                       | 例子                                      |
| ------------ | --- | ------------------------------------------------ | ----------------------------------------- |
| `Starting`   | 100 | 必要的本地状态已恢复                             | 读取设置、主题                            |
| `Ready`      | 200 | 需要启动的服务都已初始化，连接开始建立           | daemon stream 开始连接；各 feature 初始化 |
| `Render`     | 250 | 应用已发出主界面的挂载请求                       | 桌面端 AppRenderJob 调用渲染适配器        |
| `Restored`   | 300 | 首屏需要的数据已加载                             | 最近的会话列表                            |
| `Eventually` | 400 | 空闲时（bedrock 的 scheduler）执行，没有人等待它 | 预加载、预热、清理                        |

- 不同 feature 之间的先后**只靠阶段保证**；同一阶段内的 job 并发执行，不能互相等待，也不能假设先后。
- 一个 feature 内部的先后由它自己的 job 在 `_executePhase` 里编排。

#### infra：`ILifecycleService` 和 `LifecycleJob`

```ts
// packages/infra/src/lifecycle/lifecycle.interface.ts
export const LifecyclePhase = {
  Starting: 100,
  Ready: 200,
  Render: 250,
  Restored: 300,
  Eventually: 400,
} as const;
export type LifecyclePhase = (typeof LifecyclePhase)[keyof typeof LifecyclePhase];

export type LifecycleState =
  | { readonly status: 'starting'; readonly phase: LifecyclePhase | undefined } // phase：已完成的最后一个阶段
  | { readonly status: 'running'; readonly phase: LifecyclePhase }
  | {
      readonly status: 'failed';
      readonly phase: LifecyclePhase;
      readonly job: string;
      readonly error: Error;
    };

/** 按阶段创建并执行启动 job；失败时停止推进并记录在 state 里，不抛出。 */
export interface ILifecycleService extends BrandedService {
  readonly state: LifecycleState;
  readonly onDidChangeState: Event<[LifecycleState]>; // infra 不用 MobX，用“读值 + 事件”
  when(phase: LifecyclePhase): Promise<void>;
  registerJobs(jobs: readonly JobContribution[]): void; // 静态登记，只能在 boot() 之前调用
  addJob(job: LifecycleJob): IDisposable; // 运行中加入，补跑已经过去的阶段
  boot(): Promise<void>; // 依次推进全部阶段，只由 app 调用一次
  readonly cost: StartupCost; // 每个 job 在每个阶段的耗时
}
```

- `LifecycleService` 持有一个 `JobScheduler`（`createInstance` 创建后交给 `_register`），负责推进阶段、记录失败、统计耗时和释放全部 job。`Starting` 完成后 `status` 变为 `running`，之后的阶段继续在后台推进。
- `LifecycleJob` 是 infra 提供的基类：继承 `AbstractJob<LifecyclePhase>`（改造后是 `Disposable`），增加 `protected waitFor(phase, promise)`，把 Promise 包装成 barrier。

#### 登记 job

job 是启动编排，**本身不写业务逻辑**，只在对应阶段调用服务或 manager 的方法。按归属放在所属 service 或 manager 的目录里。

| 归属    | 登记方式                                                                                                                                | 文件                                    |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| service | 包的 `register.ts` 导出 job 列表 `xxxJobs`（`[阶段, Job 类]`），app 在 `boot()` 之前统一 `registerJobs`；到了登记的阶段才创建           | `<service>/impl/<名字>-job.ts`          |
| manager | manager 不在容器里，创建时机由服务决定，所以在构造函数里 `this._register(lifecycle.addJob(instantiation.createInstance(XxxJob, this)))` | 和 manager 同目录，`impl/<名字>-job.ts` |

- **运行中加入的 job 会补跑已经过去的阶段**：按阶段顺序立刻执行并等待，失败同样进入失败状态。manager 什么时候被创建都不会漏掉启动工作。
- job 按实例登记：同一个 manager 的多个实例可以各自 `addJob` 同名的 job，互不影响；job 名只用于失败时的归因和耗时统计（同名 job 的耗时记在同一个名字下）。
- 粒度：没有子容器的 feature，服务和其中的 manager 都可以有自己的 job；大 feature 使用子容器时，按 service 拆 job，由对外服务创建子容器后 `addJob`（见 7.10“大 feature 的子容器”）。
- infra 和 app 自己也可以有 job，例如 infra 的 `DaemonStreamJob` 在 `Ready` 阶段调用 `stream.start()`（原来写在 `App` 的 `useEffect` 里）。

```ts
// packages/features/conversation/src/conversation/impl/conversation-job.ts
export class ConversationJob extends LifecycleJob {
  static readonly deps = [IConversationService, ISessionService] as const;
  protected _name = 'conversation';
  constructor(
    private readonly conversation: IConversationService,
    private readonly session: ISessionService,
  ) {
    super();
  }
  protected _executePhase(phase: LifecyclePhase): void {
    switch (phase) {
      case LifecyclePhase.Ready:
        // feature 内部的先后在这里编排：先恢复会话，再加载列表
        this.waitFor(
          phase,
          this.session.restore().then(() => this.conversation.loadRecent()),
        );
        break;
      case LifecyclePhase.Eventually:
        this.conversation.prefetchDrafts();
        break;
      default:
        // 其他阶段没有工作；useExhaustiveSwitchCases 要求处理全部阶段
        break;
    }
  }
}

// packages/features/conversation/src/register.ts
export const conversationJobs = [[LifecyclePhase.Ready, ConversationJob]] as const;
```

#### 失败和重试

- 任何阶段里 job 的 `_executePhase` 抛错或 barrier 失败，`state` 变为 `failed`（记录阶段、job 名和错误），停止推进后面的阶段。
- **只有无法恢复的错误才让 job 失败**。能自己恢复的错误（如 daemon 暂时断开）写进 feature 的 model，由界面显示，不让 job 失败。
- 界面显示错误页（job 名、错误信息、日志位置）和“重试”按钮。失败同时通过 `logStartupFailure` 输出到渲染进程的控制台（带阶段和调用栈），错误页提示在开发者工具里查看；渲染进程的日志还没有写入文件。**重试就是重新启动**：释放整个服务容器，重新创建容器，从第一个阶段重新开始。不只重跑失败的阶段，因为服务可能停在一半的状态。整个过程在逻辑层完成，界面从错误页切回启动画面，不刷新窗口。

#### app 的启动机制

容器会因为重试被替换，所以由容器之外的 `AppStartup`（`apps/desktop/src/renderer/startup/`，app 的逻辑，不注册到容器）持有它：

```ts
// apps/desktop/src/renderer/src.ts
configure({ enforceActions: 'always' });
const startup = new AppStartup(
  () => createRendererServices(window.desktopBridge),
  rendererJobs,
  import.meta.env.DEV,
  () => createStartupView(element),
);
startup.start();
```

- `AppStartup` 的 model 有当前容器和启动状态（由 `onDidChangeState` 更新）；`restart()` 释放旧容器，按同样步骤重新开始。
- `AppStartup` 创建并持有本轮启动的视图适配器。开始启动时显示启动画面，失败时交给适配器显示错误页。应用级 `AppRenderJob` 在 `Render` 阶段调用适配器，用当前容器渲染 `<InstantiationContext>` 和 `<App />`。重试先卸载视图，再释放旧容器。
- UI 配置任务在 `Starting` 初始化页面注册表，导航任务在 `Ready` 恢复标签。页面注册方提供完整页面组件并组合页头、正文和需要的侧栏。应用外框提供页面挂载区域，按当前路由传入页面参数。业务模块完成内容加载后，通过各自的 model 更新界面。
- `services.ts` 在服务列表旁边导出 `rendererJobs`（infra、各 feature 和 app 自己的 job）。组装测试除了逐个创建服务，也逐个创建静态登记的 job。
- 系统通知点击由 app 的 job 在 `Ready` 阶段订阅，通过 `IUiConfigurationService` 打开已注册的应用内路由。
- 开发模式下，`Restored` 完成后打印各 job 在各阶段的耗时。

#### bedrock 要改的地方

| 文件               | 改动                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `abstract-job.ts`  | 继承 `Disposable`                                                                                                                                   |
| `job-scheduler.ts` | 继承 `Disposable`，释放时释放全部 job；`registerJob` 登记已经过去的阶段时报错；`addJob` 在运行中加入时补跑已经过去的阶段；barrier 失败时带上 job 名 |
| `cost-recorder.ts` | 改用 `performance.now()`                                                                                                                            |

#### 检查

| 编号      | 规则                                                                                               | 工具             |
| --------- | -------------------------------------------------------------------------------------------------- | ---------------- |
| TS-JOB-01 | `impl/*-job.ts` 的类以 `Job` 结尾、`extends LifecycleJob`，第一个成员是 `static readonly deps`     | GritQL           |
| TS-DI-01  | 扩展：组装测试也逐个创建 `rendererJobs` 里的 job                                                   | 测试             |
| —         | 每个 feature 有一个**无界面启动测试**：用假的 DataService 组装容器，`boot()` 之后断言 model 的状态 | 测试             |
| —         | 服务的构造函数不发起 IO；视图不用 `useEffect` 启动业务逻辑                                         | AGENTS.md 和评审 |

### 7.12 React 组件（2026-11-18 确认）

7.10 规定了组件放在哪一层和“UI 与逻辑分离、逻辑先行”的总原则，7.11 规定了启动工作由 job 完成。本节在此基础上规定组件内部怎么写：状态和逻辑放在哪里、数据怎么拿、怎样拆分、怎样避免多余的渲染。落地步骤见第 10 节阶段 11。

#### 两类组件

|               | 业务组件                                                                   | ui 组件                                |
| ------------- | -------------------------------------------------------------------------- | -------------------------------------- |
| 位置          | `packages/features/<名字>/src/views/`；apps 渲染进程的外壳组件按同样的规则 | `packages/ui/src/`                     |
| 拿数据        | 用 `useService` 取本包的对外服务，读它的 `model`                           | 只通过 props 和自己定义的 context      |
| 包装          | `observer`（自带 memo）                                                    | `memo`                                 |
| React context | **不允许定义**                                                             | 可以定义，只放界面相关的内容（见下文） |
| MobX          | 只用 `mobx-react-lite` 的 `observer`                                       | 不用                                   |
| 单测          | 不写（2026-11-19 修订）；逻辑由服务、model 的测试和无界面启动测试覆盖      | 写 `<组件>.test.tsx`                   |

- 启动反馈由 `AppStartup` 的视图适配器按启动状态渲染。应用根组件 `App` 在 `Render` 阶段挂载，和页面组件一样通过 `useService` 读取服务。

#### 状态和逻辑

- 组件里**只有界面交互状态**（`useState`、`useReducer`）：输入框草稿、展开和折叠、悬停、是否处于编辑模式等。
- **业务状态放在服务的 model 里，业务逻辑放在 service 或 manager 里**，组件只调用它们的方法。组件需要的能力服务没有提供时，补全服务（7.10），不在组件里拼。
- 不把 model 的值复制进 state（7.7）。
- 共享的界面交互状态往上放：只在相邻几个组件之间共享的，提到最近的共同父组件；需要跨好几层的，放进本功能某个服务的 model。业务组件之间不用 React context 共享状态。

#### 拿数据：在用到的地方 `useService`

- 哪个组件用到数据，就在哪个组件里 `useService` 取服务、读 model。**不从上层透传服务、model 或业务数据。**
- 父组件给子组件传 id 等基本类型的值，子组件自己用 id 去服务里查。例如列表只传 `conversationId`，列表项自己读这条会话的字段。
- 这样父组件不读子组件要用的字段，字段变化时只有读它的那个 `observer` 组件重新渲染。
- 还需要透传的只剩界面交互状态和回调。
- 视图只能从根容器拿本包的对外服务。大 feature 子容器里的内部服务对视图不可见（7.10），视图需要的数据由对外服务汇总进它的 model。

#### 拆分

- 一个 `.tsx` 文件只导出一个组件，**不超过 200 行**，超过就拆。
- 按“读哪部分数据”拆：读不同 model 字段的部分各自成为一个 `observer` 子组件，数据变化时只重新渲染用到它的部分。

#### 传给子组件的 props 保持稳定

- 传给自定义组件（大写开头）的**函数用 `usePersistCallback` 包住，对象和数组用 `useMemo` 包住**，不在 JSX 里直接写箭头函数、对象或数组字面量。传给原生 DOM 元素（如 `<div onClick={...}>`）的不要求，那里缓存没有收益。JSX 元素（包括 `children`）不在此列。
- **回调统一用 `usePersistCallback`，不用 `useCallback`**：只有一种写法，也不用维护依赖数组。
- 子组件是 memo 时，稳定的 props 才有用：业务组件的 `observer` 自带 memo，ui 组件一律用 `memo` 包住。
- `usePersistCallback`（`@batonai/ui`）返回引用永远不变的函数，调用时执行最近一次提交的渲染里传入的回调。写法参考 ahooks 的 `useMemoizedFn`，改为在 `useInsertionEffect` 里更新回调：未提交的渲染不会污染它，子组件的 `useLayoutEffect` 里也能拿到最新的回调。只能在事件处理和 effect 里调用，不能在渲染过程中调用。
- **不开 React Compiler**：它按引用是否相同判断要不要重新计算，而 MobX 的 model 是原地修改的同一个对象。`observer` 触发了重新渲染，Compiler 仍然使用旧的缓存，界面会显示旧数据。

#### `useEffect`

- 只用于界面相关的操作：聚焦、滚动、测量尺寸、监听 DOM 和 window 事件、接入第三方 DOM 库。
- 自动运行的行为不放在组件里：启动时要做的（建连接、加载首屏数据、订阅推送）写成启动 job（7.11）；其余由用户操作调用服务的方法触发。订阅服务的事件后 `setState`、把 model 同步进 state 也不允许，状态应该在 model 里。

#### ui 组件的 context

- 只放界面相关的内容：主题、尺寸、禁用状态，以及组合组件内部共享的状态（如 `Tabs` 和 `Tab`、`Select` 和 `Option`）。不放业务数据和服务对象。
- Provider 的 value 用 `useMemo` 包住，否则 Provider 每次渲染都会让所有使用方重新渲染。
- 写在组件目录的 `<组件>-context.tsx` 里，导出 `XxxProvider` 和读取用的 `useXxx`，不导出 context 对象本身。

#### 样式：Tailwind 和共享组件（2026-11-18 修订）

最初定的是 CSS Modules。`design.md` 和 `packages/ui` 的共享组件合入后统一改为 Tailwind，规则以 `design.md` 为准：

- 控件、卡片、徽标、图标从 `@batonai/ui/components`、`@batonai/ui/icons` 取，不在应用和 feature 里写原生 `button`、`input` 等控件（UI-CTRL-01）。缺少的控件先在 `packages/ui` 补齐。
- 布局和排版用 Tailwind 类名和语义 token（`text-muted-foreground`、`bg-card` 等），不写原始颜色和非档位的圆角（UI-COLOR-01、UI-RADIUS-01）。
- feature 包不写 CSS 文件，也不使用 `.module.css`。主题和全局样式只在 `packages/ui/src/styles.css`、`tokens.css`，由 app 渲染进程入口引入一次 `@batonai/ui/styles.css`。
- `styles.css` 用 `@source` 扫描 `packages/ui` 的组件和 `packages/features`（写成目录；实测写成 `features/*/src` 时 feature 的类名没有生成），feature 视图里的类名才会生成到产物里。新增放视图的位置时，同步更新 `@source`。

#### 目录和命名

```
packages/features/conversation/src/views/
├── index.ts                        导出给 app 使用的入口组件
├── conversation-panel.tsx          export const ConversationPanel = observer(function ConversationPanel(…) {…})
├── conversation-item.tsx
└── use-auto-scroll.ts              界面相关的自定义 hook

packages/ui/src/
├── index.ts
├── hooks/use-persist-callback.ts
└── tabs/
    ├── tabs.tsx                    export const Tabs = memo(function Tabs(…) {…})
    ├── tabs-context.tsx            TabsProvider、useTabs
    └── tabs.test.tsx
```

- 文件名用中划线，组件名是对应的 PascalCase；只用具名导出；props 的类型写成 `interface XxxProps`。
- 组件写成具名函数再传给 `observer` 或 `memo`，这样 React DevTools 和报错栈里能看到组件名。
- 自定义 hook 的文件名是 `use-<名字>.ts`，只做界面相关的事（DOM、ref、组合多个 `useService`），不放业务逻辑。
- `views/` 下组件较多时，可以按界面区域建子目录。
- `views/` 内部的相对引用（其他组件、hook）不受 TS-FEAT-03 白名单的限制；白名单只管从 `views/` 外部引用的模块。视图可以引用 `@batonai/ui` 的公开入口（`@batonai/ui`、`/components`、`/icons`）。
- 组合组件（如 `Card` 和 `CardHeader`）同样每个文件一个组件，由 `components.ts` 统一导出。

#### 检查

在 7.8、7.10 的检查之外新增以下规则，报错格式和样例目录同 7.8：

| 编号      | 规则                                                                                                                                                  | 工具                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| TS-CMP-01 | 业务组件和 apps 渲染进程的组件里，调用了 `useService` 或访问了 `.model` 的组件函数，必须作为参数传给 `observer(...)`                                  | GritQL                      |
| TS-CMP-02 | 传给大写开头的 JSX 组件的 prop 不能是箭头函数、`function` 表达式、对象字面量或数组字面量                                                              | GritQL                      |
| TS-CMP-03 | `createContext` 只能在 `packages/ui` 里调用                                                                                                           | GritQL                      |
| TS-CMP-04 | `packages/ui` 不能使用 `useService`（不引用 `@batonai/bedrock/di/react`）                                                                             | Biome `noRestrictedImports` |
| TS-CMP-05 | `packages/ui` 导出的大写开头的组件必须是 `memo(...)` 的结果；`XxxProvider` 和全大写的常量除外（Provider 的 `children` 每次都是新的，`memo` 没有效果） | GritQL                      |
| TS-CMP-06 | `packages/ui/src`、feature 视图和 apps 渲染进程里的 `.tsx` 文件不超过 200 行，只导出一个组件；Storybook 的 `stories/` 不检查                          | 架构脚本                    |
| TS-CMP-07 | 不能从 `react` 引入 `useCallback`，改用 `usePersistCallback`                                                                                          | Biome `noRestrictedImports` |
| TS-CSS-01 | feature 包不含 CSS 文件，任何位置不用 `.module.css`；`@batonai/ui/styles.css` 只由 app 渲染进程入口引入一次（`packages/ui` 自己的 Storybook 除外）    | 架构脚本                    |
| —         | `useExhaustiveDependencies`、`useHookAtTopLevel` 显式设为 error；`usePersistCallback` 通过 `hooks` 选项声明为返回稳定值，不用写进依赖数组             | Biome                       |

**只能靠引导和评审的**：组件里有没有写业务逻辑；`useEffect` 是不是只做界面相关的事；组件是不是按读的数据来拆；传给子组件的 prop 是不是每次渲染都生成新对象（TS-CMP-02 只拦字面量，拦不住 `list.filter(...)`、`{ ...a }` 这类写法）。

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
4. TS 服务约定及参考实现见 [AGENTS.md](../AGENTS.md) 和第 7.6–7.8 节；前端分层见 7.10，启动流程见 7.11，React 组件见 7.12。

5. 模块索引表：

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
| TS 实现在哪     | 同一模块的 `impl/<模块>-service.ts`，或 grep `implements IXxxService`   |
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

- 检查器使用 `standard` 和 7.9 列出的规则。架构脚本检查 Go import 边界和文件级抑制。
- 格式化使用 gofumpt 和 goimports，`github.com/chovy-ai/batonai` 的 import 单独分组。
- 生成代码按 `strict` 模式排除。其余例外和诊断上限见 7.9。

### 9.3 daemon 的设计

> 本节是 daemon 的**目标架构**，2026-11-19 逐项与用户确认，讨论过程和理由见第 14 节的决策记录。关键契约和协议见 9.3.16，参考的开源方案见 9.3.17，9.3.18 记录迁移前的基线；迁移步骤见第 10 节阶段 12。

#### 9.3.1 定位

- **第一期只做 daemon，不开发 server**。server 保持现有骨架（见 9.4）。
- **daemon 是本机后端**：负责执行 agent 和保存本地数据，通过 Connect 和 WebSocket 向渲染进程提供接口和推送（见 4.3）。
- **对渲染进程来说，daemon 就是服务端**，按常规服务端的架构设计。
- **第一期只支持 macOS**（2026-11-19）：只在 macOS 上设计、实现和测试，不要求 Windows、Linux 能编译；涉及平台差异的地方以后支持其他平台时再定。

#### 9.3.2 分层

四层，目录按层分组。依赖只能自上而下：`app → biz → platform`；`infra` 是纯基础包，可以被各层引用，自己不引用任何层。

```
daemon/
├── cmd/daemon/          组合根：main.go（进程边界：参数、信号、ready/fatal、退出码）、wire.go
└── internal/
    ├── app/             应用层：对接客户端、组合编排、启动应用
    │   ├── server/      启动时组装路由、CORS、拦截器（相当于 kratos 的 server）
    │   ├── ws/          WebSocket 帧适配
    │   ├── bootstrap/   启动流程：拿到各模块的 Starter，用 infra 的编排器执行
    │   └── <用例>/       Connect handler：proto ↔ 业务类型，调用 biz（相当于 kratos 的 service）
    ├── biz/<模块>/       业务层：产品的业务规则和数据（参考 kratos 的 biz）
    ├── platform/<模块>/  能力层：对接下游，以及其他有状态、有生命周期的技术能力
    └── infra/<领域>/<包>/ 基础层：纯基础包
```

| 层         | 负责                                                                                                                                                                                                                                                                                       | 不负责                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `app`      | 对接客户端（渲染进程、主进程）：Connect handler 和 WebSocket 适配，负责协议转换、输入校验、把错误转换成返回体里的业务状态码（3.1）；组合编排：按顺序调用多个 biz 模块、开启跨模块事务；启动应用：注册路由、执行启动流程。被动执行                                                          | 业务规则；访问存储（事务边界接口除外）；常驻工作 |
| `biz`      | 业务逻辑：产品自己的业务规则和数据。按领域拆分，每个模块自成闭环：本领域的规则和数据（通过 `platform/store` 读写），以及本模块内的事务；需要下游能力时调用 platform，并接收它回送的结果                                                                                                    | 协议类型；调用其他 biz 模块；常驻工作            |
| `platform` | 对接下游的能力，以及其他持有状态、资源或常驻工作的技术能力：存储（连接、事务、全局迁移、各业务模块的 SQL 和行结构）、子进程管理、agent provider（对接 Claude Code、Codex 这类外部 agent）、HTTP 监听和 `http.Server`、推送、票据、原生能力指令等；有生命周期。**只有 platform 有常驻能力** | 产品的业务规则                                   |
| `infra`    | 纯基础包：被调用时才做事，不跨调用持有状态，没有生命周期，自己不运行。按领域分子目录，例如 `infra/store/sqlite`、`infra/store/migrate`、子进程工具函数、帧编解码、`safego`、生命周期编排器、配置解析、ID 生成器和时钟、trace 传递                                                          | 状态、资源、常驻工作；业务                       |

**模块归哪一层**，按顺序判断：

1. 对接客户端（认识 proto，或者实现 Connect、WebSocket 的处理逻辑）、组合多个 biz 模块，或者启动应用 → `app`。
2. 产品自己的业务规则和数据 → `biz`。
3. 对接下游，或者跨调用持有状态、资源、需要生命周期的技术能力 → `platform`。agent provider 的契约只用中性的说法（如启动会话、发送输入、输出事件），“这次运行属于哪个对话、哪个任务”由 biz 负责。
4. 不持有状态、不需要生命周期的基础代码 → `infra`。

**与 kratos 的对应和不同**

- `app/<用例>` 相当于 kratos 的 service，`app/server` 相当于它的 server；和 kratos 一样，handler 和 biz 之间没有其他层。
- 跨 biz 模块的组合编排放在 app：kratos-layout 只有一个 biz 包，usecase 之间可以直接调用；这里 biz 模块之间互不依赖，组合只能在上一层做。
- 数据访问集中在 `platform/store`，相当于 kratos 的 data 层。方向不同：kratos 的 data 引用 biz、实现 biz 定义的 repo 接口；这里 platform 不引用 biz，由 biz 依赖 `platform/store` 的契约，在 biz 的 impl 里把行结构转换成业务类型。platform 因此知道数据的形态，但不知道业务规则。

#### 9.3.3 模块规范：只依赖接口

不同层之间、同层模块之间，一律只依赖契约（接口），不依赖实现，沿用 7.1、7.2 的原则。模块的目录固定为：

```
internal/<层>/<模块>/
├── <模块>.go        契约：包注释、接口、领域类型、错误
├── <模块>impl/      实现：结构体、构造函数、ProviderSet、var _ 断言
└── <模块>test/      mockgen 生成的 mock，只给测试用
```

- **拆不拆只按所在层决定，不按大小开例外**：`biz`、`platform` 的模块（包括各层的 `common/<x>/` 子模块）一律拆分契约和实现，只有类型、没有行为的模块只有契约包；daemon 不使用 7.2 中“只有一两个函数的小模块可以不拆”的例外。
- **`app` 不拆**：app 的包只被组合根引用，目录为 `internal/app/<x>/`。app 的包之间互不引用：各用例的 handler 由组合根交给 `app/server` 挂载，启动清单由组合根交给 `app/bootstrap`（wire 不支持多重绑定，清单写在组合根）。
- **`infra` 不拆**：纯基础包像标准库一样被各层直接引用，不经过 wire。所以 infra 的包不能持有跨调用的状态、不能有生命周期，否则就应该放到 platform。
- 跨层、跨模块只能引用对方的契约包；`<模块>impl/` 只能被组合根和它自己引用；`<模块>test/` 只能被测试文件引用；实现的构造函数参数只能是接口。
- **找代码先找接口**：先查 AGENTS.md 的模块索引，读契约了解能力；需要修改或调试时才进入 `<模块>impl/`（8.1）。

#### 9.3.4 各层的约定

- **app 只做透传和组合编排**：只调用 biz 的契约，不写业务规则，不直接访问存储；对接客户端需要的传输能力（票据、推送）可以使用 platform。组合编排是调用的顺序和组合（先调 A，把结果传给 B）；业务规则是判断、校验、计算和状态流转，一律放在 biz。判断标准：**app 里不出现针对业务数据的判断**，只有调用、传参和错误传递。这条无法自动检查，写进 AGENTS.md，靠评审保证。
- **按用例对应**：proto service 和 `app/<用例>` 一一对应；`biz/<模块>` 按业务领域划分，粒度可以不同。
- **biz 模块之间、app 的包之间禁止依赖**：需要组合多个 biz 模块的用例由 app 按顺序调用；模块 A 需要模块 B 的数据时，由 app 先查 B，再作为参数传给 A。两个业务模块总是需要对方，说明边界划错了，应该合并，而不是放开依赖。
- **需要复用的逻辑抽成子模块**：同一层多个模块复用的逻辑或类型，抽到该层的 `common/<x>/`（如 `biz/common/<x>/`、`app/common/<x>/`）。子模块可以被同层模块引用，但不能引用同层的普通模块；biz 的子模块不能持有数据或表。
- **事务**：只涉及一个模块的写入由该 biz 模块自己开启事务；跨模块的原子写由 app 开启事务，各模块通过同一个 `ctx` 加入。app 只能使用存储模块的事务边界接口（如 `InTx(ctx, fn)`，单独做成一个很小的契约），不能查询或写 SQL。提交后发出通知，由开启事务的一方负责。各模块的表之间只通过 ID 引用，不加跨模块外键。例外：`platform/agentrun` 开的事务里，推送由使用方在 `Observer` 回调中登记（9.3.24）。
- **platform 不认识业务类型**：`stream` 只投递不透明的载荷（topic、序号和数据）；native 请求的类型（通知、角标、托盘等）归 `native` 模块，`stream` 不提供 `PublishNative` 这类按业务区分的方法。

#### 9.3.5 数据形态各归一层（参照 kratos 的 DTO / DO / PO）

协议、业务、存储三种数据因为不同的原因变化：proto 随 app 一起发布，可以随意修改；数据库保存用户的本地数据，只能通过迁移跨版本演进。三者分开，任何一处的变化都不会波及另外两处。

| 形态                | 是什么                                 | 只能出现在                                                                                                              | 转换发生在                       |
| ------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| DTO                 | proto 生成的请求、响应和帧             | `app`                                                                                                                   | app 的 handler：DTO ↔ 业务类型   |
| DO                  | 业务类型：普通结构体，无协议和存储细节 | biz 的契约，以及使用它的 app、biz                                                                                       | —                                |
| PO                  | 存储的行结构（包括 sqlc 生成的代码）   | `platform/store` 按业务模块划分的子目录，以及使用它的 biz impl；platform 模块的 impl 只能用和自己同名的子目录（9.3.23） | biz 的 impl：行结构 ↔ 业务类型   |
| platform 的中性类型 | 能力自己的类型，如 agent 的输出事件    | platform 的契约，以及使用它的 biz                                                                                       | biz 的 impl：中性类型 ↔ 业务类型 |

对外暴露什么由 DTO 单独决定，存储里的内部字段不会因为直接返回 PO 而泄露给客户端。映射函数集中写在上表的转换位置，并有测试覆盖。

#### 9.3.6 长时间执行：biz 持有和 platform 的关系

> 2026-11-21（9.3.24）：`platform/agentrun` 对使用方的回调是本节的例外，用户已确认：session 落库、跨越重启，所以按 owner 的种类登记 `Observer`，在 agentrun 的写入事务里同步回调，推送由使用方负责。重启恢复仍按本节由 biz 的 Starter 做，它在自己的事务里调 agentrun 的 `Recover`（2026-11-21 修订）。agentrun 内部接收 provider 的结果仍按本节的 sink 规则。

以 agent 执行为例：

- **请求链路**：app → biz；biz 写入本模块的数据并提交后，调用 platform 发起执行，拿回一个句柄，请求随即结束。
- **句柄管控制，sink 管结果**：句柄是一个 ID（如 runID），biz 只把它存进数据库，不在内存里保存句柄对象；正在运行的会话和进程由 platform 持有，biz 用 ID 调用取消、发送输入等操作。执行结果由 platform 回调 biz 实现的 sink（接口定义在 platform），biz 在回调里开启本模块的事务写回数据，提交后发出通知。
- **回调约定**：在 platform 的 goroutine 上调用，biz 同步处理、不长时间阻塞；ctx 是该能力生命周期的 ctx，不是发起请求的 ctx；同一次执行的回调按顺序逐个调用，不同执行之间可以并发；回调返回错误由 platform 按可恢复处理（如把这次执行标记为失败），不影响整个能力。
- 执行结果还要影响其他 biz 模块时，优先把边界划对；确实需要时，由该 biz 模块定义事件接口、app 实现，app 再调用其他 biz 模块。
- platform 只通过一次执行的 sink 回送结果，不提供“注册订阅”这类能力级别的事件机制。
- **sink 按执行区分，不是全局唯一的**（2026-11-19 确认）：每次调用 `Start` 都传入自己的 sink 实例；platform 按执行（session、runID）保存对应的 sink，结果只回调给发起这次执行的那个 sink，执行结束后释放。不允许“整个 platform 只有一个接收者”，也不允许用包级变量保存 sink；同时进行的多次执行、同一台机器上的多个 daemon 实例都互不影响。
- daemon 重启后，biz 模块在自己的 Starter 里把仍处于“运行中”的记录标记为已中断。
- **请求和回调里都做不完的工作**（2026-11-21 确认）：既不能在请求里做完、也不能在 sink 回调里做的工作（如把消息发给 agent），biz 交给 `platform/asyncjobqueue` 执行，不自己起 goroutine（9.3.16、9.3.22）。

#### 9.3.7 需要客户端回应时：建模为状态

- **daemon 不阻塞等待客户端回复**。需要用户回应的事（如 agent 请求授权、请用户选择方案），本质上是一条数据：由 biz 持久化为“待确认”状态，提交后推送 topic 通知；客户端拉取后展示，用户的回答是一次普通的 RPC 调用（如 `ResolveApproval`）。
- 流程：platform 通过 sink 通知 biz → biz 写入待确认记录并通知（agent 在 platform 里保持等待）→ 客户端拉取、展示 → 用户回答 → app → biz 检查仍在等待后更新状态，再调用 platform 让 agent 继续。
- 窗口关闭再打开、多个窗口、断线重连、daemon 重启都不会丢失待确认事项，也留有记录。多个窗口同时回答时只有仍在等待的事项能被回答；daemon 重启后待确认事项保留为待回答，用户仍可回答，回答后 biz 恢复原生会话继续执行（会话的做法见 9.3.20）；需要自动过期时由 platform 计时，超时后通过 sink 通知 biz。
- native 指令（通知、角标、托盘）不需要用户决定，保持只发不等：主进程执行，结果只写日志，业务逻辑不依赖它的结果。

#### 9.3.8 启动与退出

**生命周期分三个阶段**，参照 dskit 的 Starting → Running → Stopping。接口和编排器都在 `infra/lifecycle`：

```go
type Starter interface{ Starting(ctx context.Context) error }             // 一次性准备，开始服务之前完成
type Runner  interface{ Running(ctx context.Context) error }              // 常驻工作，ctx 取消时返回
type Stopper interface{ Stopping(ctx context.Context, cause error) error } // 退出时的收尾；cause 为导致退出的错误，正常退出时为 nil
```

另有一个表示“主动请求停止”的哨兵错误。

- **谁可以实现**：app、biz、platform 的模块都可以实现 `Starter` 和 `Stopper`；**只有 platform 可以实现 `Runner`**，常驻的后台工作（如 agent provider 预热、子进程监控、定期清理）都由提供这项能力的 platform 模块管理；infra 没有生命周期。三个接口只由实现结构体实现，不能嵌进模块的业务契约，组合根直接用 `*impl` 类型登记。
- **Stopping 和 wire cleanup 分工**：Stopping 是业务意义上的收尾（把缓冲写完、让子进程先收到 SIGTERM、持久化状态），有 ctx 时限，可以返回错误，执行时资源仍然可用；释放资源（关闭文件、连接）由 wire cleanup 在最后执行。
- **编排器自己实现，不引入框架**，语义参照 dskit：Starting 失败的模块不调用它自己的 Stopping，返回错误前要清理掉做了一半的东西；已完成 Starting 的模块按反序调用 Stopping。与 dskit 的不同：`Stopping` 带 ctx；Running 在 ctx 未取消时就返回（包括返回 nil）算异常。依赖注入只用 wire。
- **启动清单**是组合根里一个显式的有序列表，由 `app/bootstrap` 交给编排器执行，退出时按反序。`platform/httpserver`（监听端口、`http.Server`）放在最后一项：所有准备完成后才监听端口，退出时最先停止接收流量。
- **ready 握手**：所有模块的 Running 都启动后，编排器通知调用方，由 `cmd/daemon` 向 stdout 写出 ready。这表示已经在提供服务，不表示所有常驻工作都已完成准备（如 provider 预热失败属于可恢复）。端口由系统分配（`--listen` 默认 `127.0.0.1:0`），`platform/httpserver` 的契约提供实际监听地址。
- **错误分为可恢复和不可恢复**：可恢复的错误由模块自己兜住（重试、降级、标记为不可用），不往上抛；不可恢复的错误由 Running 返回，daemon 走退出流程。
- **退出**：全局一个总预算，必须小于跨进程的 10 秒退出契约并留出余量，不再细分到各模块；各模块的 Stopping 从总预算中得到 ctx；预算用完时打印还没结束的模块，然后退出。daemon 等所有模块的 Stopping 都结束后才退出进程；退出不对外广播事件。
- **退出码固定为四个，只区分能否重启**：`0` 正常退出；`1` 不可恢复的运行时错误，可以重启；`2` 配置错误；`3` 不要重启。非正常退出前，daemon 在 stdout 的握手通道上写一行 `{"event":"fatal","reason":"…","msg":"…"}`，主进程按 `reason` 显示提示。例如数据损坏为 `db_corrupted`，应用降级（库的版本比代码新）为 `db_newer_than_app`，两者都以 `3` 退出。新增原因只增加 `reason` 的取值。
- **跨进程时间契约**（daemon 与 Electron 主进程）：从启动到收到 ready 不超过 **30 秒**，超时由主进程判定启动失败；从发出退出信号（关闭 stdin、SIGTERM）到 daemon 退出不超过 **10 秒**，超时由主进程 SIGKILL。两个数字只在这里定义，两边的代码都引用这一处，daemon 内部的预算必须更小。

#### 9.3.9 子进程规范

daemon 退出或被强杀，它启动的子进程都必须被结束：

- 所有子进程只能通过 `platform/process` 启动；`os/exec` 只能出现在它和它使用的 infra 子进程工具里。
- 每个子进程放进独立的进程组。
- macOS 没有“父进程死亡时通知子进程”的机制，所以子进程由**看护进程**托管：这是 daemon 自己的一部分（与 devtools 的 batonlab 无关），由 daemon 重新执行自身启动，两者之间保持一条管道；管道断开（daemon 退出或被强杀）时，看护进程先向进程组发 SIGTERM，超时后发 SIGKILL（参照 Tailscale 的 SSH 会话监控进程）。
- 兜底：子进程的身份（pid、进程组、启动时间、可执行文件）持久化；daemon 每次启动时在 Starting 阶段核对身份后清理上次残留的进程（只核对 pid 是否存活不够，PID 会被复用）。
- **子进程的输入输出**（2026-11-19 确认）：agent 这类子进程要通过 stdio 和 daemon 通信。daemon 自己创建三条管道，通过和看护进程之间的 Unix socket 把子进程那一端的文件描述符（SCM_RIGHTS）随启动命令交给看护进程，看护进程用它们启动子进程。看护进程仍是子进程的父进程，上面几条保证不变；数据只在 daemon 和子进程之间经过内核管道，不经过看护进程。为此，daemon 和看护进程之间的命令通道从两条管道改为一个 socketpair。
  - 没有选“daemon 自己启动、再登记给看护进程”：启动和登记之间 daemon 被强杀，子进程就没人清理。也没有选“看护进程转发输入输出”：每个字节多一次拷贝，看护进程会成为瓶颈。两种做法的性能和本方案相同或更差。
  - 描述符的关闭顺序：看护进程启动子进程后关闭自己收到的副本并回复；daemon 收到回复后关闭子进程那一端。子进程退出后，daemon 读到 EOF，再收到 `OnExit`。
  - daemon 退出或被强杀时，看护进程照旧结束子进程组，agent 进程不会跨 daemon 重启保留（会话的恢复见 9.3.20）。

#### 9.3.10 本地存储

- **SQLite**，驱动用 **`modernc.org/sqlite`**（纯 Go，不需要 cgo，可以从一台机器交叉编译所有平台）；数据库只由 daemon 写入（开发工具的只读访问见 9.7）。
- **各层的位置**：

  ```
  infra/store/sqlite      打开数据库、统一设置 PRAGMA（纯函数）
  infra/store/migrate     迁移执行器（纯函数）
  platform/store/         契约：事务边界（InTx）和查询执行器
  ├── storeimpl/          持有连接；Starting 里备份、执行迁移；Stopping 里 checkpoint
  ├── migrations/         全局迁移文件，一条版本序列
  └── <模块>/              各业务模块的 SQL 和 sqlc 生成的查询接口、行结构
  ```

- **biz 怎么用**：`platform/store/<模块>/` 提供 sqlc 生成的查询接口和行结构，biz 在 `<模块>impl/` 里调用，并转换成业务类型；行结构不出现在 biz 的契约中。
- **连接和事务**：只有一个写连接，读连接可以有多个；开启 WAL 模式。写操作都在事务里执行，事务放在 ctx 里传递，嵌套调用加入外层事务；提交后才发出通知，回滚时不发；事务内不能调用外部能力（agent、子进程等耗时操作）。
- **查询用 sqlc**：先写 SQL，生成类型安全的 Go 代码并提交仓库；条件不固定的动态查询允许手写，要有测试覆盖。
- **迁移**：全局管理，所有迁移文件放在 `platform/store/migrations/`，一条版本序列；表结构的变更一律通过迁移完成；**已提交的迁移文件不能修改**，只能新增，由确定性检查对比 git 历史（与 `wire-check`、`index-check` 同类）；只向前迁移，不写回退脚本；有待执行的迁移时先用 `VACUUM INTO` 生成快照放进 `backups/`，保留最近几份；库的版本比代码新时拒绝启动（`fatal` 的 `db_newer_than_app`，退出码 `3`）。迁移在 Starting 阶段执行，受 30 秒的 ready 契约约束。
- **第一期不做向量索引**。以后需要时注意：sqlite-vec 只提供 cgo（配合 `mattn/go-sqlite3`）和 `ncruces/go-sqlite3`（WASM）两种绑定，不支持 `modernc.org/sqlite`；届时再定换驱动还是在 Go 里计算，以及是否放在单独的 platform 契约后面。

#### 9.3.11 目录和配置

daemon 的所有本地文件放在用户主目录下的 `.baton/`，不由主进程通过命令行参数传入：

```
~/.baton/               release；dev 构建为 ~/.baton-dev/
├── daemon.json         全局配置文件，可选；不存在时全部使用默认值
├── data/               数据库文件（及 WAL 文件）、backups/、存放附件等大文件的 files/（库里只记路径）
├── tls/                长期证书（取代 --tls-dir）
├── logs/               daemon 自己写的日志（JSON Lines，按大小轮转、有上限）
└── run/                运行时文件，如隔离实例的 endpoint.json（见 9.7）
```

- **开发和生产在构建时区分**：构建命令通过 ldflags 写入 `buildinfo.Channel`（`dev` 或 `release`），开发用的构建命令产出 `dev`，打包发布产出 `release`；`release` 用 `~/.baton/`，`dev` 用 `~/.baton-dev/`，开发版永远不会读写正式数据。dev 专用能力用 `dev` 构建标签控制（见 9.7）。
- **`BATONAI_HOME`** 可以覆盖根目录，正式版也识别它，供测试和开发使用；Electron 启动 daemon 时主动删掉这个环境变量，不从用户的 shell 继承。
- **配置分三处**：代码里的默认值（按 channel 区分）；`daemon.json`（部署和环境层面的配置，如数据目录、日志级别）；命令行参数只保留每次启动都可能不同、由主进程传入的值（监听地址、允许的 origin、`--exit-on-stdin-eof`），token 仍通过环境变量传入。用户在界面上修改的设置属于业务数据，由 biz 存进 SQLite。解析配置是纯函数，放在 `infra/config`；读文件在启动时由 `cmd/daemon` 完成。
- **日志**：daemon 自己写 `<home>/logs/daemon.jsonl`，看护进程写 `<home>/logs/supervisor.jsonl`；按大小轮转，`maxFiles` 是包括当前文件在内的文件总数；stderr 只保留日志初始化之前的错误；主进程不再转存。
- **数据目录加文件锁**（锁文件 `<home>/daemon.lock`，锁住整个 home），防止两个 daemon 同时写同一个库；已被另一个 daemon 锁住时 fatal `home_locked`（退出码 2），加锁的系统调用失败时 fatal `home_unavailable`（退出码 1）。
- **多实例约束**：进程内不能有全局唯一的可变状态（包级变量、单例），状态都放在由组合根创建的实例里；所有本地文件只能放在 home 下；不能固定端口；不能占用系统级的单例资源（全局命名锁、固定名字的 Keychain 条目、固定名字的临时文件等），确实需要时名字里带上 home 的标识；托管的子进程只能在本实例的范围内。

#### 9.3.12 ID、时钟和 trace

- **ID 用 UUIDv7**：按时间有序、全局唯一、无需配置机器号，以后与 server 同步也不会冲突。生成器和时钟由 infra 提供并注入使用，测试和回放时可以替换；业务代码不直接生成 ID，也不直接读取时间。
- **trace 只在 daemon 内部流通，使用 OpenTelemetry**（2026-11-19 确认：渲染进程和主进程不消费 trace）。请求带 `traceparent` 时沿用，否则在接口层新建；按 W3C `traceparent` 传递：`app/server` 的拦截器从请求头读取 `traceparent`，没有就新建，放进 ctx，之后 app → biz → platform 都通过 ctx 传递；platform 启动子进程时通过环境变量 `TRACEPARENT` 传给子进程；回调 biz 的 sink 开启新的 span，并关联到发起执行时的 trace；日志处理器从 ctx 取出 trace ID 和 span ID，自动加到每条日志上。传递工具在 infra，拦截器在 `app/server`。**接口层要记录**：`app/server` 的拦截器为每个请求写一条访问日志，包括方法、业务状态码、耗时、`trace_id`、请求 ID，出错时附 `reason`、定义错误的模块、抛出处的位置、完整的错误链和现场数据（3.2）；`app/ws` 对连接的建立、关闭和关闭原因同样记录。渲染进程、主进程是否接入 trace，以及 trace 的导出方式，以后再定。

#### 9.3.13 依赖规则和检查

迁移时接入 `scripts/arch/go-imports.mjs` 等架构脚本，规则配有正反样例：

| 编号        | 规则                                                                                                                                                                                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GO-LAYER-01 | `infra/**` 不能引用 `app/**`、`biz/**`、`platform/**`                                                                                                                                                                                                                                            |
| GO-LAYER-02 | `platform/**` 不能引用 `app/**`、`biz/**`                                                                                                                                                                                                                                                        |
| GO-LAYER-03 | `biz/**` 不能引用 `app/**`；`biz/<模块>` 之间不能互相引用，可以引用 `biz/common/**`                                                                                                                                                                                                              |
| GO-LAYER-04 | `app/**` 只能引用 `biz/**`、`infra/**` 和传输相关的 `platform/**`（票据、推送等），不能引用存储（事务边界契约除外）；`app/<x>` 之间不能互相引用，只能引用 `app/common/**`                                                                                                                        |
| GO-LAYER-05 | 只有 `app/**` 可以引用 `shared/gen`                                                                                                                                                                                                                                                              |
| GO-LAYER-06 | 只有 `platform/**` 可以实现 `lifecycle.Runner`、使用 `go` 语句；豁免：`app/ws` 的连接读写循环（只豁免 `(*Handler).serveConnection` 里的 `go` 语句，改名时同步 `go-layers.mjs` 的 `connectionLoop`）、`infra/lifecycle` 编排器和 `infra/safego`                                                   |
| GO-MODEL-01 | biz 的契约包不能引用 `shared/gen`、数据库驱动（含 `database/sql`）和查询生成的代码                                                                                                                                                                                                               |
| GO-MODEL-02 | 行结构和查询生成的代码只能放在 `platform/store/<模块>/` 下；biz 只能在 `<模块>impl/` 里引用，不能出现在 biz 的契约中；platform 模块只能在自己的 `<模块>impl/` 里引用和自己同名的那个目录（2026-11-21 放开，9.3.23，脚本待改）；app 不能引用                                                      |
| GO-IMPORT   | （已有）`*impl` 只能被组合根或它自己引用                                                                                                                                                                                                                                                         |
| GO-DIR-01   | `daemon/internal/` 下只能有 `app`、`biz`、`platform`、`infra` 四层；`internal/<层>/` 下的模块只能由契约文件、`<模块>impl/`（可以有内部子包，GO-IMPORT 保证只有本实现引用）、`<模块>test/`（单层）组成（`app`、`infra` 除外；`platform/store` 下按业务模块划分的数据访问子目录放 SQL 和生成代码） |
| GO-DIR-02   | `<模块>test/` 只能被测试文件引用                                                                                                                                                                                                                                                                 |
| GO-COMMON   | `common/**` 不能引用同层的普通模块                                                                                                                                                                                                                                                               |
| GO-MIGRATE  | 已提交的迁移文件不能修改                                                                                                                                                                                                                                                                         |
| GO-ERR      | `connect.NewError` 只能出现在 `app/common/errmap`，响应的 `code`、`msg` 只由 app 层的同一个辅助函数填（3.1）；golangci-lint 的 `errcheck` 打开 `check-blank` 和 `check-type-assertions`（见 9.3.14）                                                                                             |
| GO-GLOBAL   | 启用 golangci-lint 的 `gochecknoglobals`，禁止包级可变变量；排除 `ProviderSet`、`Err` 前缀的哨兵错误和生成的代码                                                                                                                                                                                 |
| GO-TIME     | `biz/**` 的非测试代码不能直接调用 `time.Now`、`time.Since`、`time.Until` 或 `uuid.New*`，时钟和 ID 生成器注入使用；platform 和 infra 的计时经 `clock.Clock`，由评审保证                                                                                                                          |
| GO-EXEC     | golangci-lint 的 `forbidigo`：daemon 生产代码只有 `infra/proc`、`platform/process` 可以使用 `os/exec`；测试、devtools 和 server 不受限（排除路径按 golangci-lint 默认以配置文件所在的仓库根目录为基准）                                                                                          |
| GO-DEVTOOLS | `daemon/cmd/**` 的生产代码不能引用 `devtools/**`；只有测试文件可以（`TestDaemonLifecycle` 使用启动库）                                                                                                                                                                                           |

只能靠评审的：app 里不出现针对业务数据的判断。

#### 9.3.14 错误传递规范（2026-11-19 确认）

**目的**：任何失败的原因都能被看到。错误不能在某一层被吃掉，也不能被改写成模糊的说法，这样 AI 和人拿到一个报错或一个 trace ID，就能找到真正的原因。

**规则**

1. **不吞掉错误**：每个错误要么往上返回，要么在当前层**明确处理**。明确处理只有三种：
   - 可恢复的错误（9.3.8）：重试、降级或标记为不可用，同时用 `Warn` 及以上级别记日志，日志带完整的错误链和 trace ID；能力的状态变化能被客户端看到。
   - 转成业务状态：比如一次执行失败，把失败原因（错误链和 reason）写进这次执行的记录，客户端能读到。
   - 退出：不可恢复的错误变成 fatal 行和退出码。

   不允许“记个日志就当没发生”，也不允许 `if err != nil { return nil }`、`_ = f()` 丢弃错误。
2. **不模糊化**：往上返回时用 `fmt.Errorf("正在做的事: %w", err)` 补充上下文、保留原错误；不能用 `%v` 断开错误链，不能换成“操作失败”这类不带原因的说法，不能提前转成字符串。
3. **原因可以被程序识别**（2026-11-20 修订）：
   - 每个模块在契约里用 `errs.New` 定义自己的哨兵错误，带业务状态码和 `reason`（3.2），如 `biz/<模块>.ErrNotFound`；调用方用 `errors.Is` / `errors.As` 判断，不比较错误字符串。
   - 不会返回给客户端的错误（如 `migrate.ErrDatabaseNewer`、`lifecycle.ErrStop`）仍是普通的哨兵错误，不占业务状态码。
   - `reason` 是小写下划线（如 `conversation_not_found`），与 fatal 行的 `reason` 用同一套写法。
4. **对外的错误**（2026-11-20 修订，返回体见 3.1，业务状态码见 3.2）：
   - 业务失败作为正常响应返回，返回体里是 `code`、`msg`、`trace_id`，不返回 Connect 错误。`app` 在一处（`app/common/errmap`）从错误链里取出业务状态码；没有定义业务状态码的错误用通用段的“内部错误”码。
   - `msg` 保留完整的错误链。`reason`、定义错误的模块、抛出处的位置和现场数据不放进返回体，写进这次请求的访问日志，按 `trace_id` 查。
   - 没进入业务处理的失败（鉴权、来源、方法不存在、请求体解不开、panic、进程正在关闭）由 HTTP 状态码或 Connect 错误表达；其中进入了拦截器的（panic、handler 漏出的 error）在响应头 `X-Trace-Id` 里带 `trace_id`，其余没有（3.1）。
   - daemon 只在本机为当前用户服务，正式版也返回完整的错误链；但**错误里不能包含密钥**（token、证书私钥、用户凭证），需要引用时只写名称或指纹。
5. **异步的错误同样不能丢**：
   - Running、`safego` 的 goroutine、sink 回调里的 panic 都被 recover，转成带调用栈的错误，按所在位置处理：Running → fatal；sink 回调 → 这次执行失败并记录原因；请求 → 这次请求返回 `Internal`。
   - 主进程回传的 native 执行结果失败时，记 `Warn` 日志，带 request ID 和 trace ID。
   - 日志初始化之前的错误写 stderr，同时进入 fatal 行的 `msg`。
6. **主进程和客户端**：主进程收到 fatal 行时，按 `reason` 显示提示，并在日志里记下完整的 `msg`；渲染进程不消费 trace，只判断 `code` 是否为 `0`，失败时把 `code` 和 `trace_id` 带进提示，方便反馈（3.1）；`batonctl` 的错误输出包含 `code`、`msg`、`trace_id`。

**检查**

- golangci-lint 已启用的 `wrapcheck`（跨包错误必须包装）、`errorlint`（用 `errors.Is/As`、`%w`）、`nilerr`、`errchkjson`、标准集里的 `errcheck`。迁移时打开 `errcheck` 的 `check-blank`（禁止 `_ = err`）和 `check-type-assertions`。
- 架构检查：`connect.NewError` 只出现在 `app/common/errmap`；响应的 `code`、`msg` 只由 app 层的同一个辅助函数填。
- 码表检查（`make codes-check`）：业务状态码不重复、前缀和目录一致、`reason` 不重复、生成的码表没有过期；测试：每个响应消息都有返回体的四个字段（3.3）。
- 只能靠评审：“明确处理”的分支确实记录了原因或写进了状态。写进 AGENTS.md。

#### 9.3.15 运行时的异常情况和处理

daemon 运行中可能遇到的情况，以及预期的行为。表中的 `reason` 和退出码见 9.3.16。

**启动阶段**

| 情况                                                    | 预期行为                                                                                                  |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 端口监听失败（开发时指定的固定端口被占用）              | fatal `listen_failed`，退出码 1                                                                           |
| home 目录无法创建或写入（权限、磁盘满）                 | fatal `home_unavailable`，退出码 1                                                                        |
| 另一个 daemon 已锁住数据目录                            | fatal `home_locked`，退出码 2。文件锁由操作系统在进程结束时释放，崩溃后不会留下“死锁”                     |
| home 在网络文件系统或同步盘上                           | 不支持；文件锁和 SQLite 的 WAL 在这类文件系统上不可靠。启动时检测到时记 `Warn`，不阻止启动                |
| `daemon.json` 格式错误或取值不合法                      | fatal `config_invalid`，退出码 2；有未知字段时只记 `Warn`，便于新旧版本共存                               |
| 证书加载或生成失败                                      | fatal `tls_unavailable`，退出码 1                                                                         |
| 迁移前备份失败（如磁盘满）                              | 不执行迁移，fatal `backup_failed`，退出码 1                                                               |
| 迁移失败                                                | 每个迁移在自己的事务里执行，失败即回滚；fatal `migration_failed`，退出码 3；`backups/` 里有迁移前的快照   |
| 库的版本比代码新                                        | fatal `db_newer_than_app`，退出码 3                                                                       |
| 打开数据库时报损坏（`SQLITE_CORRUPT`、`SQLITE_NOTADB`） | fatal `db_corrupted`，退出码 3。启动时不做全量完整性检查（太慢），只依据打开和迁移时的错误判断            |
| Starting 超出内部预算（如迁移很慢）                     | 内部预算小于 30 秒的 ready 契约；超出时 fatal `startup_timeout`，退出码 1。迁移在事务里，被中断时回滚     |
| 子进程的看护进程启动失败                                | fatal `process_supervisor_unavailable`，退出码 1：无法保证子进程会被结束时，宁可不启动（2026-11-19 确认） |
| 清理上次残留的子进程失败（如权限不足）                  | 记 `Warn`，继续启动                                                                                       |

**运行阶段**

| 情况                                                     | 预期行为                                                                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 请求处理中 panic                                         | 拦截器 recover，这次请求返回 `Internal`（带 trace ID），其他请求不受影响                                                                    |
| Running 中 panic，或未被取消就返回                       | 不可恢复：fatal `runtime_unrecoverable`，退出码 1                                                                                           |
| sink 回调 panic 或返回错误                               | platform recover，按可恢复处理：这次执行标记为失败并记录原因，能力继续运行                                                                  |
| sink 回调很慢                                            | 同一次执行的后续回调排队等待；超过阈值记 `Warn`。biz 的回调不能长时间阻塞，也不能在事务里调用外部能力                                       |
| SQLite 写入繁忙（单写连接）                              | `busy_timeout` 内等待；超时返回错误，按错误传递规范返回给调用方（“数据库繁忙”的业务状态码，3.2）                                            |
| 运行中磁盘满                                             | 写入失败的请求返回错误；不退出。写日志失败时退回写 stderr                                                                                   |
| 日志轮转失败                                             | 退回写 stderr，记一次错误，不退出                                                                                                           |
| 系统时间跳变、睡眠唤醒                                   | 超时和租约用单调时钟计算（睡眠期间的行为见阶段 12 的 D26）；UUIDv7 生成器保证同一进程内单调递增；WebSocket 心跳超时后客户端重连并按序号续传 |
| 推送队列积压                                             | 按现有设计以 4008 关闭连接，客户端重连并 resync                                                                                             |
| 主进程的 WebSocket 断开                                  | 原生能力指令只发不等，断开期间的指令按现有续传规则处理；resync 时跳过的指令不补发（可以接受的丢失），记 `Info`                              |
| 主进程被强杀                                             | daemon 读到 stdin EOF，正常退出                                                                                                             |
| batonlab 崩溃（隔离实例）                                | 它持有的 stdin 被关闭，所管理的 daemon 正常退出；batonlab 重启后把这些实例标记为异常退出并保留目录                                          |
| 运行中 `bin/daemon` 被重新编译覆盖                       | 已运行的进程不受影响；看护进程只在启动时执行一次，不会执行到新版本（D25）                                                                   |
| 开发版和正式版同时运行                                   | 两者的根目录不同，互不影响                                                                                                                  |
| daemon 被强杀                                            | 没有 fatal 行；看护进程结束全部子进程；下次启动时清理残留，SQLite 在下次打开时自动恢复 WAL。主进程把它当作崩溃处理（第 13 节第 7 条）       |
| agent 的命令行工具自己另开会话（`setsid`），脱离了进程组 | 已知限制：macOS 上进程组管不到它；看护进程按记录的进程身份兜底清理，仍可能遗漏                                                              |

**退出阶段**

| 情况                 | 预期行为                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| 退出时还有请求在处理 | `platform/httpserver` 最先停止：先拒绝新请求（503），再在预算内等待进行中的请求                 |
| 退出时还有事务在执行 | 存储最后停止；ctx 被取消的事务回滚                                                              |
| 退出超出总预算       | 打印未结束的单元，直接退出；未执行的 wire cleanup 由操作系统回收文件句柄，SQLite 下次打开时恢复 |
| 退出时又收到一个信号 | 立即退出，退出码 1                                                                              |

#### 9.3.16 关键契约和协议（草案）

> 2026-11-21（9.3.24）：`platform/agent` 改名为 `platform/agentrun`（暂定），并接管 session 的存储、发出、回调记录、中断、交互和恢复。session 一层的契约以 9.3.24 为准；本节关于 agent 运行时（适配器、`Sink`、轮次成对、并发上限、合并输出等）的内容仍然有效，成为 `agentrunimpl` 内部的约定。

迁移时按这里实现；签名是草案，实现时可以调整命名和参数，但职责、依赖方向和语义以本节为准。标“示意”的是业务能力的形状，实现业务时再定。

**infra/lifecycle：生命周期接口和编排器**

```go
package lifecycle

type Starter interface{ Starting(ctx context.Context) error }
type Runner  interface{ Running(ctx context.Context) error }
type Stopper interface{ Stopping(ctx context.Context, cause error) error }

// ErrStop 表示模块主动请求整体停止，按正常退出处理。
var ErrStop = errors.New("lifecycle: stop requested")

// Unit 是启动清单中的一项。Service 至少实现 Starter、Runner、Stopper 之一。
type Unit struct {
	Name    string
	Service any
}

type Options struct {
	StartBudget time.Duration   // Starting 的内部预算（D1），小于跨进程的 30 秒
	StopBudget  time.Duration   // 全局退出预算（D2），小于跨进程的 10 秒
	OnReady     func() error    // 所有 Running 启动后调用一次，由 cmd/daemon 写 ready；返回错误时按启动失败退出
	Force       <-chan struct{} // 第二个退出信号：不再等待，立即返回
	Clock       clock.Clock     // 计量两个预算
	Logger      *slog.Logger
}

// Run 按顺序执行 Starting，并发启动 Running，调用 OnReady，然后等待 ctx 取消、
// 某个 Running 异常返回或返回 ErrStop；最后对已完成 Starting 的单元按反序执行 Stopping。
// 正常退出且全部单元按时结束时返回 nil；否则返回 *ExitError：Cause 是导致退出的原因，Unfinished 是预算内没有结束的单元，Forced 表示被第二个信号打断。
func Run(ctx context.Context, units []Unit, opts Options) error
```

- Running 的 goroutine 由编排器启动并 recover；panic 和“未取消就返回”都视为不可恢复，作为 Cause 触发退出。
- 退出过程中再次收到取消信号（第二个 SIGTERM）时，不再等待，立即返回。

**infra 的其他基础包**

| 包                    | 内容                                                                                                                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `infra/safego`        | `Go(fn func(), onPanic func(recovered any))`：所有 goroutine 的唯一入口（编排器和 `app/ws` 的连接读写循环除外），panic 交给调用方处理                                                                          |
| `infra/clock`         | `Clock` 接口（`Now()`、`NewTimer()`、`AfterFunc()`）、系统时钟、测试用的可控时钟 `Manual`（`Advance`/`Set` 时同步触发到期的计时器）                                                                            |
| `infra/idgen`         | `Generator` 接口（`New() (uuid.UUID, error)`：UUIDv7 读取系统熵源可能失败，按 9.3.14 必须返回）、UUIDv7 实现、测试用的固定序列 `Sequence`                                                                      |
| `infra/home`          | 按 channel 和 `BATONAI_HOME` 解析根目录；子目录布局；目录权限；数据目录的文件锁（由 `cmd/daemon` 在 `initApp` 之前获取、退出时释放，不作为生命周期单元）                                                       |
| `infra/config`        | 解析命令行参数、环境变量和 `daemon.json`，合成只读的 `Values`；纯函数，读文件由 `cmd/daemon` 完成                                                                                                              |
| `infra/trace`         | OpenTelemetry 的初始化、`traceparent` 的读写、给子进程设置 `TRACEPARENT` 环境变量、slog 处理器（自动加 `trace_id`、`span_id`）                                                                                 |
| `infra/tlscert`       | 加载或生成长期证书、计算指纹（现有 `tlscert` 改为纯函数）；`platform/httpserver` 在 Starting 时调用                                                                                                            |
| `infra/store/sqlite`  | 用 modernc 打开数据库、设置 PRAGMA（WAL、`busy_timeout`、`foreign_keys=ON`、`synchronous=NORMAL`），区分写连接和只读连接                                                                                       |
| `infra/store/migrate` | 执行嵌入的迁移文件、记录版本、检测库的版本是否比代码新                                                                                                                                                         |
| `shared/handshake`    | ready 和 fatal 两行 JSON 的结构、`reason` 的取值和对应的退出码（`ExitCode`、`ProcessError`），以及 30 秒和 10 秒两个跨进程时间契约的常量；daemon 和 devtools 共用（devtools 是独立 module，只能引用 `shared`） |
| `infra/proc`          | 设置进程组、按进程组发信号、读取进程启动时间等工具函数（macOS）                                                                                                                                                |

**platform/httpserver**

```go
// Server 的实现同时实现 Starter（监听端口）、Runner（Serve）、Stopper（进入停止状态，新请求返回 503，再 Shutdown）。
type Server interface {
	Addr() netip.AddrPort // Starting 之后可用，cmd/daemon 写 ready 时读取
	// Certificate 返回 Starting 时加载的证书指纹和 PEM（公开信息），cmd/daemon 写 ready 时读取。
	Certificate() (fingerprint, pem string)
}
```

`http.Handler` 由 `app/server` 组装后经 wire 传入，platform 不认识路由。

**platform/store**

```go
// DBTX 与 sqlc 生成代码要求的接口一致。
type DBTX interface {
	PrepareContext(ctx context.Context, query string) (*sql.Stmt, error)
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// TxRunner 是事务边界契约，app 只能依赖它。
type TxRunner interface {
	// InTx 在写连接上开启事务并放进 ctx；ctx 里已有事务时直接加入。
	InTx(ctx context.Context, fn func(ctx context.Context) error) error
}

type Store interface {
	TxRunner
	// DB 返回 ctx 对应的执行器：在事务里返回事务，否则返回只读连接池（误写会报错）。
	DB(ctx context.Context) DBTX
	// AfterCommit 登记提交后执行的动作（如发 topic 通知）；回滚时丢弃，不在事务里时立即执行。
	AfterCommit(ctx context.Context, fn func())
}
```

- SQLite 写入在 `busy_timeout` 内拿不到锁时，`InTx` 返回包装了 `sqlite.ErrBusy`（`infra/store/sqlite`）的错误，对外是 `200` 段的“数据库繁忙”码（3.2）。哨兵放在 infra 而不是 `platform/store`，因为 app 只能引用存储的事务边界契约（GO-LAYER-04）。
- 契约的 mock 在 `storetest/`、`processtest/`（mockgen 生成）。
- 各业务模块的查询在 `platform/store/<模块>/`：`queries.sql` 和 sqlc 生成的 `Querier` 接口、`Queries`、行结构。biz 在 impl 里用 `<模块>.New(store.DB(ctx))` 取得查询对象。
- `storeimpl` 实现 Starter（打开数据库、迁移前备份、执行迁移、库比代码新时返回 `db_newer_than_app`）和 Stopper（checkpoint）。

**platform/stream 和 platform/native**

```go
package stream

// Hub 不认识业务：Payload 对 Hub 不透明，由 app/ws 按已知类型转换为协议帧。
type Hub interface {
	Publish(topic string, payload any) error          // 发给订阅了 topic 的渲染进程客户端；payload 可以为 nil（只通知变化）
	PublishTo(audience Audience, payload any) error   // 发给某一类客户端，如主进程
	Connect(audience Audience) (Client, error)
	Close()
}
```

```go
package native

type Request struct { // 每次只带一种操作
	ID           string
	Notification *Notification
	Badge        *Badge
	Tray         *Tray
}
type Result struct{ ID, Error string; Success bool }

type Requester interface {
	Request(ctx context.Context, r Request) error // 校验后经 stream.PublishTo(Main, r) 发出，只发不等
	RecordResult(r Result)                        // app/ws 收到主进程回传的结果时调用，只写日志
}
```

- `stream.Handler`（WebSocket 适配）不再属于 stream 的契约，实现移到 `app/ws`；`app/ws` 认识 `native.Request` 并转换为 `ServerFrame.native_request`，不认识的 payload 类型记错误日志。
- `Event` 帧的 `payload` 是 JSON 文本（2026-11-20 改，原为 bytes）。发布方传带 `json` 标签的结构体，`app/ws` 统一用 `encoding/json` 序列化，不为每种 topic 载荷写转换；传 `nil` 表示只通知变化。帧本身仍按连接协商的编码发送（4.4）。
- 为什么 native 的载荷用 `any`、由 `app/ws` 转换（2026-11-19 确认；topic 载荷按上一条处理）：
  - **编码按连接协商**：每条 WebSocket 连接各自协商 JSON（`batonai.v1.json`）或二进制（`batonai.v1.proto`）。如果 native 预先编码成字节，就得知道每条连接用哪种编码；由 `app/ws` 按连接编码，native 不需要知道。
  - **遵守分层**：proto 只能在 app（GO-LAYER-05）。native 的 `Request` 是它自己的领域类型，proto 帧是传输层的 DTO，转换在 app 做，与 DTO / DO 的规则一致；协议变化不会波及 platform，native 的测试也不需要 proto。
  - **避免重复编码**：用 `[]byte` 时 native 先序列化一次，`app/ws` 还要再包成 `ServerFrame`。
  - 代价：Hub 边界失去编译期的类型检查，由 `app/ws` 对未知类型报错，加测试保证每种载荷都有转换。

**platform/process**

```go
type Spec struct {
	Path  string
	Args  []string
	Env   []string // 由 process 补上 TRACEPARENT
	Dir   string
	Stdio bool     // 为 true 时接出 stdin、stdout、stderr（9.3.9）；为 false 时三者都接 /dev/null
}

// Handle 是一次执行的句柄。Stdio 为 false 时三个流都是 nil。
type Handle struct {
	ID     string
	Stdin  io.WriteCloser // 关闭即通知子进程正常结束
	Stdout io.ReadCloser
	Stderr io.ReadCloser
}

type Sink interface {
	OnExit(ctx context.Context, id string, status ExitStatus) error
}

type Manager interface {
	Start(ctx context.Context, spec *Spec, sink Sink) (Handle, error)
	Signal(ctx context.Context, id string, sig Signal) error // 发给整个进程组
}
```

- 读写循环由调用方（如 `platform/agent`）持有，经 `safego` 启动；`process` 不读内容。调用方要持续读 stdout 和 stderr，否则子进程会因管道写满而阻塞。
- `OnExit` 在子进程退出、看护进程回报之后调用；调用方读到 EOF 和收到 `OnExit` 的先后不固定，两者都到了才算这次执行结束。

实现：看护进程（daemon 用隐藏子命令重新执行自身，命令通道是 socketpair，启动命令带上子进程的文件描述符）、进程组、子进程身份写入 `<home>/run/`，Starting 时核对身份后清理残留，Stopping 时先 SIGTERM 再 SIGKILL。

**platform/asyncjobqueue**（2026-11-21 确认）

按 key 排队执行 biz 交来的工作。

- **为什么需要**：biz 有些工作既不能在请求里做完，也不能在 `agent.Sink` 的回调里做。例如 `Send` 要等子进程启动或重开，可能几秒；契约又规定回调里不能等同一个 session 的调用。biz 也不能自己起 goroutine：退出时没人等它结束，同一个对话的两次发出会交错，9.3.8 规定常驻工作只能由 platform 管理。
- **契约只有一个方法**（签名是草案）：

  ```go
  // 同一个 key 的任务按提交顺序一个一个执行，不同 key 之间并发。
  Enqueue(key string, fn func(ctx context.Context) error)
  ```

- **排队**：每个 key 一条先进先出的队列。key 第一次有任务时起一个 goroutine（经 `safego`）；队列空了，goroutine 退出，key 删掉。全局同时执行的任务数有上限，暂定 8。
- **ctx**：跟 daemon 的生命周期走，退出时取消；带上触发这个任务的请求的 `trace_id`。
- **失败**：任务返回的错误和 panic 只记日志，不重试。业务上的失败由任务自己写进状态。
- **退出**：停止接收新任务，取消 ctx，在退出预算内（9.3.8）等正在执行的任务结束。
- **只在内存，不落库**：重启后队列是空的，由 biz 在启动时按库里的状态处理（9.3.22）。
- **第一批不提供**：定时、延迟、重试、取消。
- **实现时要定的三点**（2026-11-21 评审记下）：`Enqueue` 没有返回值，daemon 退出时没执行的任务要记日志，不能悄悄丢掉；它要在 `platform/agent` 之后、`httpserver` 之前启动；并发上限是全局的，以后别的模块放进耗时任务会挤占对话的发出任务，到时按调用方分开。
- **用途**：第一批只有一个，把消息发给 agent（9.3.22“发出消息的路径”）。第二批以后：模型生成标题、清理没有被引用的文件（9.3.23）、导入历史对话。
- **名字**是用户定的。`task` 被否掉了：和词汇表的 `background_task`、`task_id` 冲突（9.8）。

它和业务上的消息队列（9.3.21“提交消息”）是两回事：

| 项目         | 消息队列                | 执行队列（`asyncjobqueue`）                          |
| ------------ | ----------------------- | ---------------------------------------------------- |
| 放在哪       | 库里                    | 内存                                                 |
| 用户能否看见 | 能                      | 不能                                                 |
| 数量         | 一个对话 0–100 条       | 一个对话通常只有一个任务：同一时刻只有一轮在等着发出 |
| 属于哪一层   | `biz/agentconversation` | platform                                             |

待定：

- `Enqueue` 的草案签名里没有调用方的 ctx，“带上触发它的请求的 `trace_id`”怎么做到（加一个 ctx 参数，还是别的办法），实现时定。
- 接口的名字。

**platform/filestore**（2026-11-21 确认）

文件的存入、读取和引用登记。契约、表和用法见 9.3.23。

**platform/agent**（2026-11-19 确认）

约定：

- **对外不区分 provider。** 契约只有中性的方法和数据结构，`Provider` 只用来选 provider。内部每个 provider 一个 adapter（策略模式），各自负责和自己的 CLI 通信、把输出翻译成中性事件。
- **固定的值用常量，能从 provider 拿到的值用方法。** 设置的值拿不到、又比较固定的，契约里定义常量给外层用，如权限档位、事件类型、失败原因。能从 provider 拿到的，通过方法提供，如模型列表、每个模型支持的推理强度、运行环境。
- **原生会话和原生轮次用不透明的引用。** `NativeRef`、`TurnRef` 的内容由 adapter 定义，biz 只存、只原样传回，不解析。provider 的差异（如 Claude 要等第一条消息才 fork）都收在 adapter 里。

```go
package agent

type Provider string

// Known provider kinds.
const (
	ProviderClaude   Provider = "claude"
	ProviderCodex    Provider = "codex"
	ProviderScripted Provider = "scripted" // dev builds only
)

// PermissionMode is a neutral permission level mapped by each provider.
type PermissionMode string

// PermissionMode levels.
const (
	PermissionModeDefault    PermissionMode = "default"     // pass nothing; the provider's own settings apply
	PermissionModeAuto       PermissionMode = "auto"        // the provider reviews actions automatically
	PermissionModeFullAccess PermissionMode = "full_access" // everything is allowed
)

// EventType identifies an Event's payload.
type EventType string

// Event types.
const (
	EventSessionUpdated       EventType = "session.updated" // NativeRef is known or changed
	EventTurnStarted          EventType = "turn.started"
	EventItemStarted          EventType = "item.started"
	EventItemUpdated          EventType = "item.updated"
	EventItemDelta            EventType = "item.delta" // coalesced text appended to an item
	EventItemCompleted        EventType = "item.completed"
	EventInteractionRequested EventType = "interaction.requested" // approval or question
	EventInteractionResolved  EventType = "interaction.resolved"  // withdrawn by the provider
	EventTurnCompleted        EventType = "turn.completed"
	EventSessionFailed        EventType = "session.failed" // the process exited unexpectedly or a fork failed
)

// ItemKind classifies an item.
type ItemKind string

// Item kinds.
const (
	ItemAssistantText  ItemKind = "assistant_text"
	ItemReasoning      ItemKind = "reasoning"
	ItemCommand        ItemKind = "command"
	ItemFileChange     ItemKind = "file_change"
	ItemToolCall       ItemKind = "tool_call"
	ItemImage          ItemKind = "image"
	ItemCompaction     ItemKind = "compaction"
	ItemBackgroundTask ItemKind = "background_task"
	ItemError          ItemKind = "error"
)

// ItemStatus is an item's progress.
type ItemStatus string

// Item statuses.
const (
	ItemInProgress ItemStatus = "in_progress"
	ItemCompleted  ItemStatus = "completed"
	ItemFailed     ItemStatus = "failed"
	ItemDeclined   ItemStatus = "declined"
	ItemCancelled  ItemStatus = "cancelled"
)

// TurnStatus is the lifecycle status of a turn.
type TurnStatus string

// Turn statuses.
const (
	TurnRunning     TurnStatus = "running"
	TurnCompleted   TurnStatus = "completed"
	TurnInterrupted TurnStatus = "interrupted"
	TurnFailed      TurnStatus = "failed"
)

// InteractionKind distinguishes approvals from questions.
type InteractionKind string

// Interaction kinds.
const (
	InteractionApproval InteractionKind = "approval"
	InteractionQuestion InteractionKind = "question"
)

// InteractionStatus is the lifecycle status of an interaction.
type InteractionStatus string

// Interaction statuses.
const (
	InteractionPending   InteractionStatus = "pending"
	InteractionApproved  InteractionStatus = "approved"
	InteractionDeclined  InteractionStatus = "declined"
	InteractionAnswered  InteractionStatus = "answered"
	InteractionCancelled InteractionStatus = "cancelled"
)

type Spec struct {
	Provider        Provider
	Cwd             string
	Model           string // a Model.ID; empty for the provider's default
	ReasoningEffort string // a ReasoningEffort.ID of the model; empty for the default
	PermissionMode  PermissionMode
	Instructions    string // appended system prompt, passed in again by the caller each time
	MCPServers      []MCPServer
	NativeRef       string
}

type ForkSpec struct {
	Spec
	SourceRef     string // the source session's NativeRef
	SourceTurnRef string // the boundary turn's TurnRef; empty for the latest turn
}

type Attachment struct {
	Path     string
	MimeType string
	Name     string
}

type Input struct {
	Text        string
	Attachments []Attachment
	// 2026-11-21：以下三个字段是这一轮要用的设置，空表示沿用 session 现在的值；Steer 不看它们。代码待实施。
	Model           string // a Model.ID
	ReasoningEffort string // a ReasoningEffort.ID of the model
	ServiceTier     string // a ServiceTier.ID of the model
}

type Response struct {
	Status  InteractionStatus   // a terminal response appropriate to the interaction kind
	Scope   Scope               // empty means once
	Answers map[string][]string // Question.ID to the selected labels or free text
	Msg     string              // reason returned to the agent on denial
}

type Event struct {
	Type        EventType
	NativeRef   string        // session.updated
	TurnRef     string        // turn.started (may be empty until the provider assigns it), turn.completed
	Item        *Item         // item.started, item.updated, item.completed
	Delta       *Delta        // item.delta
	Interaction *Interaction  // interaction.requested, interaction.resolved
	TurnStatus  TurnStatus    // turn.completed
	Usage       *Usage        // turn.completed
	Failure     *FailureError // turn.completed when failed, session.failed
}

type Item struct {
	ID                string          `json:"item_id"`
	Kind              ItemKind        `json:"kind"`
	Status            ItemStatus      `json:"status"`
	ParentItemID      string          `json:"parent_item_id,omitempty"`
	Error             *ItemErrorData  `json:"error,omitempty"`
	Text              *string         `json:"text,omitempty"`
	Command           string          `json:"command,omitempty"`
	Cwd               string          `json:"cwd,omitempty"`
	Output            string          `json:"output,omitempty"`
	ExitCode          *int            `json:"exit_code,omitempty"`
	DurationMS        *int64          `json:"duration_ms,omitempty"`
	ElapsedMS         *int64          `json:"elapsed_ms,omitempty"`
	Input             json.RawMessage `json:"input,omitempty"`
	Result            json.RawMessage `json:"result,omitempty"`
	Changes           *[]FileEdit     `json:"changes,omitempty"`
	ChangesIncomplete bool            `json:"changes_incomplete,omitempty"`
	Tool              string          `json:"tool,omitempty"`
	Server            string          `json:"server,omitempty"`
	MimeType          string          `json:"mime_type,omitempty"`
	FileID            string          `json:"file_id,omitempty"`
	ImageData         []byte          `json:"-"`
}

type Delta struct {
	ID    string     `json:"item_id"`
	Field DeltaField `json:"field"`
	Text  string     `json:"text"`
}

type FileEdit struct {
	Path     string       `json:"path"`
	Kind     FileEditKind `json:"kind"`
	MovePath string       `json:"move_path,omitempty"`
	Diff     string       `json:"diff,omitempty"`
}

type Interaction struct {
	ID        string
	Kind      InteractionKind
	Status    InteractionStatus
	ItemID    string // the related item, when known
	Approval  *Approval
	Questions []Question
}

type FailureError struct {
	Reason FailureReason
	Err    error // the complete error chain (§9.3.14)
}

type Model struct {
	ID                     string
	Name                   string
	Description            string
	Default                bool
	ReasoningEfforts       []ReasoningEffort
	DefaultReasoningEffort string
	ServiceTiers           []ServiceTier // 2026-11-21：这个模型能选的服务档位，没有就为空。代码待实施。
}

type ReasoningEffort struct {
	ID          string
	Description string
}

type ServiceTier struct {
	ID          string
	Name        string
	Description string
}

type Runtime struct {
	Available bool
	Path      string
	Version   string
	Reason    RuntimeReason // set when unavailable
}

// 2026-11-21：接口由 Manager 改叫 Service（9.8）。代码里现在还叫 Manager，改名待实施。
type Service interface {
	Models(ctx context.Context, provider Provider) ([]Model, error)
	Probe(ctx context.Context, provider Provider) (Runtime, error)
	Start(ctx context.Context, spec *Spec, sink Sink) (session string, err error)
	Fork(ctx context.Context, spec *ForkSpec, sink Sink) (session string, err error)
	// 返回 nil：一轮已经开始，之后一定有一个 turn.started 和一个 turn.completed。返回错误：这一轮没有开始，不会有轮次事件。
	Send(ctx context.Context, session string, in Input) error  // starts a turn when idle; ErrBusy otherwise
	Steer(ctx context.Context, session string, in Input) error // adds input to the running turn
	Respond(ctx context.Context, session, interactionID string, r Response) error
	SetPermissionMode(ctx context.Context, session string, p PermissionMode) error
	Interrupt(ctx context.Context, session string) error // ends the running turn; the session stays open
	Close(ctx context.Context, session string) error
}

type Sink interface {
	OnEvent(ctx context.Context, ev *Event) error
}
```

- **会话和句柄。** `Start`、`Fork` 立即返回 daemon 自己的会话 ID（由 manager 用 `idgen` 生成），后续操作都用它（9.3.6）。进程常驻还是每轮重起、空闲回收、崩溃后重开，都在 platform 内部用 `NativeRef` 处理，不进契约。
- **`session.updated` 可能发不止一次。** 原生会话确定或引用变化时都会发，biz 每次都在事务里覆盖保存。Codex 在新开或 `thread/fork` 成功后发；Claude 在 `Fork` 时立即发一次（引用里记着 fork 来源和预先生成的新 ID），第一次 `Send` 完成真正的 fork、收到 `system/init` 后再发一次。
- **fork 失败、超时**都通过 `session.failed` 回送，原因是 `fork_failed` 或 `fork_timeout`。
- **`Steer` 和 `Send` 分开。** Claude 的 `Steer` 是写一条 user 消息，Codex 是 `turn/steer`。
- **`Interrupt`。** adapter 只发协议内中断，等待超时后由 manager 依次升级为 SIGTERM、SIGKILL（发给进程组）。
- **`Models`、`Probe`** 都要先启动进程才能拿到数据，由 manager 缓存，按需刷新。`Spec` 里的 `Model`、`ReasoningEffort`、`PermissionMode` 不认识时，`Start`、`Fork`、`SetPermissionMode` 返回 `invalid_permission` 或参数错误。`Send` 带的模型、推理强度、服务档位不认识时返回参数错误，这一轮不开始。
- **流式输出的合并**（2026-11-19 确认）：manager 把同一条目的 `item.delta` 攒到 50 毫秒或 32 KB 再回调一次；其他事件立即回调，并先送出攒着的片段。biz 每次回调写一个事务（9.3.20）。
- **回调和背压。** 每个会话一个有界队列，按顺序回调。队列满了就停止读子进程的 stdout，不丢事件。回调返回错误或 panic，只让这个会话失败（9.3.6、9.3.15）。

权限档位的映射：

| 档位          | Claude Code              | Codex                                                  |
| ------------- | ------------------------ | ------------------------------------------------------ |
| `default`     | 不传 `--permission-mode` | 不传审批和沙箱参数                                     |
| `auto`        | `auto`                   | `on-request` + `workspace-write`，审核者 `auto_review` |
| `full_access` | `bypassPermissions`      | `never` + `danger-full-access`                         |

权限的默认值和传入（2026-11-19 确认）：

- **新会话默认 `default`，调用方可以传入其他档位。** daemon 不保存全局默认值；上层想记住用户的选择，自己保存，创建会话或调用 `SetPermissionMode` 时传入。
- **`default` 沿用 provider 自己的配置。** Claude 按用户 settings 里的 `defaultMode` 运行，Codex 按 `config.toml` 的审批和沙箱设置运行，所以同一档在每台机器上效果可能不同，界面上要写成“使用 Claude Code 或 Codex 自己的设置”。需要确定的权限时，上层显式传 `auto` 或 `full_access`。
- **Codex 恢复线程时不传参数，会沿用这个线程上次的设置。** 从其他档位改回 `default` 不保证回到 `config.toml` 的设置，platform 不额外处理；上层需要确定的权限时显式传入。
- **授权请求不设超时。** platform 不计时，一直等用户回答；daemon 重启后按 9.3.20 标记为 detached，用户仍可回答。
- **允许默认只管这一次。** `Response.Scope` 为空时按 `once` 处理。

轮次成对和每次 `Send` 带设置（2026-11-21 确认）：

- **轮次成对。** `Send` 返回 `nil` 表示一轮已经开始，结果只通过事件给出：一个 `turn.started`，之后一定有一个 `turn.completed`。输入没能送达、进程先退出时也一样。`Send` 返回错误表示这一轮没有开始，不会有轮次事件。biz 的发出路径依赖这一条（9.3.22）。
- 例外：调用方的 ctx 在 provider 还在接收输入时结束，`Send` 返回 ctx 的错误，这一轮仍可能开始。所以调用方要传一个比这次调用活得久的 ctx，发出任务用的是跟 daemon 生命周期走的 ctx（本节“platform/asyncjobqueue”）。
- **两个新错误**（2026-11-21 评审后定，名字是草案，代码待实施）：`ErrNoRunningTurn` 表示这个 session 没有可以 steer 或中断的轮次，`Steer` 和 `Interrupt` 返回它；现在 `Steer` 用的是 `ErrInvalid`，`Interrupt` 返回 `nil`。`ErrTurnLimit` 表示达到全局并发上限；`ErrBusy` 只剩“这个 session 正在跑一轮”一个意思。biz 的中断和发出路径依赖这两个错误（9.3.22）。
- 代码已经合入 `main`（PR #38）。改了两处：Claude 把消息写给进程失败时补一个失败的 `turn.completed`，`Send` 返回 `nil`；Codex 的进程在确认这一轮之前退出时，先补 `turn.started` 再发 `turn.completed`。契约注释和 `agent.md` 写明了这条规则。
- **每次 `Send` 带设置**（代码待实施）。`Input` 带这一轮要用的模型、推理强度、服务档位，空表示沿用。`platform/agent` 发现和 session 现在的值不同就切换；哪一家有切不了的设置，由它自己用 `NativeRef` 重启进程。业务层不用关掉 session 再重开，也不用记 session 现在用的是什么。
- `Spec` 里已有的 `Model`、`ReasoningEffort` 保留，开 session 时用；`Spec` 不加服务档位，以 `Send` 带的为准（草案）。
- **服务档位**（第一批就做）：快速档和默认档。用户确认两家都有，底层提供能力，上层也要支持。`Models` 返回每个模型能选的档位（`ServiceTiers`），界面据此显示；对话的设置里存选中的档位 ID，空表示默认（9.3.20）。
- 两家怎么切换（依据见下面的“未验证”）：

  | 设置     | Claude Code                                   | Codex                         |
  | -------- | --------------------------------------------- | ----------------------------- |
  | 模型     | 控制请求 `set_model` 或 `apply_flag_settings` | `turn/start` 的 `model`       |
  | 推理强度 | `apply_flag_settings` 的 `effortLevel`        | `turn/start` 的 `effort`      |
  | 服务档位 | `apply_flag_settings` 的 `fastMode`           | `turn/start` 的 `serviceTier` |
  | 档位列表 | 模型信息里的 `supportsFastMode`               | 模型列表里的 `serviceTiers`   |

- **未验证**：上表来自 Codex 0.170.0 生成的 schema（`turn/start` 的三个参数写着“对这一轮和之后的轮次生效”，模型列表有 `serviceTiers`、`defaultServiceTier`）和 Claude Code 2.1.329 程序里的字符串（控制请求 `apply_flag_settings` 接受 `model`、`effortLevel`、`fastMode`），还没有在真实运行里试过。动手前先验证。
- **待定**：字段名 `service_tier`、“空表示默认，其余取模型给出的档位 ID”是草案；Claude 的快速档用哪个 ID（它只有一个开关）；从指定的值改回默认怎么表达（9.3.22 待定）。

内部结构：

```
platform/agent/agent.go          契约
platform/agent/agentimpl/
  manager.go                     实现 agent.Service：会话表、按 Provider 选 adapter、Models 和 Probe 的缓存
  delivery.go                    每个会话一个有界队列：合并、按顺序回调、背压、recover
  adapter/adapter.go             仅供各 adapter 和 manager 使用的内部契约
  claude/                        Claude Code：进程、stream-json 编解码、事件映射
  codex/                         Codex：app-server、JSON-RPC、事件映射
  scripted/                      脚本化 adapter（dev 构建），按场景文件回送本节的事件
```

```go
// agentimpl/adapter 中的内部契约。
type Emit func(*agent.Event)

type Adapter interface {
	Models(ctx context.Context) ([]agent.Model, error)
	Probe(ctx context.Context) (agent.Runtime, error)
	Open(ctx context.Context, spec *OpenSpec, emit Emit) (Conn, error)
}

type Conn interface {
	Send(ctx context.Context, in agent.Input) error
	Steer(ctx context.Context, in agent.Input) error
	Respond(ctx context.Context, interactionID string, r agent.Response) error
	SetPermissionMode(ctx context.Context, p agent.PermissionMode) error
	// Interrupt answers open questions with empty answers, then sends the protocol interrupt.
	Interrupt(ctx context.Context) error
	// Terminate signals the process group serving this session when an interrupt is ignored.
	Terminate(ctx context.Context, sig process.Signal) error
	Close(ctx context.Context) error
}
```

- adapter 在 platform 层，可以持有常驻状态，如 Codex 共用的 app-server。子进程都经 `platform/process` 启动，读写 stdio（9.3.9）。
- 阶段 12 的最小契约已替换为 `Manager`；2026-11-21 确认这个接口改叫 `Service`（9.8），代码改动待实施。下文的“manager”指 `agentimpl` 里的实现。组合根的 `provideAdapters()` 在 dev 构建中读 `daemon.json`，按 `dev.agent_provider` 组装 scripted adapter。
- **未验证**：Claude Code stream-json 的 `list_models` 控制请求返回哪些字段。如果不带每个模型的推理强度，Claude 的 adapter 给每个模型填 `--effort` 的固定取值（low、medium、high、xhigh、max）。

进程管理（2026-11-19 确认）：

- **Claude Code：每个会话一个常驻进程。** 一个进程同一时间只跑一轮，多轮在同一个进程里接着发，不用每轮重启。多个会话同时运行就是多个进程。
- **Codex：全局一个 app-server。** 所有 Codex 会话的线程都在这个进程里。app-server 崩溃时，adapter 重启它，各会话下次使用时用 `NativeRef` 恢复线程；正在运行的轮次按中断处理，回送 `turn.completed`（`interrupted`）。
- **数量和回收**照 chovy-multica 的默认值，可在 `daemon.json` 里调整：全局最多 30 个轮次同时运行（2026-11-21 由 20 改为 30），超过时 `Send` 返回 `ErrBusy`（要改成 `ErrTurnLimit`，见下文“两个新错误”）；空闲的 Claude 进程最多保留 4 个，超过时先回收最久没用的；跑过一轮的进程空闲 30 分钟后回收。被回收的会话再发消息时，用 `NativeRef` 恢复。第一期不做预先启动的备用进程。
- **编解码放在各自的 adapter 子包里**（2026-11-19 确认）：Claude 的 stream-json 帧解析、Codex 的 JSON-RPC 请求配对分别在 `agentimpl/claude`、`agentimpl/codex` 里，互不引用，不放进 infra。

找可执行文件（2026-11-19 确认，参照 chovy-multica 的 `internal/daemon/config.go`）：Electron 或 Launchpad 拉起的 daemon 拿不到用户终端里的 PATH，fnm、nvm 和 Claude 原生安装器（`-Ly5jbGF1ZGUvbG9jYWwv`）加的目录只有 shell 的配置文件知道。`Probe` 按顺序查找：

1. `daemon.json` 里指定的路径（`agents.claude.path`、`agents.codex.path`），用 `exec.LookPath` 检查。
2. daemon 自己的 PATH，用 `exec.LookPath` 查命令名。
3. 前两步都找不到时，经 `platform/process` 运行 `$SHELL -ilc <脚本>`，用 `command -v` 打印路径，并在 shell 退出前解析符号链接（fnm 的临时目录会随 shell 消失）。最多等 3 秒，超时后再给 2 秒强制结束。只认绝对路径，并且要从 daemon 这边再确认一次可执行。
4. 检查版本，低于最低版本时 `Runtime.Reason = unsupported_version`。结果由 manager 缓存；记下的路径失效（如 CLI 升级）时重新查找。

- **待核实**：claude 和 codex 执行 git、node 等命令时，是否需要把登录 shell 拿到的 PATH 传给子进程。实现前先看 chovy-multica 怎么设置子进程的环境变量。

向用户提问（2026-11-19 确认，2026-11-19 实测 Claude Code 2.1.319 和 codex-cli 0.170）：

- **用两家的原生提问，不做 MCP 工具。** 原生提问是 provider 发给 daemon 的请求，和授权请求一样一直等用户回答，不受工具调用超时限制。Codex app 也是这样做的。第一期 platform/agent 不开 MCP 服务。
- **Claude**：启动时加 `--permission-prompt-tool stdio`（Agent SDK 用的就是这个参数）。原生 `AskUserQuestion` 通过 `can_use_tool` 发来，adapter 回复 `allow`，在 `updatedInput` 里带上 `answers`（问题文本对应答案）。授权请求也走这个参数，不用 `--permission-prompts host`：用那个参数时 `AskUserQuestion` 不存在。`manual` 和 `bypassPermissions` 两档都实测能收到。
- **Codex**：启动 app-server 时加 `--enable default_mode_request_user_input`，`initialize` 声明 `experimentalApi`。原生提问以 `item/tool/requestUserInput` 发来，adapter 回复 `answers`（问题 ID 对应答案列表）。
- **提问走普通事件。** adapter 把两家的原生提问翻译成 `interaction.requested`（`question`），biz 写进 `interaction` 表（9.3.20），和授权请求同一条路。用户回答后 biz 调用 `Respond`，adapter 按各自格式回给 provider，这一轮接着跑。
- **不设超时。** 和授权请求一样，platform 不计时。daemon 重启后按 9.3.20 标记为 detached，用户仍可回答。
- **中断时**，adapter 先给还没回答的提问回空答案，再发协议内中断，和 Codex app 一致。
- **MCP elicitation 第一期拒绝。** 第三方 MCP 服务要用户填表单或确认链接时（如 Codex 的 `mcpServer/elicitation/request`），adapter 直接回 `decline`。
- **风险**：Codex 的开关状态是“开发中”，以后可能改名或默认开启；`Probe` 要检查它是否生效。两家都只实测了 70 秒后回答，几小时后再回答没有实测。Claude 的 `afkTimeoutMs` 由它自己的终端界面设置，推断宿主模式下不会自动超时，未验证。
- **以后的工具**：给 agent 开放 daemon 自己的工具（读取会话、任务等）时，再在 `agentimpl/` 内加 MCP 服务，由 biz 通过契约注册处理函数（类似 sink）。

脚本化 adapter 的场景文件（2026-11-19 确认）：

```json
{
  "version": 1,
  "runtime": { "available": true, "version": "scripted-1" },
  "models": [
    { "id": "m1", "name": "Scripted", "default": true, "reasoning_efforts": [{ "id": "low" }] }
  ],
  "start": { "native_ref": "scripted:s1" },
  "fork": { "native_ref": "scripted:f1" },
  "turns": [
    {
      "match": { "text_contains": "hello" },
      "steps": [
        { "emit": "turn.started", "turn_ref": "t1" },
        { "emit": "item.started", "item": { "item_id": "a1", "kind": "assistant_text" } },
        { "emit": "item.delta", "item_id": "a1", "field": "text", "text": "Hel" },
        { "wait_ms": 100 },
        {
          "emit": "interaction.requested",
          "interaction": { "id": "r1", "kind": "approval", "payload": { "tool": "Bash" } }
        },
        {
          "await_respond": "r1",
          "approved": [{ "emit": "item.completed", "item": { "item_id": "a1", "text": "Hello" } }],
          "declined": []
        },
        { "emit": "turn.completed", "status": "completed" }
      ]
    }
  ],
  "on_interrupt": [{ "emit": "turn.completed", "status": "interrupted" }]
}
```

- 事件名直接用契约里的常量，biz 收到的事件和真实 provider 相同。片段原样交给 manager，照常做 50 毫秒合并，合并和背压也能测到。
- 每次 `Send` 取下一个轮次，写了 `match` 就按输入匹配；没匹配上按 `protocol` 失败，不悄悄跳过。
- `await_respond` 一直等到对应的 `Respond`，按回应状态选择 `approved`、`declined`、`answered` 或 `cancelled` 分支，并发出 `interaction.resolved`。
- `fork` 可以写 `{"fail": "fork_failed"}` 或 `{"delay_ms": ...}` 测超时；任何一步可以写 `{"exit": {"reason": "transport"}}` 模拟进程崩溃。
- `wait_ms` 用注入的时钟，单元测试可以手动推进。文件放在 daemon home 下，由 `daemon.json` 的 `dev` 部分选择（D11）。

**组合根**

```go
// cmd/daemon/wire.go（示意）：wire 组装出两份清单，交给 app/server 和 app/bootstrap。
func provideRoutes(system *system.Handler /* , 各用例的 handler */) []server.Route
func provideUnits(
	store *storeimpl.Store, proc *processimpl.Manager,
	hub *streamimpl.Hub /* , 其他 platform、biz、app 模块 */, http *httpserverimpl.Server,
) []lifecycle.Unit // 顺序即启动顺序，http 在最后
```

`dev` 构建标签下另有 `devRoutes()`（反射服务）和按 `daemon.json` 注册脚本化实现的 `provideAdapters()`。`!dev` 构建只提供真实 adapter，反射路由为空。

**握手和退出**

- ready：`{"event":"ready","port":N,"version":"…","pid":N,"cert_sha256":"…","cert_pem":"…"}`。
- fatal：`{"event":"fatal","reason":"…","msg":"…"}`，`reason` 的取值：

  | reason           | 含义                                  | 退出码 |
  | ---------------- | ------------------------------------- | ------ |
  | `config_invalid` | 参数、环境变量或 `daemon.json` 不合法 | 2      |
  | `home_locked`    | 数据目录已被另一个 daemon 锁住        | 2      |
  | `listen_failed`  | 端口监听失败                          | 1      |
| `home_unavailable` | home 目录无法创建或写入 | 1 |
| `tls_unavailable` | 证书无法加载或生成 | 1 |
| `backup_failed` | 迁移前备份失败 | 1 |
| `startup_timeout` | Starting 超出内部预算 | 1 |
| `process_supervisor_unavailable` | 子进程的看护进程无法启动 | 1 |
| `db_newer_than_app` | 库的版本比代码新（应用降级） | 3 |
| `db_corrupted` | 数据库损坏 | 3 |
| `migration_failed` | 迁移执行失败（会重复失败，不要重启） | 3 |
| `runtime_unrecoverable` | 运行中出现不可恢复的错误 | 1 |

- 正常退出（stdin EOF、SIGTERM、`ErrStop`）不写 fatal，退出码 0；退出预算用完时记错误日志，仍以原本的退出码退出。

**`daemon.json`（示意）**

```json
{
  "log_level": "info",
  "log": { "max_size_mb": 10, "max_files": 5 },
  "agents": {
    "max_running_turns": 30,
    "max_idle_processes": 4,
    "idle_timeout_minutes": 30,
    "claude": { "path": "~/.local/bin/claude" },
    "codex": { "path": "/opt/homebrew/bin/codex" }
  },
  "dev": { "agent_provider": "scripted", "scenario": "scenarios/basic.json" }
}
```

`dev` 部分只在 `dev` 构建下生效，正式版遇到时忽略并记一条警告。`agents` 部分可选，指定 claude 和 codex 的可执行文件路径，不写时自动查找（9.3.16 的“找可执行文件”）。

**日志**：JSON Lines，每行至少有 `time`、`level`、`msg`、`module`；在请求或执行里时带 `trace_id`、`span_id`；按大小轮转。token、证书私钥不能出现在日志里。

**构建**

| 命令                                       | channel   | 构建标签 | 用途                        |
| ------------------------------------------ | --------- | -------- | --------------------------- |
| `make build-daemon`（`pnpm build:daemon`） | `dev`     | `dev`    | 开发、`dev:daemon`、测试    |
| `make build-daemon-release`                | `release` | 无       | 打包进安装包（`dist` 使用） |

**batonlab 接口（`proto/batonai/lab/v1/lab.proto`，示意）**

```proto
service LabService {
  rpc CreateInstance(CreateInstanceRequest) returns (CreateInstanceResponse);   // 可选 id、daemon 路径、快照、租约、是否由 Electron 接收原生能力指令
  rpc WaitReady(WaitReadyRequest) returns (WaitReadyResponse);                  // 返回连接信息，或 fatal 原因
  rpc GetInstance(GetInstanceRequest) returns (GetInstanceResponse);
  rpc ListInstances(ListInstancesRequest) returns (ListInstancesResponse);
  rpc RenewLease(RenewLeaseRequest) returns (RenewLeaseResponse);
  rpc StopInstance(StopInstanceRequest) returns (StopInstanceResponse);         // keep 选项
  rpc DeleteInstance(DeleteInstanceRequest) returns (DeleteInstanceResponse);
  rpc TailLogs(TailLogsRequest) returns (stream TailLogsResponse);                       // 按 trace ID、级别、时间过滤，可跟随
  rpc QueryDatabase(QueryDatabaseRequest) returns (QueryDatabaseResponse);      // 只读
  rpc ListEvidence(ListEvidenceRequest) returns (ListEvidenceResponse);
  rpc ReadEvidence(ReadEvidenceRequest) returns (stream ReadEvidenceResponse);
  rpc SaveSnapshot(SaveSnapshotRequest) returns (SaveSnapshotResponse);
  rpc CollectGarbage(CollectGarbageRequest) returns (CollectGarbageResponse);
}
```

**batonctl**

| 命令                                                                                                | 作用                                        |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `up [--id] [--from] [--lease] [--port] [--home] [--electron-native]`                                | 创建实例并等待 ready，输出连接信息          |
| `down <id> [--keep]`、`status [<id>]`、`renew <id>`、`gc`                                           | 生命周期                                    |
| `methods <id>`、`call <id> <Service/Method> --json …`                                               | 列出接口（反射服务）、调用接口，直连 daemon |
| `watch <id> <topic>…`                                                                               | 用专用 Origin 和票据订阅推送，按行输出      |
| `logs <id> [--trace] [--level] [--follow]`、`db <id> "select …"`                                    | 经 batonlab 查日志、只读查库                |
| `evidence <id> ls`、`evidence <id> cat <文件>`、`evidence <id> save <目录>`、`snapshot <id> <文件>` | 获取证据文件和快照                          |

- 输出一律是 JSON（流式输出为 JSON Lines），错误写 stderr 并以 JSON 描述。`call` 拿到的是 daemon 的返回体，`code` 非 `0` 时的输出和退出码见 3.3“devtools”。
- 退出码：`0` 成功；`1` 操作失败（含 daemon 返回错误、实例 fatal）；`2` 用法错误；`3` 连不上 batonlab 或实例不存在。
- 连不上 batonlab 时自动以 detached 方式拉起它。

**主进程（Electron）的配套改动**

- `DesktopEnvironmentService` 去掉 daemon 的 `tlsDir` 和 `logPath`。
- `ChildProcessManager`：不再传 `--tls-dir`；不再把 stderr 写进 `daemon.log`，只在内存里保留最近的若干行，用于启动失败时的提示；启动 daemon 时删掉 `BATONAI_HOME`；解析 fatal 行，按 `reason` 显示提示，退出码 `3` 时不自动重启；ready 超时改为 30 秒、退出超时改为 10 秒（引用同一处定义的常量）。
- attach 模式：从三个环境变量（URL、TOKEN、TLS_DIR）改为一个 `BATONAI_DAEMON_ENDPOINT`，指向 `endpoint.json`。

#### 9.3.17 设计参考

讨论时读过源码的开源方案（2026-11-19，克隆在 `/tmp/oss-research/`，结论以本节为准）：

| 方案                                                      | 借鉴了什么                                                                                                                        | 没有照搬什么                                                              |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Grafana（`400a350`）                                      | `pkg/services/<x>` + `<x>impl/` 的契约和实现拆分；业务按功能平铺、基础设施单独成组；wire 没有多重绑定时，在组合根显式列出后台服务 | 中央的 `pkg/api`（正在拆散）；构造函数里执行迁移                          |
| go-kratos/kratos-layout（`59ad406`）、kratos（`dd0fb7d`） | biz 的命名；service（handler）和 biz 之间没有其他层；server 注册路由；DTO / DO / PO 各归一层                                      | data 层实现 biz 定义的接口（方向相反）；biz 引用 proto 的错误枚举         |
| grafana/dskit（`a947466`）                                | Starting → Running → Stopping 状态机；失败的模块不调用自己的停止逻辑，已完成的按反序停止                                          | `StoppingFn` 不带 ctx；Running 返回 nil 视为正常结束；依赖很重            |
| uber-go/fx（`d5da5b0`）                                   | 启动失败只回滚已成功的部分；超时后不再等待卡住的组件                                                                              | 运行时反射组装（会替代 wire 和可阅读的 `wire_gen.go`）；没有 Running 阶段 |
| oklog/run + Prometheus、Kubernetes apiserver              | 任一组件退出就整体退出（fail-fast）；退出时先进入“正在停止”状态再关连接；资源在请求排空后释放；分阶段时限                         | 没有超时（oklog/run）；用已取消的 ctx 调用 Shutdown（Prometheus）         |
| thejerf/suture                                            | —                                                                                                                                 | 在 daemon 内部监督重启；重启策略交给 Electron                             |
| Tailscale（`87edd6b`）                                    | 用监控进程托管子进程、管道断开时结束进程组（macOS 没有 Pdeathsig）；把“请 GUI 做事”表达成状态；慢消费者明确发信号                 | —                                                                         |
| Moby（`a976289`）、Nomad                                  | 每个领域一个路由包；退出超时后强制结束；以后支持 Windows 时可参考它们用 `KILL_ON_JOB_CLOSE` 的 Job Object 托管子进程              | pidfile 只判断 pid 是否存活（有 PID 复用风险）                            |
| Syncthing、Centrifuge、Watermill                          | 事件层只认识通用信封和不透明载荷，类型化放在上层；带序号和 epoch 的续传                                                           | —                                                                         |
| bytebase、opentdf                                         | 一个领域一个 Connect service                                                                                                      | —                                                                         |
| sqlite-vec Go 绑定（`b64d0e5`）                           | 确认只支持 cgo 和 ncruces，不支持 modernc                                                                                         | —                                                                         |

#### 9.3.18 现有骨架（迁移前）

这里保留迁移前的骨架和迁移对照。迁移步骤见第 10 节阶段 12。

**命令行接口**

| 项目     | 现在                                                                                                                                                                                       | 迁移后                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| 参数     | `--listen`（默认 `127.0.0.1:0`）、`--allowed-origin`（可以写多个）、`--tls-dir`（证书目录，必填，见 4.5）、`--log-level`（默认 `info`）、`--exit-on-stdin-eof`（默认 `true`）、`--version` | 去掉 `--tls-dir`（改为 `<home>/tls`）；`--log-level` 可由 `daemon.json` 设置    |
| 环境变量 | `BATONAI_DAEMON_TOKEN`：必填，为空时直接退出                                                                                                                                               | 不变；另外识别 `BATONAI_HOME`                                                   |
| stdout   | **只输出握手信息**，每条一行 JSON。目前只有 `{"event":"ready","port":N,"version":"...","pid":N,"certSha256":"...","certPem":"..."}`                                                        | 增加非正常退出前的 `{"event":"fatal","reason":"...","errmsg":"..."}`            |
| stdin    | 读到 EOF 就退出。预留：以后需要时，主进程可以发一行 JSON 通知（见 4.7）                                                                                                                    | 不变                                                                            |
| stderr   | 日志，用 `log/slog` 输出 JSON，主进程把它写入 `app.getPath('logs')/daemon.log`                                                                                                             | daemon 自己写 `<home>/logs/`；stderr 只保留日志初始化之前的错误，主进程不再转存 |
| 退出码   | `0` 正常退出；`1` 运行时错误；`2` 配置错误（比如缺 token、参数不对）                                                                                                                       | 增加 `3`：不要重启（原因见 fatal 行）                                           |
| 退出流程 | 收到 stdin EOF、SIGTERM 或 SIGINT 后，调用 `http.Server.Shutdown`（最多等 3 秒），再执行 wire 合并的清理函数，最后退出                                                                     | 按 9.3.8 的生命周期：反序 Stopping，总预算小于 10 秒，最后 wire cleanup         |

`--listen` 如果不是回环地址，daemon 拒绝启动，退出码为 2。这样从配置上就杜绝了对外暴露端口。

**第一版的模块**（`daemon/internal/`，迁移去向见 9.3.2 和阶段 12）

| 模块         | 是否拆分契约和实现     | 职责                                                                                                                     | 迁移到                                                                            |
| ------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `config`     | 不拆                   | 解析参数和环境变量，得到 `Config`                                                                                        | `infra/config`                                                                    |
| `auth`       | 拆：`auth.Middleware`  | 校验 token（固定耗时比较）和 Host 头，以 HTTP 中间件的形式提供                                                           | `infra/`                                                                          |
| `info`       | 拆：`info.Service`     | 返回版本、进程号、启动时间                                                                                               | `infra/`                                                                          |
| `tlscert`    | 拆：`tlscert.Store`    | 加载或生成长期证书，计算指纹（见 4.5）                                                                                   | `infra/`                                                                          |
| `ticket`     | 拆：`ticket.Service`   | 签发和核销 WebSocket 一次性票据（见 4.4）                                                                                | `platform/`                                                                       |
| `stream`     | 拆：`stream.Hub`       | WebSocket 连接管理：区分渲染进程和主进程连接、订阅、序号、续传缓冲、心跳、背压、合并；业务模块通过 `stream.Hub` 发布事件 | `platform/`，载荷改为不透明，native 的类型移出                                    |
| `native`     | 拆：`native.Requester` | 业务模块请求原生能力（发通知、设角标）的接口，内部通过 `stream.Hub` 发给主进程连接，并记录执行结果                       | `platform/`，拥有自己的请求类型                                                   |
| `rpc`        | 不拆                   | Connect 处理层：实现 `DaemonService`，在 proto 类型和领域类型之间转换                                                    | `handler.go` → `app/system/`；`stream.go` → `app/ws/`                             |
| `httpserver` | 不拆                   | 组装路由（Connect 路径和 `/stream`）、CORS、中间件、TLS 配置，构造 `http.Server`，**不在构造时监听端口**                 | 路由、CORS、中间件 → `app/server/`；监听和 `http.Server` → `platform/httpserver/` |

**`http.Server` 设置**：`ReadHeaderTimeout` 5 秒、`IdleTimeout` 60 秒、`WriteTimeout` 为 0（不设）。设了 `WriteTimeout` 会把长连接掐断；普通调用的超时由 Connect 的截止时间控制。TLS 同时协商 `h2` 和 `http/1.1`。迁移后不变。

`cmd/daemon/main.go` 现在的流程：解析配置 → 调用 wire 生成的 `initApp` → 加载证书 → 监听端口 → 输出就绪信息 → 等待退出信号 → 关闭服务（先关闭所有 WebSocket，再 `Shutdown`）→ 执行清理。迁移后改为：解析配置、读取 `daemon.json` → `initApp` → `app/bootstrap` 执行 Starting（最后一项监听端口）→ 启动 Running → 写 ready → 等待退出信号或不可恢复错误 → 反序 Stopping → wire cleanup → 按原因写 fatal 并以对应退出码退出。

#### 9.3.19 side 对话（2026-11-19 确认）

> 2026-11-21：本节按 9.3.21、9.8 对齐了用词和错误的写法，去掉了请求 ID 幂等，排队消息改为提交（`submission`）。机制没有变。side 放在会话迁移的第二批（9.3.22）。

**是什么**：side 是从主会话分出的旁支对话。用户在 side 里提问，side 继承主会话的全部上下文，但不影响主会话。主会话正在运行一轮时也能开 side。

**总体做法**：Claude Code 和 Codex 的 side 都用 fork 实现，默认持久保存，重启后可以继续。Codex 的做法对齐 Codex app（ChatGPT.app 26.1111.21308）。Codex 不用 `thread/sample`，因为它不能保存、不能用工具、每次调用相互独立。Codex 也不 fork 到上一个已完成的轮次，因为这样做需要 daemon 自己补上当前这一轮，复杂度高，效果也没有验证。

**Codex**

1. 主线程用 `thread/start` 创建时带 `historyMode: "paginated"`。只有这样创建的线程才能挂持久 side；没带这个参数的旧线程只能开临时 side（`ephemeral: true`），app-server 重启后无法恢复。第一期所有线程都由 daemon 创建，不接入外部旧线程，所以没有临时 side。
2. 开 side 调用 `thread/fork`：`attachToSource: true`（持久，挂在主线程下）、`excludeTurns: true`（返回结果不带继承的历史，界面显示空对话，模型仍拿到完整上下文）、不传 `lastTurnId`（从主线程当前状态 fork，正在运行的一轮也带进来）。模型和推理强度跟主线程一致。
3. side 规则追加在主线程原有的 `developerInstructions` 后面（见下文“side 规则”）。
4. app-server 重启后用 `thread/resume` 恢复 side，在 side 里提问用 `turn/start`。Codex 自己也记录挂载关系（`thread/list` 带 `attachedToThreadId` 能列出），但 daemon 列出 side 只查自己的数据库：fork 成功、写回失败时留下的原生线程也会挂在主线程下，不能当成 side 显示。

**Claude Code**

1. 另起一个进程，用 `--resume <主会话> --fork-session --session-id <新 ID>` 启动。新 ID 由 Claude 的 adapter 用 `idgen.Generator` 预先生成。fork 出的会话自己写盘，可以持久保存。
2. **fork 在第一条消息时才真正发生**（2026-11-19 实测）。进程启动后、收到第一条消息前，不写新会话文件，也没有任何输出。收到第一条消息后才输出带新会话 ID 的 `system/init`，并写出新文件。这个差异由 Claude 的 adapter 处理（9.3.16），biz 看到的创建流程和 Codex 相同，见下文“创建流程”第 6 条。
3. 主会话每产生一个工具调用和结果都会立即写进会话文件，所以 side 能看到主会话这一轮已经完成的部分。
4. side 规则放在 `--append-system-prompt` 还是第一条消息里，待实现时测缓存命中后再定。

**side 规则**（两边相同，照 Codex app 写）

- 继承的历史只作参考，不接着执行里面的任务。
- MCP 调用都算作发生在主会话。
- side 里不能用子 agent，不能再开 side。
- 可以读文件、做搜索。用户在 side 里没有明确要求时，不改文件、git 和配置。
- 以后支持临时 side 时再加一句：这里不能设定时任务。

**比 Codex app 多做的一处**：主会话这一轮还在运行时，daemon 在 side 规则后面加一段说明：主会话仍在运行，没有结果的工具调用仍在执行，并没有被中断。主会话是否在运行由 daemon 按 turn 状态判断，不让模型从历史里推断。Codex fork 进行中的一轮时，会把正在执行的工具调用写成“被中断”，不加这段说明，side 的模型会误以为主会话停了。

**界面入口**：`/side` 命令；选中文字后“在 side 里问”；把排队中的消息改发到 side。

**分层**（2026-11-19 确认）：side 的代码分两层，platform 只管怎么和底层打交道，业务含义都在 biz。

- **`platform/agent`**：对接 Claude Code 和 Codex，提供中性能力 `Fork` 和恢复会话（契约见 9.3.16）。`Fork` 与 `Start` 的形式相同（9.3.6）：调用方传入自己的 sink，platform 立即返回会话 ID，新会话的 `NativeRef` 通过 `session.updated` 回送，失败和超时通过 `session.failed` 回送。两家 fork 时机的差异由各自的 adapter 处理，契约不出现“side”的概念，指令文本由调用方传入。列出挂在某会话下的会话不放进契约，daemon 只查自己的数据库（见 Codex 第 4 条）。
- **`platform/store/agentconversation/`**：会话、轮次、消息、提交（`submission`）等表的 SQL、sqlc 生成的查询和行结构，迁移放在 `platform/store/migrations/`。只执行读写，不做判断。
- **`biz/agentconversation`**：会话、轮次、消息和提交属于同一个 biz 模块，所以事务一能同时写会话和提交，`source_conversation_id` 可以用外键（9.3.4 只禁止跨模块外键）。它决定一个会话是不是 side，生成 side 规则和边界说明，按轮次状态判断主会话是否在运行，写入来源标识；开启事务，实现 `Fork` 的 sink，把行结构转换成业务类型。授权记录（9.3.7）如果放在别的模块，只按 ID 引用 side，不加外键。

**创建流程**（biz 负责，fork 出的会话相同）

1. **事务一**：检查来源会话是 `ready`、有 `native_ref`、`kind` 不是 side（side 既不能开 side，也不能被 fork）；写入一条 `create_status = creating` 的会话，记下 `source_conversation_id`。排队中的提交改发到 side 时，只在这条提交上记下 `reserved_for_conversation_id`（预留给这个 side），不移出主会话的队列；主会话出队时跳过它。提交后通知。
2. **发起 fork**：事务提交后，biz 读取主会话最新一轮的 ID 和运行状态，据此生成 side 指令，紧接着调用 `platform/agent` 的 `Fork`，传入来源的 `native_ref`、side 指令和这次创建专用的 sink（9.3.10 规定事务内不调用外部能力）。platform 返回句柄，请求随即结束，客户端拿到 `creating` 状态的会话。 `Fork` 返回的 session ID 随即存进这个会话的 `session_id`；之后的发出任务直接用它，不再 `Start`，否则同一个 fork 会有两个 session。
3. **sink 回调里的事务二**：收到 `session.updated` 时写回 `native_ref`、第 2 步读到的 `source_turn_id` 和生成的 `side_instructions`，`create_status` 改为 `ready`，预留的提交移到 side，同一个事务里按 9.3.22 给它开一轮（提交标成 `attached`），提交后放一个发出任务，作为 side 的第一轮发出（回调里不直接调 `Send`，见 9.3.22“发出消息的路径”）；之后再收到 `session.updated` 只覆盖 `native_ref`。收到 `session.failed` 时改为 `failed`，写入 `create_error_code` 和 `create_error_msg`，预留的提交退回主会话的队列（清掉 `reserved_for_conversation_id`）。回调用 platform 的生命周期 ctx，不受客户端断开影响。提交后通知。
4. **创建期间删除**：事务二更新到 0 行，说明会话或来源会话在创建中被删除。这个分支记一条带 `reason = conversation_deleted_during_create` 的日志，fork 出的原生会话留给 provider，不再写库。
5. **创建期间不暂停主会话**（2026-11-19 确认）：主会话的新一轮照常开始。biz 在调用 `Fork` 前才读轮次状态，尽量缩短检查和 fork 之间的间隔，但仍可能出现两种偏差，都接受：主会话在这期间结束，side 多出一句“仍在运行”的说明；主会话在这期间开始新的一轮，side 看到这一轮的工具调用被写成中断却没有说明，`source_turn_id` 也比实际 fork 点早一轮。Claude Code 实际在第一次提问时才 fork，说明和实际 fork 时的状态偏差可能更大。
6. **Claude Code 不走单独的分支**（2026-11-19 确认）：fork 时机的差异由 Claude 的 adapter 处理（9.3.16）。adapter 在 `Fork` 时立即回送 `session.updated`，引用里记着 fork 来源和预先生成的新 ID，所以 side 几乎立即可用；没有第一条消息的 `/side` 也一样。第一次 `Send` 时，adapter 才带上 `--fork-session --session-id` 启动进程完成 fork，收到 `system/init` 后再回送一次 `session.updated`，引用更新为新会话本身。daemon 在 fork 完成前重启，adapter 用引用里记的信息继续 fork；新会话已存在时（`Session ID … is already in use`），adapter 改为恢复这个会话。
7. **不做幂等**（2026-11-20，4.3）：创建请求不带客户端的请求 ID，重复调用就是再创建一个 side 或 fork。`failed` 的会话由用户重新创建。
8. **重启**：daemon 重启后，biz 在 Starter 里把仍是 `creating` 的会话改为 `failed`，`create_error_code` 记“因重启中断”的业务状态码（`201` 段，编号随模块登记），并退回它预留的提交（与 9.3.6 处理运行中记录的方式相同）。

**来源标识**：每个 side 和 fork 出的会话都绑定一个来源会话 ID（`source_conversation_id`），创建时写入，之后不再改变。唯一的例外是来源会话被删除时，fork 出的会话把它置空（side 会随来源会话一起删除）。它是 daemon 自己的会话 ID，不用 provider 的原生关系（如 Codex 的 `attachedToThreadId`）代替。上层都要用到它：

- biz 用它找到主会话，判断主会话是否在运行，列出主会话下的 side。
- 会话的 Connect 接口和推送事件都带上这个字段，side 列表按主会话 ID 查询。
- 前端用它把 side 显示在所属主会话旁边，从 side 跳回主会话，普通会话列表也靠它和 `kind` 排除 side。

**存储字段**（完整的表结构见 9.3.20）

会话表：

| 字段                     | 作用                                                                                                                         | 用于       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `kind`                   | 取值 `main`、`fork`、`side`；普通会话列表不显示 side                                                                         | fork、side |
| `source_conversation_id` | 来源会话 ID，外键；见上文“来源标识”                                                                                          | fork、side |
| `source_turn_id`         | 从哪一轮 fork；side 不传 `lastTurnId`，记调用 `Fork` 前读到的主会话最新一轮，可能比实际 fork 点早一轮（创建流程第 5 条）     | fork、side |
| `native_ref`             | 原生会话的不透明引用，由 platform 通过 `session.updated` 回送，biz 只存、原样传回，不解析（9.3.16）；fork 后换成新会话的引用 | 全部       |
| `create_status`          | `creating`、`ready`、`failed`；只有 `ready` 的会话能提问（普通会话创建即为 `ready`）                                         | 全部       |
| `create_error_code`      | 创建失败的业务状态码（3.2），整数：fork 失败、超时来自 `platform/agent`（`202` 段），因重启中断由本模块定义（`201` 段）      | fork、side |
| `create_error_msg`       | 创建失败时的完整错误链，`failed` 时写入                                                                                      | fork、side |
| `side_instructions`      | 生成好的 side 规则和边界说明的最终文本，fork 成功时写入；Claude 每次 resume 都要原样传入（缓存影响待测）                     | side       |

- 索引 `(source_conversation_id, kind)`，用于列出某个会话下的 side。
- 模型、推理强度和权限模式是普通会话本来就有的字段，fork 时从来源会话复制。
- 轮次表加 `native_turn_ref`，存 `turn.completed` 回送的不透明 `TurnRef`，fork 到指定轮次时原样传回（9.3.16、9.3.20）。轮次的运行状态普通会话本来就要存，daemon 靠它决定是否加“主会话仍在运行”的说明。
- 第一期不建 `ephemeral` 字段：没有临时 side（见 Codex 第 1 条）。以后接入外部旧线程时再加，并规定临时 side 在 app-server 重启后的状态。
- 提交表（`submission`，9.3.20）加 `reserved_for_conversation_id`，记录预留给哪个创建中的 side（见创建流程第 1、3 条）。预留不是一个状态：提交的状态保持 `queued`，这一列不为空就表示已预留。
- 消息表不加字段。side 用 `excludeTurns`，不复制消息；fork 把边界之前的消息复制给新会话，来源会话删除后仍能查看。

- **删除主会话**（2026-11-19 确认）：side 跟着删除，fork 出的会话保留并把 `source_conversation_id` 置空。
- **选中文字**（2026-11-19 确认）：选中文字是 side 第一条消息的附件，按普通消息附件存储。side 的创建流程、`platform/agent` 和 `platform/store` 都不单独处理它，不建专门的字段。

**数据存在哪里**

| 数据                                 | 位置                                                                                     | 谁写入                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------- |
| 会话、轮次、消息，来源标识和创建状态 | daemon 的 SQLite，`~/.baton/data/`（dev 为 `~/.baton-dev/data/`，9.3.11）                | daemon（`platform/store`） |
| Claude Code 的原生会话               | `~/.claude/projects/<编码后的 cwd>/<会话 ID>.jsonl`                                      | Claude Code                |
| Codex 的原生线程内容                 | `~/.codex/sessions/<年>/<月>/<日>/rollout-*.jsonl`                                       | Codex app-server           |
| Codex 的线程索引和挂载关系           | `~/.codex/state_5.sqlite` 的 `threads` 表（`history_mode`、`attached_thread_parent_id`） | Codex app-server           |

- 模型拿到的上下文以原生会话为准；daemon 的消息表是界面显示用的副本，不回写给 provider。
- daemon 只保存原生会话 ID，不读写 `~/.claude`、`~/.codex` 下的文件；原生会话的格式和位置属于 provider 的内部实现，可能随版本变化。
- Codex 的文件名和表名来自 2026-11-19 本机的 codex-cli，只作排查参考，代码不依赖。

**需要注意的点**

1. **来源标识只在创建时写入。** 之后任何操作都不修改它（主会话删除时 fork 出的会话置空除外）；side 列表、跳回主会话都只用它，不用 provider 的挂载关系。
2. **side 不能再开 side，也不能被 fork**（2026-11-19 确认）。开 side 和 fork 时，biz 都检查来源会话的 `kind`，是 side 就拒绝，返回业务状态码（`201` 段，3.2）。所以 fork 出的会话的来源一定是 `main` 或 `fork`。
3. **创建中的会话不能提问。** 只有 `create_status = ready` 才接受 `turn/start` 这类请求，避免在原生会话还不存在时发送输入。Claude Code 的 side 在 `Fork` 后很快就是 `ready`，原生会话在第一次提问时才真正创建（创建流程第 6 条）。
4. **“主会话仍在运行”的说明只描述 fork 那一刻。** 文字写成“创建这个 side 时，主会话正在运行……”，带上时间点，不写成现在时。`side_instructions` 在调用 `Fork` 前生成，之后不再改；主会话之后结束了，side 也不会更新这段话，避免改动指令导致缓存失效。判断依据是调用 `Fork` 前读到的轮次状态，允许的偏差见创建流程第 5 条。
5. **side 用主会话的权限模式**（2026-11-19 确认）。fork 时从主会话复制，不另设只读模式。side 规则里“不改文件、git 和配置”只是提示词约束，模型仍可能改文件，这一点接受。
6. **side 里的授权请求属于 side。** 9.3.7 的交互记录（`interaction`，9.3.20）挂在 side 的会话 ID 上，在 side 里展示和回答；side 规则里的“MCP 调用算作发生在主会话”只是告诉模型共享的外部状态，不改变授权记录的归属。
7. **Codex 的 fork 必须发给持有主线程的那个 app-server。** app-server 进程由 `platform/agent` 持有；app-server 重启后先 `thread/resume` 主线程再 fork。这次恢复只为发起 fork，platform 不把主线程的输出转给任何 sink；主会话之后的执行仍由 biz 用新的 `Start` 和它自己的 sink 发起。
8. **Claude Code 的 fork 会读取主会话正在写入的文件。** 读到半行或缺少工具结果时会怎样尚未验证（见“未验证”）。fork 的失败和超时都通过 sink 落到 `failed` 并写明原因，不会卡在 `creating`。
9. **Claude Code 每次 resume 都要传 `side_instructions`。** `platform/agent` 的启动参数接收指令文本，biz 每次原样传入数据库里的值，不重新生成。
10. **验证用脚本化 provider。** 9.7 的隔离实例验证 agent 链路时用脚本化的 agent provider，所以它也要实现 `Fork` 和恢复会话，能按场景文件返回 fork 成功、失败和超时。用真实 provider 验证时不隔离它的数据目录（2026-11-19 确认）：沿用用户自己的 `~/.claude`、`~/.codex` 和登录状态，验证产生的会话会留在用户的 provider 历史里。这是 9.3.11“本地文件只放在 home 下”的例外，那条规定管的是 daemon 自己的文件，provider 的文件不归 daemon 管。
11. **删除 side 不删原生会话**（2026-11-19 确认）。daemon 只删自己的记录，不调用 Codex 的归档接口，原生会话文件留给 provider 管理。
12. **ID 和时间由注入的 `idgen.Generator`、`clock.Clock` 生成。** 包括会话 ID 和创建时间，测试可以固定结果。
13. **推送和接口。** 创建、状态变化都在提交后通知；proto 的会话消息带上 `kind`、`source_conversation_id`、`create_status`，转换只在 app 层。

**实测结果**（2026-11-19，codex-cli 和 Claude Code 当前版本）

| 场景                                   | 缓存命中率 |
| -------------------------------------- | ---------- |
| Codex 主线程运行中 fork，side 第一轮   | 30%–39%    |
| Codex 同一 side 的第二轮               | 99%        |
| Codex app-server 重启后 resume side    | 82%        |
| Claude Code 主会话运行中 fork，第一轮  | 100%       |
| Claude Code fork 出的会话重启后 resume | 100%       |

Claude Code fork 的时机（2026-11-19，Claude Code 2.1.319，`--input-format stream-json`）：

| 场景                                                        | 结果                                                              |
| ----------------------------------------------------------- | ----------------------------------------------------------------- |
| `--resume <主会话> --fork-session` 启动后，不发消息等 12 秒 | 没有新会话文件，stdout 没有输出                                   |
| 发出第一条消息后                                            | 输出 `system/init`，带新会话 ID；写出新文件；能答出主会话里的内容 |
| 加 `--session-id <UUID>`（UUIDv4 和 UUIDv7 都试过）         | 新会话使用这个 ID；同样要等第一条消息才写文件                     |
| `--session-id` 用已经存在的 ID                              | 报错 `Session ID … is already in use`，不启动                     |
| fork 前后的主会话文件                                       | 行数不变，fork 不改主会话                                         |

Codex 主线程运行中开 side 时，第一轮只有系统提示词命中缓存，前面已结束的轮次也没有命中。这个代价和 Codex app 相同，接受。

**未验证**

- Claude Code fork 的那一刻主会话恰好有工具调用还没出结果，side 看到什么。
- Claude Code 的 side 规则放在哪里对缓存命中的影响。
- Codex 主线程空闲时 fork，side 规则放在 `developerInstructions` 里的命中率。
- Codex fork 时传模型和推理强度的具体参数名。
- Claude Code 的 `--resume-session-at` 和 `--fork-session` 能否一起用（fork 到指定轮次时需要，见 9.3.20）。

**待定**

- 预留的提交在主会话的队列里怎么显示、算不算进 100 条的上限，预留和移走时两边的队列版本号怎么变（9.3.20 的待定）。side 在第二批，做的时候定。

#### 9.3.20 会话存储（2026-11-19 确认）

> 2026-11-21：本节已按后来的决定对齐（4.3 不做幂等、3.1 和 3.2 的业务状态码、9.3.21 的提交和事件外壳、9.8 的词）。存储的主体没有变：表的划分、事件表和 `seq`、每次回调一个事务、外键、fork 复制历史、删除规则。改了什么见本节末尾“2026-11-21 的改动”。
>
> 2026-11-21（9.3.24）：表拆到两个模块。`session`（原对话行的通用部分）、`turn`、`message`、`message_file`、`event`、`interaction` 归 `platform/agentrun`，`conversation`（种类、标题、置顶、归档、队列、列表）、`submission`、`conversation_list_counter` 归 `biz/agentconversation`；对话行的 `session_id` 改叫 `handle`，`side_instructions` 改成 session 的 `instructions`。下文写“biz 写入”“会话行上”的地方，按 9.3.24 的表换成对应的模块。行为和规则不变。

参考 chovy-multica 的本地对话存储（`server/internal/localconversation`，2026-11-19 的 main）。表的划分沿用它，写法按我们的分层和单写连接调整。表都属于 `biz/agentconversation`，SQL 和 sqlc 生成的代码放在 `platform/store/agentconversation/`，迁移放在 `platform/store/migrations/`。

| 表                          | 存什么                                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| `conversation`              | 会话：类型、来源、provider、原生会话引用、agent session、运行设置、创建状态、side 规则、队列、摘要、序号 |
| `turn`                      | 一轮：运行状态、原生轮次引用、错误、token 用量                                                           |
| `message`                   | 用户和 agent 的文字消息：角色、文本，带的文件通过关联表引用                                              |
| `event`                     | 会话的输出日志，按会话内的 `seq` 排序，是增量拉取的游标；条目只存在这里                                  |
| `message_file`              | 消息带了哪些文件、顺序；文件本身在 `platform/filestore` 的 `file` 表（9.3.23）                           |
| `interaction`               | 9.3.7 的交互记录：授权和提问                                                                             |
| `submission`                | 用户的一次提交：排队中、已进入轮次或被移除（9.3.21“提交消息”）                                           |
| `conversation_list_counter` | 列表序号的计数器，只有一行                                                                               |

```sql
CREATE TABLE conversation (
  id                     TEXT PRIMARY KEY,
  kind                   TEXT NOT NULL CHECK (kind IN ('main','fork','side')),
  source_conversation_id TEXT REFERENCES conversation(id),   -- 删除时由 biz 处理，见下文
  source_turn_id         TEXT,
  provider               TEXT NOT NULL,                       -- claude | codex | scripted
  native_ref             TEXT,                                -- 不透明的原生会话引用，由 platform 定义（9.3.16）
  session_id             TEXT,                                -- platform/agent 发的 session ID；daemon 启动时清空（9.3.22）
  cwd                    TEXT NOT NULL,
  model                  TEXT,
  reasoning_effort       TEXT,
  service_tier           TEXT,                                -- 服务档位的 ID；空表示默认（9.3.16）
  permission_mode        TEXT NOT NULL,
  title                  TEXT NOT NULL DEFAULT '',
  pinned                 INTEGER NOT NULL DEFAULT 0,
  archived               INTEGER NOT NULL DEFAULT 0,
  create_status          TEXT NOT NULL CHECK (create_status IN ('creating','ready','failed')),
  create_error_code      INTEGER,                             -- 业务状态码（3.2）
  create_error_msg       TEXT,
  side_instructions      TEXT,
  active_turn_id         TEXT,                                -- 正在运行的轮次，同时最多一轮；不加外键，避免循环引用
  last_seq               INTEGER NOT NULL DEFAULT 0,          -- 最后一个事件的 seq
  queue_revision         INTEGER NOT NULL DEFAULT 0,          -- 队列的版本号，每次改动加一
  queue_paused           INTEGER NOT NULL DEFAULT 0,
  queue_error_code       INTEGER,                             -- 队列因错误停下时的原因
  queue_error_msg        TEXT,
  list_seq               INTEGER NOT NULL DEFAULT 0,          -- 摘要最后一次变化时的列表序号
  last_message_preview   TEXT NOT NULL DEFAULT '',            -- 以下三列是列表用的摘要
  queue_count            INTEGER NOT NULL DEFAULT 0,
  pending_interactions   INTEGER NOT NULL DEFAULT 0,
  created_at             INTEGER NOT NULL,
  updated_at             INTEGER NOT NULL
);
CREATE INDEX conversation_list     ON conversation (kind, archived, pinned, updated_at);
CREATE INDEX conversation_list_seq ON conversation (list_seq);
CREATE INDEX conversation_source   ON conversation (source_conversation_id, kind);

CREATE TABLE turn (
  id                  TEXT PRIMARY KEY,
  conversation_id     TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  seq                 INTEGER NOT NULL,                       -- 会话内第几轮
  native_turn_ref     TEXT,                                   -- 不透明的原生轮次引用，fork 边界用
  status              TEXT NOT NULL CHECK (status IN ('running','completed','interrupted','failed')),
  error_code          INTEGER,                                -- 业务状态码（3.2）
  error_msg           TEXT,
  input_tokens        INTEGER,                                -- 以下五列和 agent.Usage 的字段一一对应
  cached_input_tokens INTEGER,
  output_tokens       INTEGER,
  reasoning_tokens    INTEGER,
  cost_usd            REAL,
  last_turn_seq       INTEGER NOT NULL DEFAULT 0,             -- 本轮最后一个事件的 turn_seq
  interrupt_requested_at INTEGER,                             -- 用户点了中断的时间（9.3.22“中断”）
  started_at          INTEGER NOT NULL,
  ended_at            INTEGER,
  UNIQUE (conversation_id, seq)
);

CREATE TABLE message (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  turn_id         TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  text            TEXT NOT NULL,
  steered         INTEGER NOT NULL DEFAULT 0,                -- 1：用 Steer 加进正在跑的这一轮的消息（9.3.22）
  created_at      INTEGER NOT NULL
);
CREATE INDEX message_turn ON message (conversation_id, turn_id);

CREATE TABLE event (
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  seq             INTEGER NOT NULL,                           -- 会话内从 1 递增
  turn_id         TEXT REFERENCES turn(id) ON DELETE CASCADE, -- 会话级事件为空
  turn_seq        INTEGER,                                    -- 这条事件在本轮内的序号；会话级事件为空
  item_id         TEXT,                                       -- 条目的标识；不属于条目的事件为空
  type            TEXT NOT NULL,                              -- 事件名，见 9.8
  final           INTEGER NOT NULL DEFAULT 0,                 -- 1：这条事件带着对象完整的最终内容
  payload         TEXT NOT NULL,                              -- JSON（9.3.21）
  created_at      INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, seq)
);
CREATE INDEX event_item  ON event (conversation_id, item_id, seq) WHERE item_id IS NOT NULL;
CREATE INDEX event_final ON event (conversation_id, turn_id, seq) WHERE final = 1;

CREATE TABLE message_file (
  message_id TEXT NOT NULL REFERENCES message(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,                                 -- platform/filestore 的文件（9.3.23）；不对它的表建外键
  name       TEXT NOT NULL,                                 -- 这条消息里显示的文件名
  mime_type  TEXT NOT NULL,                                 -- 开一轮时从 platform/filestore 取来存下，读历史时不用逐个再查
  size       INTEGER NOT NULL,
  position   INTEGER NOT NULL,
  PRIMARY KEY (message_id, file_id)
);

CREATE TABLE interaction (
  id              TEXT PRIMARY KEY,                         -- platform/agent 给的交互标识，Respond 时原样传回
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  turn_id         TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL CHECK (kind IN ('approval','question')),
  payload         TEXT NOT NULL,                            -- JSON：9.3.21 的 request
  status          TEXT NOT NULL CHECK (status IN ('pending','approved','declined','answered','cancelled')),
  detached        INTEGER NOT NULL DEFAULT 0,               -- 1：发起它的进程已不在（daemon 重启），回答后开新一轮继续
  answer          TEXT,                                     -- JSON：9.3.21 的 answer
  resume_turn_id  TEXT,                                     -- 回答 detached 记录后开出的新一轮
  created_at      INTEGER NOT NULL,
  resolved_at     INTEGER
);
CREATE INDEX interaction_open ON interaction (conversation_id, status);

CREATE TABLE submission (
  id                           TEXT PRIMARY KEY,
  conversation_id              TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  position                     INTEGER NOT NULL,              -- 队列里的顺序
  item                         TEXT NOT NULL,                 -- JSON：9.3.21 的 item（文本、文件、本地路径、引用、设置覆盖）
  status                       TEXT NOT NULL CHECK (status IN ('queued','attached','removed')),
  message_id                   TEXT,                          -- 进入轮次后对应的消息
  reserved_for_conversation_id TEXT REFERENCES conversation(id) ON DELETE SET NULL, -- 预留给哪个创建中的 side（9.3.19）
  created_at                   INTEGER NOT NULL
);
CREATE INDEX submission_queue ON submission (conversation_id, position);

CREATE TABLE conversation_list_counter (
  id       INTEGER PRIMARY KEY CHECK (id = 1),             -- 只有一行
  last_seq INTEGER NOT NULL DEFAULT 0                      -- 最后发出的列表序号
);
```

- 时间存 Unix 毫秒，来自注入的 `clock.Clock`；ID 来自 `idgen.Generator`（9.3.12）。
- 9.3.19 列出的 side 字段都已包含在上面的表里，含义以 9.3.19 为准。
- 文件本身（内容、位置、类型、大小）归 `platform/filestore`（9.3.23），`message_file` 只记消息带了哪些文件。原来的 `attachment`、`message_attachment` 两张表按它改写（2026-11-21）。
- 对话用到的文件按对话登记引用：受理提交时登记，fork 时给新对话再登记一次，删除对话时去掉（9.3.23）。
- **`message` 只存文字消息**（2026-11-21 确认）：用户发的消息和 agent 回复的文字，各一行。条目（推理、命令、文件修改、工具调用等）只在 `event` 表里，前端从事件拼出来。这和 9.3.21 的 `Message`、chovy-multica 一致。
- **`message` 加 `paths` 列**（2026-11-21，9.9.3）：存这条消息带的路径引用（JSON，9.3.23 的 `paths`），快照、历史和“重新发送”都要用。上面的建表语句实现时补上这一列。
- **`event` 的列和 9.3.21 的事件外壳对齐。** `turn_seq`、`final` 的含义照 chovy-multica：`turn_seq` 是事件在本轮内的序号，由 `turn.last_turn_seq` 往后分配；`final` 标记带着完整最终内容的事件（如 `item.completed`、`message.created`、`turn.completed`），读已结束的轮次时只取这些事件，不用重放增量。
- **`first_seq`、`first_at` 不存。** 读出时按条目取最小的 `seq` 和它的时间（chovy-multica 的做法），`event_item` 索引为它服务。
- **提交和队列**：一次提交一行，状态是 9.3.21 的 `queued`、`attached`、`removed`，删除和发出只改状态、不删行。提交自己没有失败原因：发出失败记在轮次和队列上（9.3.22）。队列本身没有单独的表：版本号、是否暂停、错误（`code`、`msg`）记在会话行上。
- **摘要和列表序号**：`conversations` 推送和 `ListConversations(after_list_seq)` 要用（9.3.21）。会话的摘要每变一次，就在同一个事务里把 `conversation_list_counter` 加一，把新的值写进 `list_seq`（2026-11-21 确认）。对话的“运行状态”不单独存一列，由 `active_turn_id` 和 `pending_interactions` 算出。未读的完成标记随第二批的“标记已读”再加。
- **失败原因都是 `{code, msg}`**（3.2）：`*_error_code` 是业务状态码，`*_error_msg` 是说明。biz 对请求的拒绝同样返回业务状态码，不再写 Connect 错误码加 `reason`。

**流式输出的写入**

- **合并在 `platform/agent` 里做**（2026-11-19 确认）。同一条输出的片段先攒着，满 50 毫秒或 32 KB 就合并成一次 `item.delta` 回调。条目开始、条目完成、授权请求、轮次结束和错误立即回调，回调前先送出已经攒着的片段，保证顺序。阈值照搬 chovy-multica。计时用注入的 `clock.Clock`，goroutine 经 `safego`。合并只看 platform 自己的中性事件类型，不涉及业务判断。放在这里是因为只有 platform 能持有常驻的定时器（9.3.2），biz 也就不用持有计时状态。
- **每次回调一个事务。** biz 写入这批事件，`seq` 接着会话的 `last_seq` 递增。条目的事件原样写进 `event` 表；agent 的一段文字完成时，同一个事务里写一行 `message`。再更新摘要，推进 `last_seq`。提交后通过 `stream` 推送这批事件，载荷带 `seq`（共用的写入步骤见 9.3.22）。
- **断线和崩溃最多丢最后一次合并。** 正在输出的内容每 50 毫秒落一次盘，中断后库里已有已经输出的部分。
- **重启。** daemon 重启后，biz 在 Starter 里把 `running` 的轮次改为 `interrupted`，`pending` 的交互记录保持 `pending`，`detached` 改为 1，用户仍可回答（见下文“交互记录”）。其余的恢复步骤见 9.3.22。
- **第一期保留全部事件。** chovy-multica 也不删。以后数据量大了，可以在条目完成后删掉它的 `item.delta` 事件。
- **跨会话合并提交第一期不做。** chovy-multica 把同时就绪的多个会话合成一个事务提交。我们先按每次回调一个事务实现，实测写入压力后再定。

**增量拉取**

- **打开会话。** 在一个读事务里取最近几轮的 `turn`、`message`、事件、待回答的交互、队列和 `last_seq`。正在输出的条目已经写到最近一次合并，所以能看到部分内容。更早的轮次按轮次分页读取。 `platform/store` 现在没有读事务：事务外的读走只读连接池，`InTx` 占着唯一的写连接。要给它加一个读事务（9.8），否则几次读拼出来的快照里 `last_seq` 和事件可能对不上。
- **订阅。** 从快照的 `last_seq` 之后接收事件，客户端按 `seq` 去重。没有结束的轮次就这样接着拼内容。
- **断线重连和推送缺口。** 客户端从收到的最后一个 `seq` 继续，用 `ListEvents` 补读 `event` 表（9.3.21“订阅和补读”）。

**交互记录**（2026-11-19 确认；原来叫“待确认记录”，表原来叫 `pending_request`）

- 放在会话模块，存在 daemon 的 SQLite 里，所以能用外键，回答时一个事务就能完成。
- platform 通过 sink 报告授权请求或提问时，biz 在同一个事务里写入 `pending` 记录和 `interaction.requested` 事件。
- 用户回答时，biz 检查记录仍是 `pending`，改为结束状态（授权是 `approved`、`declined`，提问是 `answered`）并写一条 `interaction.resolved` 事件，提交后调用 platform 继续执行。多个窗口同时回答时，只有第一个成功。
- 轮次正常结束或被用户取消时，仍是 `pending` 的记录改为 `cancelled`，每条在同一个事务里写一条 `interaction.resolved`（2026-11-21，9.9.3：前端只靠事件知道交互结束了）。开一轮时取消 detached 的记录同样写事件。
- **重启后仍能回答**（2026-11-19 确认，2026-11-21 再次确认）。daemon 重启时，发起请求的 agent 进程已经退出，原生协议里的这个请求没法再收到回答。所以 biz 在 Starter 里把它的轮次改为 `interrupted`，记录保持 `pending`、`detached` 改为 1，界面照常显示，提示回答后会继续执行。界面上的样子见 9.3.22。
- **回答 detached 记录。** biz 在一个事务里把记录改为结束状态，写一条事件。同一轮的 detached 记录都回答完后，在同一个事务里开一个新轮次，`resume_turn_id` 记下它。提交后恢复原生会话（Claude Code 用 `--resume`，Codex 用 `thread/resume`），把回答作为这一轮的输入（开一轮和发出走 9.3.22 的同一条路径，由发出任务带着 `native_ref` 重新 `Start`）：
  - 授权：说明用户已同意或拒绝刚才被中断的哪个操作；同意时请 agent 重新执行，重新执行时可能再次请求授权。
  - 提问：附上原问题和用户的回答。
- **只有最后一轮的记录能继续。** 会话里有比它更新的轮次，或者用户没回答就在这个会话里发了新消息，detached 记录改为 `cancelled`。 这一步在“开一轮”里做（9.3.22）。
- **恢复失败。** 原生会话已不存在或恢复出错时，新轮次记为 `failed`，写明原因，记录保持已回答的状态。
- **未验证**：Claude Code 恢复一个最后一条消息是没有结果的工具调用的会话、Codex 恢复一个在等待授权时中断的轮次，两者能否正常接受新一轮输入。动手前先验证；验证不通过时的做法见 9.3.22。

**fork**（2026-11-19 确认）

1. **来源**：`kind` 是 `main` 或 `fork`，`create_status = ready`，有 `native_ref`（9.3.19 需要注意的点第 2 条）。
2. **边界只能是已完成的轮次。** 边界轮次的状态必须是 `completed`。不指定边界时取最新一轮，最新一轮正在运行、已中断或已失败都拒绝；边界轮次没有 `native_turn_ref` 时也拒绝。两种情况各返回一个业务状态码（`201` 段，编号随模块登记）。来源会话正在运行时，可以 fork 到更早的已完成轮次。
3. **事务一复制历史。** 写入 `kind = fork` 的会话，`source_turn_id` 记边界轮次。同一个事务里，把边界及之前的 `turn`、`message`、`message_file` 和 `event` 复制过去，ID 由 `idgen` 重新生成，`event` 的 `seq` 从 1 重新编号，`last_seq` 设为复制的事件数。交互记录和提交不复制。历史在事务一复制，来源会话之后被删除也不影响。
4. **发起 fork**：事务一写 `create_status = creating`，提交后调用 `Fork`，传来源的 `native_ref` 和边界轮次的 `native_turn_ref`，边界是最新一轮时留空。之后的事务二、失败和重启处理与 9.3.19 的创建流程相同，失败时已复制的历史保留。两家怎么执行由各自的 adapter 决定：
   - Codex 调用 `thread/fork`，传 `lastTurnId`。
   - Claude 在第一次提问时启动进程：

     ```
     --resume <来源> --fork-session --session-id <新 ID> [--resume-session-at <边界消息 uuid>]
     ```

**原生引用的内容**（由 adapter 定义，biz 不解析，这里只作排查参考）

- **Codex**：`NativeRef` 是线程 ID；`TurnRef` 是 `turn/started` 里的 turn id。
- **Claude Code**：`NativeRef` 在 fork 完成前记着来源和新 ID，之后是会话 ID；`TurnRef` 是本轮最后一条 assistant 消息的 uuid。Claude Code 2.1.319 的可执行文件里有隐藏参数 `--resume-session-at <message id>`，chovy-multica 通过 Agent SDK 的 `forkSession` 加 `upToMessageId` 按同样的 ID 截断。它和 `--fork-session` 能否一起用尚未实测（9.3.19 未验证）。

**删除会话**

`source_conversation_id` 的外键不带 `ON DELETE`。删除主会话时，biz 在同一个事务里先删除它的 side，再把 fork 出的会话的 `source_conversation_id` 置空，最后删除主会话（9.3.19）。两种处理不同，单个外键的 `ON DELETE` 表达不了。其余表随会话级联删除。删除会话时去掉它在 `platform/filestore` 登记的引用；没有引用的文件由清理任务删除，清理放在第一批之后（9.3.23）。

**和 chovy-multica 的区别**

- **合并的位置。** chovy-multica 在 service 层用 Batcher 攒片段，再交给单独的写入 goroutine。我们放在 `platform/agent`，biz 每次回调一个事务（上文“流式输出的写入”）。
- **不做幂等**（4.3）。chovy-multica 用通用的回执表和各处的 `request_id`。我们没有回执表，表里也没有请求 ID；一次提交的身份是 daemon 生成的 `submission.id`。
- **提交和队列只用一张表。** chovy-multica 用六张表（队列、队列条目、墓碑、提交、尝试、队列操作），其中四张为幂等和重试服务。我们不做幂等，也不重试发出，只要一张 `submission` 表，队列的属性记在会话行上。
- **外键。** chovy-multica 不用外键。我们的表都在一个模块里，用外键（9.3.4 只禁止跨模块外键）。
- **side。** chovy-multica 的 side 新开一个原生会话，把来源最近 20 条消息转成文本放进第一条提示词。我们用原生 fork（9.3.19），能拿到完整上下文和缓存。
- **单一范围。** 没有 chovy-multica 的 `scope` 表（API 地址、用户、工作区）。
- **分批**（2026-11-21，取代原来“第一期不做”的清单；协议的分批见 9.3.21，行为上的区别见 9.3.22）：

  | 批次     | 内容                                                                                                                                                |
  | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 第一批   | 完成一次对话：会话管理（含置顶、归档）、提交和队列、记录、交互（授权和提问）、列表摘要；标题取第一条消息的开头                                      |
  | 第二批   | 队列的其余操作（暂停、停止、立即发送、重排）、fork、side、压缩、导航、标记已读（未读标记）、用量查询、模型生成标题、预热、后台任务和子 agent 的条目 |
  | 第三批   | 导入历史会话、资源面板（含文件改动记录）、项目目录、预览                                                                                            |
  | 不迁移   | 多工作区的范围表、远程轮次、来源设备、chovy-multica 自己的 MCP 工具、云端 agent                                                                     |
  | 以后再定 | 耗时统计                                                                                                                                            |

**2026-11-21 的改动**

| 原来                                                                             | 现在                                                                                                | 依据                 |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------- |
| `create_request_id`、`turn.request_id`、`queued_message.request_id` 和幂等的文字 | 删掉                                                                                                | 4.3                  |
| 排队消息一张表 `queued_message`（`queued`、`reserved`、`dispatched`、`removed`） | `submission` 表（`queued`、`attached`、`removed`）；队列的版本号、暂停、错误记在会话行上            | 9.3.21、9.3.22       |
| `*_error_reason` 加 `*_error` 两列；Connect 错误码加 `reason`                    | `*_error_code` 加 `*_error_msg`；业务状态码                                                         | 3.1、3.2             |
| `message` 每个条目一行（`kind`、`content`）                                      | 只存用户和 agent 的文字消息；条目只在 `event` 表里                                                  | 用户 2026-11-21 确认 |
| `event` 带 `message_id`                                                          | 换成 `item_id`，加 `turn_seq`、`final`；`first_seq`、`first_at` 读出时算                            | 9.3.21               |
| `pending_request` 表，状态 `pending`、`answered`、`cancelled`；`request.created` | `interaction` 表，结束状态 `approved`、`declined`、`answered`、`cancelled`；`interaction.requested` | 9.8                  |
| 没有置顶、摘要和列表序号                                                         | `pinned`、三列摘要、`list_seq`                                                                      | 9.3.21               |
| 没有 agent session                                                               | `session_id`，启动时清空                                                                            | 9.3.22               |
| 轮次的用量三列                                                                   | 五列，和 `agent.Usage` 一致                                                                         | `agent.go`           |
| 提交有“正在发出”的状态 `starting`                                                | 去掉：决定发出时就建轮次，提交直接变成 `attached`                                                   | 9.3.22               |
| `message` 没有 `steered`                                                         | 加 `steered` 一列，第一批就支持 steer；chovy-multica 的 `failed` 一列不加，发出失败记在轮次上       | 9.3.22               |
| 没有服务档位                                                                     | `conversation.service_tier`                                                                         | 9.3.16               |
| 列表序号的计数器没有地方放                                                       | `conversation_list_counter` 表，只有一行                                                            | 用户 2026-11-21 确认 |

**待定**

- 摘要的三列列名照 chovy-multica，计数表的名字 `conversation_list_counter` 是草案，实现时可以调整。
- `interaction.id` 这里直接用 `platform/agent` 给的交互标识（阶段 14 起由 BatonAI 生成），所以去掉了原来的 `native_request_id` 一列。biz 是否另外生成一个 ID、再存对应关系，没有单独确认过。 评审发现（2026-11-21）：脚本化 adapter 直接用场景文件里写的 `id`，同一个场景跑两次、或两个对话用同一个场景，主键就会冲突；条目的 `item_id` 同样会重复。草案：脚本化 adapter 也每次生成标识（9.8）。
- side 的预留（9.3.19）：预留的提交在主会话的队列里怎么显示、算不算进 100 条的上限、预留和移走时两边的队列版本号怎么变。side 在第二批，做的时候定。
- 轮次的 `interrupt_requested_at` 一列是 2026-11-21 评审后加的，用法见 9.3.22“中断”。

#### 9.3.21 会话协议（2026-11-20 确认）

**背景**：把 chovy-multica 的本地会话完整迁移过来，从 daemon 的 `server/internal/localconversation` 到前端的会话界面，先迁移再改造。BatonAI 已有 platform 层，只接入上层业务。本节定渲染进程和 daemon 之间的协议：语义沿用 chovy-multica 的 `/local/v2`（2026-11-20 的 main），载体换成 4.3 的通道。存储见 9.3.20，业务模块的划分和内部设计见 9.3.22（2026-11-21）；前端代码的放置另行讨论（第 13 节第 11 条）。

**通道**

| 内容                           | 通道                               | chovy-multica 的对应                                               |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------------ |
| 查询和命令                     | Connect 普通调用，一个命令一个方法 | `GET /sessions/...`；`POST /sessions/{id}/commands` 按 `type` 分发 |
| 推送                           | `/stream`，按 topic 订阅           | `/local/v2/ws`                                                     |
| 文件内容（上传、`<img>` 读取） | 同一个 HTTPS 端口上的普通路由      | `/attachments`、`/sessions/{id}/image`                             |

**JSON 字段**

形状不固定的内容不在 proto 里建模。它们在 proto 里是 `string`，内容是 JSON 对象的文本：

- 事件的 `payload`；
- 提交内容 `item`（文本、文件、本地路径、引用、本条消息的设置覆盖；文件和本地路径见 9.3.23）；
- 提问的 `request` 和回答的 `answer`。

约定：

- 定义是带 `json` 标签的 Go 结构体。存库、Connect 响应和推送用同一段 JSON，app 不解析。条目的结构由 `platform/agent` 定义，biz 原样存储和转发；biz 自己产生的事件由 `biz/agentconversation` 定义（9.8）。
- 字段名用下划线。用词以全局词汇表为准（9.8）：大部分和 chovy-multica 相同，不同的地方前端 model 跟着改。
- 两端靠样例对齐：Go 测试生成样例文件，TS 测试用 zod 解析同一批文件。
- `payload` 里工具的 `input`、`result` 由 provider 决定形状，原样透传，由界面上各工具的渲染组件读取。
- 库里的 JSON 是长期契约。格式要变时再定兼容旧会话的办法（可以由 biz 在读出时转换）。

**事件外壳**

```proto
message Event {
  int64 seq = 1;                // 会话内递增
  string turn_id = 2;           // 会话级事件为空
  int64 turn_seq = 3;
  string item_id = 4;
  string type = 5;              // item.started 等，和 payload 一起由样例定义
  bool final = 6;
  google.protobuf.Timestamp created_at = 7;
  int64 first_seq = 8;          // 条目第一条事件的序号
  google.protobuf.Timestamp first_at = 9;
  string payload = 10;          // JSON
}
```

`type` 用字符串，新增事件类型不用改 proto。推送里的事件是同样字段的 JSON。

**资源**

| 资源           | proto 里的字段                                                                                                                  | JSON 字段           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `Conversation` | id、agent 种类、标题、状态、目录、项目（第三批）、置顶、归档、来源会话（fork、side）、计数、列表序号（`list_seq`，9.9.3）、时间 | 无                  |
| `Turn`         | id、序号、状态、起止时间、错误（`code`、`msg`，3.2）、用量（9.9.3）、消息列表、事件列表、交互的当前记录（9.9.4）                | 无                  |
| `Message`      | id、轮次、角色、文本、文件（`file_id`、文件名、类型、大小）、路径（9.3.23 的 `paths`）、是否 steer、对应的提交、时间            | 无                  |
| `Event`        | 见上                                                                                                                            | `payload`           |
| `Settings`     | 模型、推理强度、服务档位、权限                                                                                                  | 无                  |
| `Interaction`  | id、轮次、条目 id、种类、状态、是否 detached、创建和结束时间                                                                    | `request`、`answer` |
| `Submission`   | id、状态、队列位置、对应的消息 id                                                                                               | `item`              |
| `Queue`        | 版本号、是否暂停、错误、条目列表                                                                                                | 无                  |

ID 都由 daemon 生成。

**推送**

| topic               | 谁订阅     | 何时订阅和取消         | 推送的 `type`            | 断档时补读                          |
| ------------------- | ---------- | ---------------------- | ------------------------ | ----------------------------------- |
| `conversations`     | 会话列表   | 启动时订阅，一直保持   | `conversation.summaries` | `ListConversations(after_list_seq)` |
| `conversation/<id>` | 打开的会话 | 打开时订阅，关闭时取消 | `conversation.events`    | `ListEvents(id, after_seq)`         |

```json
{"type":"conversation.summaries","list_seq":12,"conversations":[...]}
{"type":"conversation.events","conversation_id":"c1","from_seq":31,"to_seq":33,"events":[...]}
```

- side 是独立的会话，打开 side 面板时订阅它自己的 topic。
- `conversations` 推送有变化的会话摘要：新建、fork、开 side，标题、归档、置顶、所属项目，运行状态，最后一条消息的预览、排队条数、待回答的提问数，未读的完成标记。没打开的会话靠它更新列表里的状态。
- `conversation.events` 的 `seq` 是会话内落库的序号，和 `ServerFrame.seq` 无关。
- 一批事件超过大小上限（暂定 256 KB）时只带 `to_seq`、不带 `events`，客户端照常补读。续传缓冲里就不会留下大块的工具输出。

分流分两层：推送的 `type` 决定交给哪个 model，每条事件自己的 `type` 决定怎么更新这个会话。事件的 `type` 沿用 chovy-multica 实际在用的那些，用词按 9.8（`user.message` 改叫 `message.created`；`usage.updated` 只存在于它的 schema 里，没有代码写出，不迁移；`submission.updated` 它实际在用，补上）：

| 分类                                       | 事件 `type`                                                    |
| ------------------------------------------ | -------------------------------------------------------------- |
| 消息和轮次                                 | `message.created`、`turn.started`、`turn.completed`            |
| 条目（文本、推理、命令、文件修改、工具等） | `item.started`、`item.delta`、`item.updated`、`item.completed` |
| 交互（提问、授权）                         | `interaction.requested`、`interaction.resolved`                |
| 队列和提交                                 | `queue.updated`、`submission.updated`                          |
| 会话属性                                   | `conversation.updated`、`conversation.resources_changed`       |

订阅和补读：

1. 发 `Subscribe`，等 `Subscribed`（4.4）。
2. 用 Connect 取当前状态（`ListConversations` 或 `GetConversation`），记下序号。
3. 之后收到的推送：`from_seq` 等于本地序号加一时应用；`to_seq` 不大于本地序号时丢弃；其余情况用 Connect 补读。
4. 收到 `ResyncRequired` 时，对列表和每个打开的会话各补读一次。重连由 `IDaemonStreamService` 重新订阅并 `Resume`，业务方不用补读（2026-11-21 修订，9.9）。

chovy-multica 由服务端从库里补读，并用 `subscription.status` 报告订阅状态；这里改为客户端补读，`platform/stream` 不需要认识补读。

没有推送、按需查询的数据：agent 列表和模型、项目和目录、导入。

**service 和方法**

proto 的 service 和 `app/<用例>` 一一对应。

| service                    | 方法                                                                                               | 类型   |
| -------------------------- | -------------------------------------------------------------------------------------------------- | ------ |
| `AgentConversationService` | `ListConversations`、`GetConversation`（快照）、`ListTurns`、`ListEvents`、`GetQueue`              | 查询   |
|                            | `CreateConversation`、`UpdateConversation`、`UpdateSettings`、`SetDirectory`、`DeleteConversation` | 短操作 |
|                            | `InterruptTurn`、`AnswerInteraction`、`Steer`、`UpdateQueue`（恢复、移除）                         | 短操作 |
|                            | `Submit`                                                                                           | 长任务 |
| `AgentService`             | `ListAgents`、`ListModels`                                                                         | 查询   |
| `FileService`              | `ImportFile`                                                                                       | 短操作 |

- 上表是第一批，能完成一次对话的最小集合。`Steer`、`UpdateQueue` 的恢复和移除、`DeleteConversation` 是 2026-11-21 提到第一批的，做法见 9.3.22“第一批的其他接口”。
- `AgentConversationService` 原来写作 `ConversationService`（2026-11-21 改名，9.3.22），实现在 `app/agentconversation`。方法名、资源名和字段名不变，仍叫 conversation。
- `FileService`（原来写作 `AttachmentService`）实现在 `app/file`，经 `biz/file` 调 `platform/filestore`（9.3.23）。第一批只有 `ImportFile`；上传和读取是下文的文件路由。
- 第二批：`UpdateQueue` 的其余动作（暂停、停止、立即发送）、`ReorderQueue`、`Fork`、`CreateSide`、压缩、导航、标记已读、`AgentService.GetUsage`。
- 第三批：`ImportService`（导入历史会话）、资源面板、`ProjectService`（项目目录）、预览。
- 涉及 agent 模块的方法归 `AgentService`，实现在 `app/agent`，经 `biz/agent` 调 `platform/agent`（2026-11-21 确认，原来写的是 app 直接调；见 9.3.22“`biz/agent`”）。`ListAgents` 用 `Probe`，`ListModels` 用 `Models`，返回的模型带推理强度和服务档位；`GetUsage` 在 `platform/agent` 里还没有对应的方法，做的时候补。
- 前端新增 `IAgentConversationDataService`（data-service `agent-conversation-data`）等类型化的方法，迁移时把 chovy-multica 按路径字符串调用 transport 的地方（约 58 处）逐个改过来，不保留按路径转发的兼容层。

**长任务**

按 4.3 的标准，下面几个命令是长任务，其余都是短操作。

| 命令                 | 创建的资源                                | 查询                                  |
| -------------------- | ----------------------------------------- | ------------------------------------- |
| `Submit`             | `Submission`；能立即发出时同时建好 `Turn` | `GetQueue`、`ListTurns`、`ListEvents` |
| 压缩上下文           | `Turn`                                    | `ListTurns`                           |
| `Fork`、`CreateSide` | `Conversation`（创建中、就绪、失败）      | `GetConversation`                     |

- `InterruptTurn`、`AnswerInteraction` 和 `Steer` 在指令送达 provider 后返回。轮次之后的变化是 `Turn` 的状态，本来就能查询。
- 上传是一次带进度的 HTTP 请求，请求结束时文件已经存好，同步返回文件（9.3.23）。

**提交消息**

chovy-multica 的 `submit`、`queue_enqueue`、`send` 三个入口合并成一个方法。

```proto
rpc Submit(SubmitRequest) returns (SubmitResponse);

message SubmitRequest {
  string conversation_id = 1;
  string item = 2;      // JSON
  // 第二批加 bool paused = 3（只入队，不发出），和用户主动暂停一起做
}

message SubmitResponse {
  int32 code = 1;       // 返回体的四个字段见 3.1
  string msg = 2;
  string trace_id = 3;
  SubmitData data = 4;
}

message SubmitData {
  Submission submission = 1;
  Queue queue = 2;
  Turn turn = 3;        // 立即发出时是新建的轮次，否则为空（草案）
}
```

入队策略沿用 chovy-multica（`service/submission.go`、`service/queue.go`）：

- **受理**：已归档的会话拒绝；队列满 100 条拒绝；单条超过 2 MB 拒绝。通过后追加到队尾，队列版本号加一。
- **立即发出的条件**：会话没有在跑的轮次，队列没有暂停也没有错误，队列原本是空的。不满足时留在队列里。全局并发轮次上限不在这里判断，达到上限时这一轮发出失败（9.3.22）。
- **状态**：`queued`（排队中）→ `attached`（已进入轮次）；另有 `removed`（被移除）。没有“正在发出”这个状态：决定发出时就建轮次，提交直接变成 `attached`（2026-11-21 确认，9.3.22）。
- **出队**：一轮正常结束后自动发出队首那条；队列暂停或带错误时不发。一轮失败或被中断后不接着发，队列里还有消息时暂停并带上原因（9.3.22）。
- **暂停和恢复**：队列因错误停下时，新提交不会恢复，要用户用 `UpdateQueue` 的恢复（第一批）。用户主动暂停在第二批：用户暂停后，新提交一条会自动恢复队列。
- **发出失败**：这一轮标成失败，消息留在对话里，不退回队列；队列里还有消息时暂停并带上错误原因（2026-11-21 确认，9.3.22）。
- **重启**：daemon 重启后，还留有消息的队列一律暂停，等用户恢复。重启前正在跑的轮次标成 `interrupted`，其中还没来得及发给 agent 的也一样，不自动重发。
- **设置覆盖**：`item` 里可以带模型、推理强度、服务档位、权限。给这条消息开一轮时，在同一个事务里写进会话设置。不带表示沿用，`null` 表示清除。
- **队列操作**：第一批有 `UpdateQueue` 的恢复和移除（9.3.22）。第二批：暂停、停止、立即发送，其中停止和立即发送会中断当前轮次，立即发送还会把那条移到队首；`ReorderQueue`。队列操作都带队列版本号，版本对不上就拒绝。

`Submit` 不等 agent（2026-11-21 确认，完整的路径见 9.3.22“发出消息的路径”）：

- `Submit` 在一个事务里受理、入队。满足立即发出的条件时，同一个事务里建好轮次、写下用户消息，提交标成 `attached`，然后就返回。
- 返回的 `submission` 状态是 `attached`（同时带回轮次）或 `queued`。之后的变化通过 `submission.updated`、`queue.updated` 和轮次的事件推送，也能用 `GetQueue`、`ListTurns` 查到。
- 真正把消息发给 agent 的是事务提交后放进 `platform/asyncjobqueue` 的发出任务（9.3.16）。它失败时，按上面的“发出失败”处理。
- 一轮结束后的出队、恢复队列后的发出走同一条路径。

**文件路由**

| 路由（路径暂定）                      | 用途                                  | 凭证                            |
| ------------------------------------- | ------------------------------------- | ------------------------------- |
| `POST /files`                         | 上传文件，上限 25 MB，支持进度和取消  | `Authorization: Bearer <token>` |
| `GET /files/{id}`                     | 读文件内容                            | 查询参数里的 file key           |
| `GET /files/conversations/{id}/image` | 读 agent 在会话里产出或引用的本地图片 | 查询参数里的 file key           |

- 不走 Connect 的原因：`<img>`、`<video>` 只认 URL，带不了请求头；Connect 普通调用整包收发，没有上传进度，不能边下边播；开发时的 JSON 编码会把二进制转成 base64。
- file key 照 chovy-multica：从 daemon 的 token 派生，只对上表的 `GET` 路由有效，拿到它调不了其他接口。
- 前两个路由属于文件模块，由 `app/file` 处理（9.3.23）；第三个属于 agent 对话。
- 第三个路由不在第一批（2026-11-21）：它等于按路径读本机上的文件，路径怎么校验定了再做（9.3.23 待定）。
- 文件预览的 `/preview/content` 随第三批的预览一起做。

**选目录**

1. 渲染进程调 `IDesktopBridge.chooseDirectory()`（新增）。
2. 主进程弹出系统的目录选择框，把选中的路径返回给渲染进程（4.7）。
3. 渲染进程拿路径调 `SetDirectory`。

daemon 不验证路径是否来自选择框。chovy-multica 只允许主进程调用这类接口；这里的渲染进程持有 daemon 的 token，本来就能让 agent 以完全权限运行，不再加这层限制。

**和 chovy-multica 的区别**

- **不做幂等**（4.3）：去掉 `request_id`、回执表、`replayed` 标记、请求冲突错误和队列操作的 `operation_id`。chovy-multica 的 `request_id` 同时是一次提交的身份标识，这里改用 daemon 生成的 `Submission.id`。
- **单一范围**：去掉请求头里的 API 地址、用户和工作区。
- **不做能力协商**：去掉 `/hello` 的 `capabilities`。daemon 和 app 同版本，前端按能力分支的地方固定为支持。
- **不迁移**：`subscription.status`、多设备相关的 `host.request` 和 `scope.presence`、设备转发、`drain` 和 `undrain`、`item` 里发给云端 agent 的 `agents`。
- **沿用**：队列操作带 `revision` 做并发检查。
- **授权**（2026-11-21 确认）：chovy-multica 没有授权，Codex 的授权请求自动拒绝。这里第一批就做 BatonAI 自己的授权（9.3.7），和提问一样走 `interaction.requested`、`AnswerInteraction`。
- **提问**（2026-11-21 确认）：用 Claude Code 和 Codex 自带的提问（9.3.16），不迁移 chovy-multica 自己做的 MCP 提问工具。
- **重启后待回答的交互**（2026-11-21 确认）：不作废，保留为待回答，仍然出现在快照里（9.3.20、9.3.22）。
- **标题**（2026-11-21 确认）：第一批只用第一条消息的开头截一个标题，模型生成标题放第二批。
- **side、预热**放第二批；side 用原生 fork（9.3.19），不用“引用最近 20 条消息”的做法。其余行为上的区别见 9.3.22。

- **发出失败**（2026-11-21 确认）：chovy-multica 把消息退回队列。这里决定发出时就建轮次，失败的是这一轮，消息留在对话里。它用来表示“不确定 provider 是否收到”的 `recovery_required` 状态也就不需要了。
- **steer**（2026-11-21 确认）：chovy-multica 的 steer 只给它自己的 side 工具用，只支持 Codex。这里第一批就提供给用户，两家都支持。
- **并发上限**：chovy-multica 在达到上限时把消息留在队列里不提示。这里算发出失败，这一轮写明原因，用户能看到为什么没发出去。

**对前端的影响**

前端的逻辑层见 9.9（2026-11-21），下面几条在那里展开：

- `IDaemonStreamService` 的事件要带上 `payload`，订阅要能等到 `Subscribed`。
- chovy-multica 的 `prompt-service` 用自己生成的 `request_id` 把本地回显和服务端的消息对上。改为：本地回显先用临时 key，`Submit` 返回后换成 `Submission.id`。
- 订阅状态原来由 `subscription.status` 驱动，改为本地按序号判断。
- 轮次运行中发送走 `Steer`（用户 2026-11-21 决定）；`Steer` 返回“没有正在运行的轮次”时改走 `Submit`。没有正在运行的轮次时一律 `Submit`，由 daemon 决定立即发出还是排队；用户主动选择排队的入口随视图层定。

**返回体和错误**

chovy-multica 返回 `{error:{kind,message}}` 加 HTTP 状态码。这里按 3.1、3.2：

- 所有方法的响应都是 `{code, msg, trace_id, data}`，本节列的响应内容都指 `data`。
- 会话模块的业务状态码用 `201` 段，`platform/agent` 用 `202` 段，`biz/agent` 用 `205` 段。chovy-multica 的 `kind` 逐个换成码表里的码，不保留 `kind`，也不需要对照表。
- chovy-multica 前端按 `kind` 分支的地方很少（路径在目录之外、文件太大、对象不存在，以及把几种轮次失败当作“已中断”）。迁移时改成和生成的 TS 常量比较，其余只判断 `code` 是否为 `0`。
- 轮次、队列上的失败原因是 `{code, msg}`。提交自己没有失败原因：发出失败记在轮次上（9.3.22）。
- 文件路由的失败见 3.1“不走 Connect 的 HTTP 路由”。

**原来的待定，2026-11-21 定了**

- `recovery_required` 状态不保留。决定发出时就建轮次之后，没有“不确定 provider 是否收到”的提交；重启时还没发出去的那一轮标成 `interrupted`（9.3.22）。
- `store_generation`（库被替换后让前端整体失效）不保留，以后做恢复备份时再看。
- 会话获得焦点的通知（chovy-multica 的 `conversation.focus`，用于预热进程）随预热放第二批；到时改成 Connect 方法。
- 导入放第三批。它在 chovy-multica 里是同步请求加取消，细化时核对耗时，决定是否建任务资源。

**待定**

- `UpdateQueue` 请求的形状、`Conversation` 的“状态”取值、删除对话在列表推送里怎么表示，见 9.3.22 的待定。

#### 9.3.22 agent 对话的接入（2026-11-21 确认）

本节定 agent 对话怎么接进 daemon：模块叫什么、各层有哪些包、消息怎么发给 agent、业务模块内部怎么组织、哪些行为和 chovy-multica 不同。协议见 9.3.21，存储见 9.3.20，side 见 9.3.19。

用词：本节把 `Conversation` 写作“对话”，把 `platform/agent` 里的会话写作 agent session，避免混淆。其他小节里的“会话”多数指 `Conversation`。

> 2026-11-21（9.3.24）：发出、回调记录、事件、steer、中断、交互、设置、改目录和启动恢复从 `biz/agentconversation` 移到 `platform/agentrun`，`biz/agentconversation` 留下对话管理、提交队列、标题、列表和推送，并实现 `Observer`。下文的流程、各种情况的处理、状态流转和中断规则都不变，只是执行方按 9.3.24“原来 biz 里的代码去哪”换了。本节的“对话的 `session_id`”在 9.3.24 里叫 session 的 `handle`。

**模块名和范围**

- 会话迁移的第一批有三个业务模块：`biz/agentconversation`（对话，原来写作 `biz/conversation`）、`biz/agent`（agent 列表和模型，见下文“`biz/agent`”）、`biz/file`（文件，9.3.23）。三者互不引用。
- 名字带 `agent` 的原因：它服务的是“agent 的对话模式”，即用户和一个 agent 一来一回地做事。以后会有“智能体执行”模块和“主控 / worker”的设计，它们不依赖这个模块；一条 agent 对话以后可能只是 worker 的一种。
- 改名的范围：

  | 对象              | 新名字                                                                              |
  | ----------------- | ----------------------------------------------------------------------------------- |
  | biz 模块          | `biz/agentconversation`，契约 `agentconversation.go`，实现 `agentconversationimpl/` |
  | app 包            | `app/agentconversation`                                                             |
  | proto service     | `AgentConversationService`（原 `ConversationService`）                              |
  | 存储子目录        | `platform/store/agentconversation`                                                  |
  | 前端 feature 包   | `features/agent-conversation`                                                       |
  | 前端 data-service | `agent-conversation-data`                                                           |
  | 业务状态码        | 前缀 `201` 归 `biz/agentconversation`（3.2）                                        |

- 不改：对象和字段仍叫 conversation（`Conversation`、`conversation_id`、表名 `conversation`）；推送的 topic（`conversations`、`conversation/<id>`）和事件名（`conversation.updated` 等）。

**主控 / worker**

现在不做设计，只记一条约束：对话模块不假设“驱动它的是界面上的用户”。

- 输入只走模块契约：`Submit`、`Steer`、`AnswerInteraction`、`InterruptTurn`。
- 结果第一批只推送给界面。以后主控模块出现时，按 9.3.6 的规则由本模块定义通知接口、app 实现，再由 app 调用主控模块。
- 只和人有关的东西（标题、置顶、未读）写成对话的属性和独立的步骤，不混进核心流程（提交、发出、记录、收尾）。
- 到时要注意（2026-11-21 评审记下）：通知接口的实现如果回头调本模块的 `Submit`，构造时会成环，要由组合根在构造之后再接上。

**整体结构**

右边标的是现状：“已有”不用动，“新”是第一批新增，“要改”是小改。

```
渲染进程
  apps/desktop/renderer                 要改：登记新服务
  └─ features/agent-conversation        新
     └─ data-service
        ├─ agent-conversation-data      新
        ├─ agent-data                   新
        └─ file-data                    新（9.3.23）
           └─ infra
              ├─ daemon-transport       已有
              └─ daemon-stream          要改：推送带 payload，订阅有 ready（9.9）
  会话界面的组件放在哪个包                待定（逻辑层见 9.9）

主进程
  IDesktopBridge.chooseDirectory()      新：选目录（9.3.21）
  IDesktopBridge 取拖入文件的本地路径    新（9.3.23）

daemon
  app
  ├─ app/agentconversation              新：AgentConversationService 的 handler
  ├─ app/agent                          新：AgentService 的 handler，经 biz/agent 调 platform/agent
  ├─ app/file                           新：FileService 的 handler 和文件路由（9.3.23）
  ├─ app/server                         要改：登记新 service；挂不走 Connect 的文件路由和它们的凭证（9.3.23）
  ├─ app/ws                             要改：载荷按 JSON 序列化，回 Subscribed（4.4，代码还没做）
  └─ app/common                         要改：不走 Connect 的路由的返回体写法（9.3.23）
  biz
  ├─ biz/agentconversation              新
  ├─ biz/agent                          新：agent 列表和模型
  └─ biz/file                           新（9.3.23）
  platform
  ├─ platform/agent                     已有；要改：接口改名、Send 带设置、服务档位，以及评审列出的几处（9.3.16、9.8）
  ├─ platform/store                     已有；要改：加读事务（9.3.20）
  │  ├─ store/agentconversation         新：SQL、sqlc 生成的查询和行结构
  │  └─ store/filestore                 新（9.3.23）
  ├─ platform/asyncjobqueue             新（9.3.16）
  ├─ platform/filestore                 新（9.3.23）
  ├─ platform/stream                    要改：Subscribed 帧，不进续传缓冲（4.4，代码还没做）
  └─ platform/process、httpserver、ticket、native   已有
```

`biz/agentconversation` 用到的 platform 能力：

| 能力                                                 | 用来做什么                                                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `platform/store`（子目录 `store/agentconversation`） | 事务、查询、行结构                                                                                 |
| `platform/agent`                                     | `Start`、`Send`、`Steer`、`Respond`、`Interrupt`、`SetPermissionMode`、`Close`；经 `Sink` 接收事件 |
| `platform/asyncjobqueue`                             | 执行发出任务                                                                                       |
| `platform/filestore`                                 | 取文件的本机路径、存 agent 产出的图片、登记引用（9.3.23）                                          |
| `platform/stream`                                    | 提交之后推送事件和摘要                                                                             |

**对话和 agent session 的对应**

一个对话有两个编号，作用不同：

| 编号         | 谁给的               | 有效期                | 用来做什么                                                           |
| ------------ | -------------------- | --------------------- | -------------------------------------------------------------------- |
| `native_ref` | Claude Code 或 Codex | 一直有效              | provider 自己的对话编号，靠它接上原来的上下文                        |
| `session_id` | `platform/agent`     | daemon 这一次运行期间 | 业务层调 `Send`、`Steer`、`Respond`、`Interrupt`、`Close` 时用的句柄 |

- 两列都存在对话行上（9.3.20）。
- session 按需开：第一次发消息时才调 `Start`。创建对话不启动 agent。
- `Start` 带上库里的 `native_ref` 就是恢复（resume）原来的对话；`native_ref` 为空是新开。
- daemon 重启后，platform 内存里的 session 全部消失，旧的 `session_id` 指不到任何东西。所以 biz 启动时清空所有对话的 `session_id`；下次发消息时带着 `native_ref` 重新 `Start`，拿到一个新的 `session_id`，上下文不丢。
- agent 进程意外退出、空闲被回收时不用清：`platform/agent` 保留这个 session，下次 `Send` 时自己用 `native_ref` 重启进程（9.3.16）。
- `Send` 返回 `ErrUnknownSession` 时（session 因为回调出错被 platform 关掉了），发出任务先确认对话和这一轮还在，再清掉 `session_id`，重新 `Start`，再发一次（“发出消息的路径”第 4 步）。

**发出消息的路径**（2026-11-21 确认：决定发出时就建轮次）

“开一轮”指在一个事务里做下面这些事，下文多处用到：

- 把这条消息的设置覆盖写进对话的设置（9.3.21“提交消息”）；
- 建轮次行，状态 `running`；
- 写用户的 `message` 行和 `message_file`；
- 写 `message.created`、`turn.started` 两条事件；
- 对话里还是 `pending` 的 detached 交互改成 `cancelled`（9.3.20“只有最后一轮的记录能继续”）；
- 对话的 `active_turn_id` 指向这一轮；
- 提交标成 `attached`，记下 `message_id`。

路径：

1. `Submit` 在一个事务里受理、入队（规则见 9.3.21“提交消息”）。满足立即发出的条件时，同一个事务里给它开一轮。
2. `Submit` 随即返回，不等 agent。返回的提交是 `attached`（同时带回新建的轮次）或 `queued`。
3. 开了一轮的话，事务提交后往 `platform/asyncjobqueue` 放一个发出任务，key 是 `conversation/<id>`。
4. 发出任务：
   1. 从库里读对话和这一轮。对话已经被删除，或者这一轮已经不是 `running` 时，什么都不做。
   2. 对话的 `session_id` 为空时先调 `Start`（带 `native_ref`、目录、权限档位等），把返回的 session ID 存库。存的时候对话已经不在（更新到 0 行）：调 `Close` 关掉刚开的 session，不再往下。
   3. `session_id` 原来就有时，按库里当前的权限档位调一次 `SetPermissionMode`，让 session 和库里一致。
   4. 调 `Send`，带上这一轮的文字和文件，以及对话当前的模型、推理强度、服务档位（9.3.16“每次 `Send` 带设置”）。
   5. `Send` 返回 `ErrUnknownSession`：重新读库。对话还在、这一轮还是 `running` 时，清掉 `session_id`，重新 `Start`，再 `Send` 一次；否则不再发。
   6. `Send` 成功：再读一次库。对话已经被删除时调 `Close` 关掉这个 session。其余情况什么都不写，之后的进展都从回调来。
   7. `Start`、`SetPermissionMode` 或 `Send` 返回错误：在一个事务里把这一轮标成 `failed`（记下 `code`、`msg`），清掉 `active_turn_id`，写 `turn.completed` 事件；队列里还有消息时暂停队列并带上原因。用户的消息留在对话里，不退回队列。
5. 回调里收到 `platform/agent` 的 `turn.started`：只把它带的原生轮次引用记到 `native_turn_ref`。不再写事件，`turn.started` 事件在开这一轮时已经写过。Claude 这时还没有引用，等 `turn.completed` 带来时再记。
6. 回调里收到 `turn.completed`：收尾（见下文“各种情况的处理”）。这一轮正常结束、队列里有下一条并且满足发出条件时，在同一个事务里给它开一轮，提交后再放一个发出任务。

说明：

- 用户提交后发出、一轮结束后出队、恢复队列后发出、回答 detached 的交互后继续（9.3.20），都是同一套：事务里开一轮，提交后放发出任务。
- **为什么决定发出时就建轮次**，而不是等 agent 确认收到再建：轮次在调 `Send` 之前就已存在，之后回调来的事件都找得到它；`Send` 返回和 `turn.started` 回调谁先到并不固定，这样写不依赖先后；重启时也不需要“可能已经发出”这样的中间状态。代价是发出失败时消息不退回队列，而是留在一个失败的轮次里，由用户重发。
- 这条路径依赖 `platform/agent` 的一条保证：`Send` 返回 `nil` 之后一定会有一个 `turn.completed`；`Send` 返回错误则不会有轮次事件（9.3.16“轮次成对”）。
- **达到全局并发上限**（默认 30，9.3.16）时 `Send` 返回 `ErrTurnLimit`，按第 4 步的错误处理：这一轮失败，原因写明同时运行的轮次太多。biz 不预先判断这个上限，这个数只有 `platform/agent` 知道。
- 不在请求里直接 `Send`：它要等子进程启动或重开，可能几秒。不在回调里直接 `Send`：`agent.Sink` 的契约规定回调里不能等同一个 session 的调用。所以交给 `platform/asyncjobqueue`（9.3.16）。
- 同一个对话的发出任务用同一个 key，按顺序执行，两次发出不会交错。
- **为什么发出任务要反复读库**（2026-11-21 评审后补）：`Send` 要等命令行启动，可能几秒，这期间对话可能被删除。不重读的话，删除之后任务仍会重新 `Start` 并把消息发给 agent，agent 在用户的目录里执行，而这个 session 的 ID 没处存，关不掉。
- 权限档位不随 `Send` 带，由发出任务在每次 `Send` 之前对一次（第 4 步的第 3 小步）；`Start` 时带对话当前的档位。一条消息的设置覆盖改了权限、或者之前有一次修改没送到 session，都在这里对上。`UpdateSettings` 改权限档位时（2026-11-21 评审后定）：对话有 session 就先调 `SetPermissionMode`，成功后再写库；调用失败就什么都不改，返回业务状态码。这样不会出现界面显示已经调低、agent 仍按原来的高权限运行的情况。调用成功而写库失败时，session 比库里新，下一次发出会按库里的值对回去，用户看到的是这次修改失败。对话没有 session 时只写库。

**`biz/agentconversation` 的内部设计**

外面只能从四个入口进到模块里：

| 入口 | 从哪来                              | 在哪个 goroutine                                     | 做什么                                                                                                                                                         |
| ---- | ----------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 请求 | `app/agentconversation` 调契约方法  | 请求的 goroutine                                     | 对话管理（创建、改名、归档、设置、目录、删除、列表、快照、分页读取）；提交；steer；队列的恢复和移除；回答交互；中断                                            |
| 回调 | `agent.Sink.OnEvent`                | `platform/agent` 的 goroutine，一个 session 内按顺序 | 记录条目（条目事件原样写进事件表，图片换成文件的标识）；记下 `native_ref` 和原生轮次引用；登记交互（写一条待回答记录）；一轮收尾，需要时给队列里的下一条开一轮 |
| 任务 | `platform/asyncjobqueue` 执行的任务 | 队列的 goroutine，同一个对话按顺序                   | 发出任务：`Start`、`Send`，失败时把这一轮标成失败，见“发出消息的路径”                                                                                          |
| 启动 | daemon 启动时本模块的 Starter       | 启动流程                                             | 恢复，见“各种情况的处理”的最后一行                                                                                                                             |

四个入口的每次改动都走同一套写入步骤：

1. 在事务里读当前状态，按规则判断，改行。
2. 在同一个事务里，从对话的 `last_seq` 往后分配 `seq`，写事件行，更新列表用的摘要。
3. 提交之后才对外：推送事件和摘要；需要时放发出任务，或调用 `platform/agent`。

三条规则：

1. **实现里不保存内存状态，每次进来都从库里读。** 9.3.6 已有规定。chovy-multica 的 service 在内存里保存 runner、等待中的提问和定时器，并用锁保护；这里不照搬。
2. **模块不自己加锁。** 不同 goroutine 上的入口会同时改同一个对话。SQLite 只有一个写连接，事务天然排队；每次都在事务里先读再判断，读到的就是最新的状态。
3. **对外的调用都在事务提交之后。** 它们失败不影响已经写入的数据；失败的结果由下一步写回状态。例外有两个，都是先对外、成功后再写库：`Steer`，和对话有 session 时改权限档位，见下文。

**各种情况的处理**（2026-11-21 逐条确认）

| 发生了什么                   | 入口                                                                         | 处理                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 一轮正常结束                 | 回调：`turn.completed`（`completed`）                                        | 轮次记下状态、用量、结束时间和 `native_turn_ref`，清掉 `active_turn_id`，写 `turn.completed`；这一轮里还是 `pending` 的交互改成 `cancelled`；队列有下一条并且没暂停、没错误时给它开一轮，提交后放发出任务                                                                                                                                                          |
| 一轮失败或被中断             | 回调：`turn.completed`（`failed`、`interrupted`）                            | 同样收尾，失败时记下 `code`、`msg`；不接着发；队列里还有消息时暂停并带上原因                                                                                                                                                                                                                                                                                       |
| 发出失败                     | 任务                                                                         | 见“发出消息的路径”第 4 步：这一轮标成 `failed`；队列里还有消息时暂停并带上原因                                                                                                                                                                                                                                                                                     |
| agent 进程意外退出           | 回调：`turn.completed`（Claude 是 `failed`，Codex 是 `interrupted`）         | 按“一轮失败或被中断”那一行处理；`session_id` 不清，下次 `Send` 时 platform 自己重开进程。随后的 `session.failed` 只记日志，不改轮次                                                                                                                                                                                                                                |
| 回调自己出错                 | 回调                                                                         | 回调的事务失败（写库出错、存图片失败、panic）时，`platform/agent` 会关掉这个 session，不再送任何事件（9.3.6）。所以回调在返回错误之前，另开一个事务把正在跑的这一轮标成 `failed` 并收尾，清掉 `session_id`。这个事务也失败时只能记日志，留给下一行                                                                                                                 |
| 轮次还在跑，session 已经不在 | 请求：`InterruptTurn`、`Steer`、`AnswerInteraction` 得到 `ErrUnknownSession` | 把这一轮标成 `failed` 并收尾，清掉 `session_id`；队列里还有消息时暂停并带上原因                                                                                                                                                                                                                                                                                    |
| 用户点中断                   | 请求：`InterruptTurn`                                                        | 确认有正在跑的轮次，调 `Interrupt`，送达后返回；轮次的状态由随后的 `turn.completed`（`interrupted`）来写。完整的步骤见下文“中断”                                                                                                                                                                                                                                   |
| 用户回答交互                 | 请求：`AnswerInteraction`                                                    | 先校验回答的内容；事务里确认记录还是 `pending`，改成结束状态，写 `interaction.resolved`；提交后调 `Respond`，用不随请求取消的 ctx（带超时）。`Respond` 失败时记日志并返回业务状态码，记录保持已回答：回答写不进去说明进程正在退出，这一轮由随后的 `turn.completed` 收尾。记录是 detached 时不调 `Respond`，按 9.3.20“回答 detached 记录”开新一轮，提交后放发出任务 |
| daemon 启动                  | 启动                                                                         | 清空所有 `session_id`；`running` 的轮次标成 `interrupted` 并清掉 `active_turn_id`；`pending` 的交互保持 `pending`，`detached` 改为 1；还有消息的队列暂停                                                                                                                                                                                                           |

- “一轮失败或被中断后不接着发、队列暂停”是我们自己的方案，没有核对过 chovy-multica 是不是这样。
- **只在队列里还有消息时才暂停**（草案）。9.3.21 规定队列带着错误时新提交不会自动发出；如果空队列也标成暂停，用户在一轮失败或中断之后发的下一条消息就会卡在队列里。
- **`session.failed` 不改轮次**（2026-11-21 评审后改）。一轮的结局只由两处决定：发出任务里 `Send` 的返回值，和回调里的 `turn.completed`（9.3.16“轮次成对”）。进程带着一轮退出时，Claude 发 `failed` 的 `turn.completed`，Codex 发 `interrupted` 的，都走“一轮失败或被中断”那一行。原来想拿 `session.failed` 兜底，但 `Start` 是立即返回、在后台打开进程的：打开失败会送来 `session.failed`，而发出任务随后的 `Send` 会再打开一次并可能成功，兜底就会把一轮实际在跑的轮次标成失败。第一批里收到 `session.failed` 只记日志；创建 fork 和 side 时才用它判断失败（9.3.19）。
- **回调里的 `interaction.resolved`** 不只是 provider 撤回：`Respond` 成功后 `platform/agent` 也会发一次，带用户选的状态；Claude 被中断时对没回答的授权发 `declined`。所以收到它时，记录还是 `pending` 就按事件带的状态改并写事件，记录已经结束就忽略、不再写事件。
- 回调到来时对话已经被删除，或者来了轮次事件而对话没有正在跑的轮次：丢弃这条事件，记一条 `Warn` 日志，回调返回 `nil`（返回错误会让 `platform/agent` 关掉这个 session，9.3.6）。
- 每一行都走上面的写入步骤：事务里读、判断、改行、写事件和摘要，提交后推送和对外调用。

**状态流转**

每个对象的状态只在下表列出的入口里改。结束状态不再变。

轮次（`turn.status`）：

| 从        | 到                                   | 在哪个入口改                                                                     |
| --------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| （新建）  | `running`                            | 开一轮：请求（`Submit`、恢复队列、回答 detached 的交互）或回调（一轮结束后出队） |
| `running` | `completed`、`interrupted`、`failed` | 回调：`turn.completed`                                                           |
| `running` | `failed`                             | 任务：发出失败；回调自己出错时的补救；请求：发现 session 已经不在                |
| `running` | `interrupted`                        | 启动：恢复；任务：发出任务读到中断请求、收尾任务（“中断”）                       |

提交（`submission.status`）：

| 从       | 到         | 在哪个入口改                                    |
| -------- | ---------- | ----------------------------------------------- |
| （新建） | `queued`   | 请求：`Submit`                                  |
| `queued` | `attached` | 开一轮时。`Submit` 能立即发出时在同一个事务里改 |
| `queued` | `removed`  | 请求：`UpdateQueue` 的移除                      |

交互（`interaction.status`，另有 `detached` 标记）：

| 从           | 到                                 | 在哪个入口改                                                                                                            |
| ------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| （新建）     | `pending`                          | 回调：`interaction.requested`                                                                                           |
| `pending`    | `approved`、`declined`、`answered` | 请求：`AnswerInteraction`                                                                                               |
| `pending`    | `cancelled`、`declined`            | 回调：`interaction.resolved`，按事件带的状态改（provider 撤回是 `cancelled`，Claude 被中断时没回答的授权是 `declined`） |
| `pending`    | `cancelled`                        | 回调：`turn.completed`（这一轮结束时还没回答）；开一轮时对话里 detached 的记录（9.3.20）                                |
| `detached` 0 | `detached` 1                       | 启动：恢复                                                                                                              |

队列（对话行上的 `queue_paused`、`queue_error_code`、`queue_error_msg`）：

| 从   | 到             | 在哪个入口改                                                                                              |
| ---- | -------------- | --------------------------------------------------------------------------------------------------------- |
| 运行 | 暂停并带上原因 | 任务：发出失败；回调：一轮失败或被中断；请求：发现 session 已经不在；启动：恢复。都只在队列里还有消息时做 |
| 暂停 | 运行           | 请求：`UpdateQueue` 的恢复；移除后队列空了                                                                |

- 队列每次改动（入队、出队、移除、暂停、恢复）`queue_revision` 加一，写一条 `queue.updated`。
- 用户主动暂停在第二批。

agent session（对话行上的 `session_id`）：

| 从   | 到   | 在哪个入口改                                                                                                           |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------- |
| 空   | 有值 | 任务：`Start` 之后；创建 side、fork 时 `Fork` 返回之后（第二批，9.3.19）                                               |
| 有值 | 空   | 启动：恢复；任务：`Send` 返回 `ErrUnknownSession`（随后重新 `Start`）；请求或回调：发现 session 已经不在、回调自己出错 |

**第一批的其他接口**（2026-11-21 确认）

**中断**（2026-11-21 评审后定）

发出任务的 `Send` 要等命令行启动，可能几秒。这期间 `platform/agent` 里还没有可以中断的轮次，所以中断不能只靠调一次 `Interrupt`。

1. `InterruptTurn` 在事务里确认有正在跑的轮次，把中断请求记在这一轮上（`interrupt_requested_at`），提交后调 `Interrupt`。送达就返回，轮次的状态由随后的 `turn.completed` 来写。
2. `Interrupt` 返回 `ErrNoRunningTurn` 或 `ErrUnknownSession`，或者对话还没有 `session_id`：往这个对话的 key（`conversation/<id>`）上放一个收尾任务，然后返回。它排在发出任务后面。
3. 发出任务开头读到中断请求：不发，把这一轮标成 `interrupted` 并收尾。`Send` 成功后重读到中断请求：调 `Interrupt`。
4. 收尾任务：这一轮已经不是 `running` 就什么都不做。还是 `running` 就再调一次 `Interrupt`；仍然返回 `ErrNoRunningTurn` 或 `ErrUnknownSession`，说明 agent 那边没有东西在跑，直接把这一轮标成 `interrupted` 并收尾（session 不在时同时清掉 `session_id`）。

- 收尾和“一轮失败或被中断”那一行一样：清掉 `active_turn_id`，写 `turn.completed`，这一轮里没回答的交互改成 `cancelled`（逐条写 `interaction.resolved`，9.9.3），队列里还有消息时暂停并带上原因。
- 这样中断请求不会丢，轮次也不会永远停在 `running`：发出任务自己出错、没能把轮次标成失败时，用户点一次中断就能收尾。
- 轮次上记了中断请求时，随后来的 `turn.completed` 是 `failed` 也记成 `interrupted`。中断 10 秒没结束时 `platform/agent` 会杀进程，Claude 的这一轮就是以 `failed` 结束的。
- 命令行启动的那几秒里点中断，要等启动完才停下。要立刻停，需要 `Interrupt` 能取消正在进行的 `Send`，以后再加。
- 界面在请求返回后显示“正在停止”，收到 `turn.completed` 才算停下。

`Steer`：把一条消息加进正在跑的这一轮。

1. 读对话。没有正在跑的轮次，或者还没有 `session_id` 时，返回一个业务状态码（`201` 段，“没有正在运行的轮次”），界面改走 `Submit`。
2. 调 `platform/agent` 的 `Steer`，带上文字和文件。它报告没有正在运行的轮次时，同样返回那个业务状态码。
3. 成功后在一个事务里记一条用户消息：`message` 行挂在第 1 步读到的那一轮上，`steered` 为 1；写 `message_file`、登记文件引用（9.3.23）；写 `message.created` 事件，`payload` 带 `steered: true`。

- 短操作，送达 provider 后返回。不建提交，不经过队列，不带设置覆盖。
- 这里先对外调用、后写库，是“对外的调用都在事务提交之后”的唯一例外：provider 接受了才算有这条消息，先写库再调用的话，失败还要撤销。
- 第 2、3 步之间这一轮可能刚好结束，消息仍然记在那一轮上。
- 第 2 步靠 `ErrNoRunningTurn` 识别“没有正在运行的轮次”（9.3.16）。
- **未验证**：Claude Code 在一轮刚好结束时收到 steer 的消息，会不会把它当成新的一轮；那样的话这一轮没有对应的 `Send`，输出没处挂。Codex 的请求带 `expectedTurnId`，不会。动手前实测。
- chovy-multica 的 steer 只给它自己的 side 工具用，只支持 Codex，没有给用户的入口。这里是给用户的，Claude Code 和 Codex 都支持（9.3.16）。
- 界面（用户决定）：轮次运行中发送走 steer。什么情况下改成排队，前端设计时定。

`UpdateQueue`：第一批只有恢复和移除两个动作。

- 请求带对话 ID、动作和队列版本号，版本对不上就拒绝（9.3.21）。
- **恢复**：清掉暂停和错误，写 `queue.updated`。对话没有正在跑的轮次、队列里有消息时，同一个事务里给队首开一轮，提交后放发出任务。
- **移除**：把一条 `queued` 的提交改成 `removed`。已经 `attached` 的不能移除，返回业务状态码。移除后队列空了时，清掉暂停和错误：否则空队列带着错误，下一条 `Submit` 不会自动发出。
- 第一批必须有恢复：队列会因为发出失败、一轮失败和重启而暂停，没有它就再也发不出去。
- 暂停、停止、立即发送和 `ReorderQueue` 在第二批。

`DeleteConversation`：

1. 一个事务里：按 9.3.20“删除会话”处理它的 side 和 fork 出的会话；`Release` 这个对话在 `platform/filestore` 登记的引用（9.3.23）；删除对话的行，其余表级联删除。
2. 提交后：对话有 `session_id` 时调 `Close`。`Close` 要保证正在跑的轮次停下来：Claude 的进程随之结束；Codex 现在只把线程从共用的 app-server 上摘掉，轮次还会继续跑，`platform/agent` 要改（9.8）。同一个事务里删掉的 side 各自的 session 也要关（第二批）。

- 对话正在运行时也可以删除，不要求先中断（草案）。
- 之后这个 session 再回调事件时对话已经不存在，按“各种情况的处理”丢弃。
- 删除时发出任务正在 `Start` 或 `Send`：由发出任务的重读处理（“发出消息的路径”第 4 步）。

`SetDirectory`：照 chovy-multica，只有还没开始的对话能改目录，也就是没有任何轮次的对话。已经开始的返回业务状态码。原因：目录在 `Start` 时交给 agent，之后 `platform/agent` 没有改目录的方法；Claude Code 的原生会话按目录存放，换了目录就恢复不了。

**`biz/agent`**（2026-11-21 确认）

- 用途：界面要知道本机装了哪些 agent、能不能用（没装、版本太旧、没登录），以及每个 agent 有哪些模型、推理强度和服务档位可选。新建对话和输入框里的模型选择用它。
- 链路：`AgentService` → `app/agent` → `biz/agent` → `platform/agent`。app 不直接调 `platform/agent`，依赖方向和其他模块一样（GO-LAYER-04，9.3.13）。
- 方法：`ListAgents` 对每个 provider 调 `Probe`，返回是否可用、版本和不可用的原因；`ListModels` 调 `Models`，返回模型和每个模型的推理强度、服务档位。
- 没有表，不常驻。以后的用量查询（`GetUsage`，第二批）也放这里。
- 业务状态码前缀 `205`（3.2）。
- `biz/agentconversation` 不经过它，直接用 `platform/agent`：biz 模块之间不互相引用。

chovy-multica 的代码到 BatonAI 各层的对应：

| chovy-multica（`server/internal/localconversation`）          | BatonAI                                           |
| ------------------------------------------------------------- | ------------------------------------------------- |
| runner（`claude_runner.go`、`codex_runner.go`）和 `provider/` | 由 `platform/agent` 取代                          |
| `hub.go`、`batcher.go`                                        | `platform/stream`，以及 `platform/agent` 里的合并 |
| `store/`                                                      | `platform/store/agentconversation` 加 biz 的实现  |
| 业务规则（提交、队列、记录、交互等，约 4000 行）              | `biz/agentconversation`                           |
| HTTP 入口 `v2.go`                                             | `app/agentconversation`                           |
| `catalog/`                                                    | `app/agent`、`biz/agent`                          |
| MCP 工具、云端 agent、导入、耗时统计                          | 第一批不迁移                                      |

**和 chovy-multica 行为不同的地方**（2026-11-21 逐条确认）

| 项目                       | chovy-multica                           | BatonAI                                                            |
| -------------------------- | --------------------------------------- | ------------------------------------------------------------------ |
| 授权                       | 没有授权，Codex 的授权请求自动拒绝      | 第一批做 BatonAI 自己的授权（9.3.7 的模型）                        |
| 提问                       | 自己做的 MCP 提问工具                   | 用 Claude Code 和 Codex 命令行自带的提问（9.3.16），不迁移那个工具 |
| side                       | 新开原生会话，引用最近 20 条消息        | 按 9.3.19 用原生 fork；放第二批                                    |
| 预热                       | 有                                      | 放第二批                                                           |
| MCP 工具                   | 给 agent 提供一批自己的工具             | 这批工具不迁移；用户自己配置的 MCP server 保持可用                 |
| 标题                       | 模型生成                                | 第一批只用第一条消息的开头截一个标题；模型生成放第二批             |
| 重启后待回答的交互         | 重启时改为 `cancelled`                  | 不作废，保留为待回答（和 9.3.20 的 detached 设计一致）             |
| 发出失败                   | 消息退回队列，队列暂停                  | 这一轮标成失败，消息留在对话里；队列里还有消息时暂停               |
| 不确定是否发出             | 提交标成 `recovery_required`            | 没有这个状态；重启时没发出去的那一轮标成 `interrupted`             |
| 一轮失败或被中断后         | 没有核对                                | 不接着发队列里的下一条，队列暂停并带上原因                         |
| 达到并发上限               | 消息留在队列里，不提示                  | 算发出失败，这一轮写明原因；上限默认 30                            |
| steer                      | 只给它自己的 side 工具用，只支持 Codex  | 第一批提供给用户，两家都支持                                       |
| 改模型、推理强度、服务档位 | Claude 用控制请求推送，Codex 随每一轮带 | 每次 `Send` 带上，由 `platform/agent` 切换（9.3.16）               |

- **模型生成标题**（第二批）需要 `platform/agent` 增加一个“一次性调用”：不建 session、不保存历史、关掉工具和 MCP、在空的临时目录里跑、返回一段文字。chovy-multica 的 `title/generate.go` 里有两家命令行的参数。方法名到时再定。
- **重启后待回答的交互在界面上**：它留在对话流里原来的位置，显示成一个带按钮的节点。用户点按钮才展开回答的界面，回答后 agent 继续（9.3.20“回答 detached 记录”）。
- 上一条依赖两处没验证过的命令行行为，9.3.20 已列在“未验证”里，动手前要先验证。验证不通过时，这个节点只显示当时的问题，用户的回答作为一条新消息发给 agent。

**待定**

- 中断 10 秒没结束时 `platform/agent` 会杀进程，而 Codex 的进程是所有 Codex 对话共用的，别的对话正在跑的轮次会一起被中断。这是 `platform/agent` 现有的行为，要不要改另定。
- **从指定的模型改回默认**怎么表达。`Send` 的设置里空值表示沿用，不能表示“回到默认”。草案：业务层传 `Models` 里标了默认的那个模型的 ID。推理强度和服务档位同理。
- `UpdateQueue` 请求的形状和两个动作的取值（草案 `resume`、`remove`）。
- 对话被删除后列表怎么知道。草案：`conversations` 上推一条 `conversation.deleted`，带对话的 id；`ListConversations` 按 `list_seq` 补读时看不到已经删掉的行，所以客户端断线重连、或者发现推送有缺口时，把列表从头重读一遍，不做增量。`conversation.deleted` 是新词，实现时记进 9.8。
- `Conversation` 资源里“状态”的取值。它不单独存，由 `active_turn_id` 算出（9.3.20）。草案照 chovy-multica：`idle`、`running` 两个值；待回答的交互数是另一个字段。
- 重启造成的队列暂停记成什么原因（草案：一个专门的业务状态码，说明是 daemon 重启）。
- 会话界面的组件放在哪个包（第 13 节第 11 条）。
- 文件模块的待定见 9.3.23。
- `platform/asyncjobqueue`、`platform/agent` 的待定见 9.3.16；存储的待定见 9.3.20。

#### 9.3.23 文件模块（2026-11-21 确认）

本节定文件的上传、存放和读取。这是一个基础能力：`platform/filestore` 把文件存到本机、记下位置、读出来，业务模块消费它。agent 对话是第一个使用者。

用词：存进来的对象叫文件（`file`），标识是 `file_id`。原来的 `attachment`、`attachment_id` 不再使用；“附件”只指界面上一条消息带着的文件。

**三个模块**

依赖方向仍是 app → biz → platform，不为文件开例外（用户决定）。

| 模块                 | 职责                                                              |
| -------------------- | ----------------------------------------------------------------- |
| `app/file`           | 上传、读取两个 HTTP 路由和 `FileService` 的 handler，只做协议转换 |
| `biz/file`           | 面向界面的规则：大小上限、哪些文件可以复制进来                    |
| `platform/filestore` | 存入、查询、读取、登记引用；自己管 `file`、`file_ref` 两张表      |

- 调用链：`app/file` → `biz/file` → `platform/filestore` → SQL。
- 其他业务模块（如 `biz/agentconversation`）直接用 `platform/filestore`，不经过 `biz/file`：biz 模块之间不互相引用。
- `platform/filestore` 是第一个自己有表的 platform 模块。GO-MODEL-02 相应放开一处：platform 模块的实现可以引用和自己同名的 `platform/store/<模块>/`（9.3.13）。GO-LAYER-04 不改。

**文件从哪来**

daemon 和界面在同一台机器上，不必把所有文件都上传一遍。T3 Code 全部走上传，是因为它的服务端可能在远程。这里按来源分三种：

| 来源                         | 例子                                   | 处理                                                    |
| ---------------------------- | -------------------------------------- | ------------------------------------------------------- |
| 内容没有本地路径             | 截图、从网页拖来的图片、粘贴的大段文字 | 界面用 `POST /files` 上传                               |
| 有本地路径的图片             | 从访达拖入或选择的图片                 | 界面只传路径，daemon 自己从磁盘复制一份（`ImportFile`） |
| 有本地路径的其他文件、文件夹 | 文档、压缩包、目录                     | 不复制，消息里只记路径；没有大小上限                    |

- 图片要复制：历史里要一直能显示，原文件被移走或删掉也不受影响；发给模型时也要读它的内容。
- 其他文件不复制：agent 自己按路径去读，文件多大都不影响发送。原文件之后被改动或删除，agent 读到的是当时磁盘上的样子。
- 本地路径由 preload 用 Electron 的 `webUtils.getPathForFile` 取得，经 `IDesktopBridge` 交给渲染进程。渲染进程把路径传给 daemon，和选目录一样不加签名（9.3.21“选目录”）。
- **粘贴的大段文字**照 T3 Code 做：粘贴的文字达到 32 KiB 时，界面把它变成一个名为 `pasted-text.txt` 的文件走上传，输入框里只留一个附件。agent 拿到的是文件位置，不是全文。第一批就做。
- 上限：上传和复制进来的文件每个不超过 25 MB；一条消息最多带 20 个文件（沿用 chovy-multica）。

**`platform/filestore` 的契约**（草案）

```go
// File 是存好的一个文件。
type File struct {
	ID        string
	Path      string // 本机的绝对路径
	Name      string
	MimeType  string
	Size      int64
	CreatedAt time.Time
}

// Owner 是使用文件的一方，例如 {Kind: "agentconversation", ID: 对话的 id}。
type Owner struct {
	Kind string
	ID   string
}

type Service interface {
	// Put 把 in.Body 的内容存成一个文件。超过 in.MaxBytes 时停止，不留下文件。
	Put(ctx context.Context, in PutInput) (File, error)
	// Import 从本机的路径复制一份存进来，其余同 Put。
	Import(ctx context.Context, in ImportInput) (File, error)
	// Get 返回文件的信息和本机路径。
	Get(ctx context.Context, id string) (File, error)
	// Open 打开文件内容，供 HTTP 路由按范围读取。
	Open(ctx context.Context, id string) (Content, error)
	// Retain 登记 owner 在用这个文件，重复登记不报错。
	Retain(ctx context.Context, id string, owner Owner) error
	// Release 去掉 owner 的全部登记。
	Release(ctx context.Context, owner Owner) error
}
```

- **存入**：内容先写到数据目录下的临时文件，同时算出 `sha256`；写完后改名到 `data/files/` 下的正式位置（9.3.11），再写 `file` 行。中途失败或超过上限时删掉临时文件。
- **同样的内容只存一份**（沿用 9.3.20 原来的设计）：`sha256` 已经存在时，丢掉刚写的临时文件，返回已有的那个文件。
- **引用登记**：`Retain`、`Release` 可以在调用方的事务里调用，和业务数据一起提交。登记的粒度由使用方定，agent 对话按对话登记。
- **`Put`、`Import` 不在调用方的事务里调用**（2026-11-21 评审后补）：它们要读写最多 25 MB 的文件，而库只有一个写连接；事务回滚时文件已经留在磁盘上。它们自己写 `file` 行。调用方先存文件，再在自己的事务里 `Retain`；业务事务失败时这个文件没有登记，由清理回收。
- **清理**（第一批之后）：没有任何登记、并且存入超过一段时间的文件，连同磁盘上的内容一起删除。用户上传后没发出去的文件靠它回收。第一批只登记，不删文件。
- 不常驻，不起 goroutine；以后的清理任务怎么触发，到时再定。

```sql
CREATE TABLE file (
  id         TEXT PRIMARY KEY,
  sha256     TEXT NOT NULL UNIQUE,
  path       TEXT NOT NULL,                 -- 相对数据目录
  name       TEXT NOT NULL,                 -- 第一次存入时的文件名
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE file_ref (
  file_id    TEXT NOT NULL REFERENCES file(id) ON DELETE CASCADE,
  owner_kind TEXT NOT NULL,                 -- 使用方，如 agentconversation
  owner_id   TEXT NOT NULL,                 -- 使用方的对象，如对话的 id
  created_at INTEGER NOT NULL,
  PRIMARY KEY (file_id, owner_kind, owner_id)
);
CREATE INDEX file_ref_owner ON file_ref (owner_kind, owner_id);
```

这两张表放在 `platform/store/filestore/`，只有 `platform/filestore` 的实现读写。别的模块的表里可以存 `file_id`，但不对这两张表建外键。

**`biz/file`**（草案）

| 方法     | 做什么                                            |
| -------- | ------------------------------------------------- |
| `Upload` | 检查大小上限，调 `Put`                            |
| `Import` | 检查路径指向的是图片、大小不超过上限，调 `Import` |
| `Open`   | 调 `Open`，给读取路由用                           |

- 上限 25 MB 是这里的规则，作为 `MaxBytes` 传给 `platform/filestore`，由它在写入过程中截断。
- `Import` 只接受图片。其他类型返回一个业务状态码，界面改成只记路径。

**接口**

| 入口                     | 用途                                                          | 凭证                            |
| ------------------------ | ------------------------------------------------------------- | ------------------------------- |
| `POST /files`            | 上传。请求体是文件的原始字节，支持进度和取消，同步返回 `File` | `Authorization: Bearer <token>` |
| `GET /files/{id}`        | 读文件内容，支持按范围读                                      | 查询参数里的 file key           |
| `FileService.ImportFile` | 传本地路径，daemon 复制后返回 `File`                          | Connect 的常规凭证              |

- 返回的 `File` 有 `file_id`、`name`、`mime_type`、`size`，不带本机路径。
- 上传照 T3 Code：不用 multipart，不分片，不转 base64；文件名和类型放在请求头里（具体写法实现时定）。
- file key 的规则不变（9.3.21“文件路由”）。
- **两个路由怎么挂**（草案，2026-11-21 评审后补）：`app/server` 现在只有 Connect 和 `/stream` 两类入口，其余路径一律先过 Bearer 校验，带 file key 的 `GET` 会直接被拒绝。要加第三类入口：不走 Connect 的 HTTP 路由，由各 `app/<用例>` 提供、`app/server` 登记。`POST /files` 过 Bearer 校验，`GET /files/{id}` 改验 file key。访问日志和 `trace_id` 和 Connect 用同一套。`POST` 成功返回 3.1 的返回体，`GET` 成功直接返回文件内容；失败时是 HTTP 状态码加 3.1 的返回体，写法由 `app/common` 统一提供。
- 第一批没有“查询文件”和“删除文件”的接口：消息里已经带着显示要用的信息；用户从输入框拿掉的文件不用通知 daemon，等清理回收。

**agent 对话怎么用**

提交内容 `item`（9.3.21）里和文件有关的两个字段（字段名是草案）：

```json
{
  "text": "看一下这张图和这份报告",
  "files": [{ "file_id": "…", "name": "截图.png", "mime_type": "image/png", "size": 48213 }],
  "paths": [{ "path": "/Users/me/report.pdf", "kind": "file" }]
}
```

- `files` 是存进 `platform/filestore` 的文件；`paths` 是只记路径的文件和文件夹，`kind` 是 `file` 或 `directory`。
- `paths` 没有用 `references` 这个名字：chovy-multica 的 `references` 是 @ 提到的对话、任务、agent、成员，是另一回事。
- **受理**（`Submit`）：检查每个 `file_id` 存在，在同一个事务里按对话 `Retain`。
- **发出**：发出任务用 `Get` 取到本机路径，和 `paths` 一起放进 `agent.Input.Attachments`（`Path`、`MimeType`、`Name`）。怎么交给两家命令行由 `platform/agent` 处理。 Codex 的 adapter 现在只传图片，其他文件和目录被丢掉（粘贴的大段文字也在其中），要改成和 Claude 一样把路径写进正文（9.8）。
- **steer**：`Steer` 带的文件同样用 `Get` 取路径交给 `platform/agent`，成功后和消息一起写 `message_file`、按对话 `Retain`（9.3.22）。
- **进入轮次**：写 `message_file`（9.3.20），记下这条消息带了哪些文件和顺序。
- **agent 产出的图片**：`image` 条目带着内存里的字节到 biz，biz 先用 `Put` 存好（在回调的事务之外），再在事务里 `Retain`，把条目里的内容换成 `file_id`（9.8）。界面用 `GET /files/{id}` 显示。
- **fork**：给新对话把来源对话的文件再 `Retain` 一次。**删除对话**：同一个事务里 `Release`。

**要新增的东西**

| 位置     | 内容                                                                                  |
| -------- | ------------------------------------------------------------------------------------- |
| daemon   | `app/file`、`biz/file`、`platform/filestore`、`platform/store/filestore`              |
| proto    | `FileService`（`ImportFile`）                                                         |
| 主进程   | preload 增加“取拖入文件的本地路径”，经 `IDesktopBridge` 暴露                          |
| 前端     | data-service `file-data`（`IFileDataService`：上传、从路径复制、拼读取地址）          |
| 检查脚本 | `go-layers.mjs` 的 GO-MODEL-02 放开一处，补正反样例；AGENTS.md“daemon 数据”一条跟着改 |
| 状态码   | `203` 归 `biz/file`，`204` 归 `platform/filestore`（3.2）                             |

**待定**

- 接口名 `filestore.Service`，以及契约里各方法的签名。
- `item` 里两个字段的名字：`files`、`paths`。
- 同样的内容用不同的文件名存两次时，`file` 行只记第一次的名字；消息里显示的名字由 `item` 和 `message_file` 自己记。
- 清理的规则：多久算过期、由什么触发；内容相同的文件再次存入时要不要刷新时间，避免刚存入就被清掉。
- 只记路径的文件在历史里怎么显示（原文件已经不在时）。
- 图片的压缩：T3 Code 在界面上把图片压到最长边 2000 像素以内，这里要不要做。
- file key 的做法（草案）：用 daemon 的 token 做密钥，对一个固定的标签算 HMAC-SHA256，取十六进制；`app/file` 的读取路由校验，比较时用固定时间的比较。渲染进程本来就有 token，用同样的算法自己算，不用另开接口。
- `GET /files/conversations/{id}/image`（9.3.21）不在第一批：agent 产出的图片已经走 `GET /files/{id}`，它只剩“agent 引用的本地图片”，等于按路径读本机上的文件。归哪个业务方法、路径怎么校验，做之前定。
- 检查脚本现在允许任何 biz 的实现引用任何 `platform/store/<模块>/`，所以“这两张表只有 `platform/filestore` 读写”脚本查不出来；以后的模块也能这样直接读对话的表。要不要把 biz 也收紧成只能引用同名目录，改规则要用户同意。
- 契约缺“一次取多个文件”和“把一个 owner 的登记复制给另一个 owner”，第二批做 fork 时要用。

#### 9.3.24 session 基础能力：`platform/agentrun`（2026-11-21 确认）

本节把“跑 agent 并记录它”做成 platform 的基础能力：底层有完整的 session 能力（运行、轮次、消息、事件、交互），上层只做业务封装。agent 对话是第一个使用者，以后的智能体任务是第二个。本节取代 9.3.20、9.3.22 里关于表归属和“谁来做”的写法；协议（9.3.21）、前端（9.9）和对话的行为不变。

用词：platform 一层叫 session，biz 一层仍叫 conversation（用户决定）。原来对话行上的运行句柄 `session_id` 改叫 `handle`，把 `session_id` 让给“指向 session 的 ID”。`native_ref` 不变。

**为什么下沉**

- 一次智能体任务本质上就是 session 上的一轮。如果记录留在 `biz/agentconversation`，智能体模块不能引用它（biz 之间不互相引用），就要再写一套轮次、事件、交互和补读。
- 跑和记分开时，记录和运行状态容易对不上。合在一个模块里，收到事件就落库，轮次只有一个写入方。
- 先用户对话、后智能体：阶段 16 只迁移，行为不变；智能体在后面的阶段直接用它（用户决定）。

**模块**

| 模块                            | 内容                                                                                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform/agentrun`（名称暂定） | 原 `platform/agent` 改名并入：provider 的适配器、运行时、全局轮次上限、合并输出（9.3.20）；加上 session 的存储、发出、回调记录、中断、交互、恢复、读取                                                                    |
| `platform/store/agentrun`       | 下表 platform 一侧的表：SQL、sqlc 生成的查询和行结构，约定只有 `agentrunimpl` 引用（9.3.23 放开的 GO-MODEL-02）。架构检查现在允许任何 biz 实现引用任何存储目录，biz 不引用它靠评审保证；收紧检查要用户同意（9.3.23 待定） |
| `biz/agentconversation`         | 对话的种类、标题、置顶、归档、列表和摘要、提交队列、交互的处理方式（等用户回答）、首条消息生成标题、推送                                                                                                                  |
| `biz/agent`                     | 不变，只把 `platform/agent` 换成 `platform/agentrun`（`Models`、`Probe`）                                                                                                                                                 |

- 业务状态码前缀 `202` 随模块登记到 `daemon/internal/platform/agentrun`。轮次相关的码从 `201` 移到 `202`（见“错误码”）。
- 适配器和运行时成为 `agentrunimpl` 内部的子包，契约里不再暴露 `Start`、`Send` 这一层；biz 只用 session 一层的方法。
- 模块文档 `agentrun.md` 接替 `agent.md`，条目、交互、用量的词仍写在那里（9.8）。

**表的划分**

platform 一侧（`platform/store/agentrun`）：

```sql
CREATE TABLE session (
  id                   TEXT PRIMARY KEY,
  owner_kind           TEXT NOT NULL,                    -- 使用方，如 agentconversation
  owner_id             TEXT NOT NULL,                    -- 使用方的对象，如对话的 id
  source_session_id    TEXT REFERENCES session(id),      -- fork 来源（第二批），同模块可以建外键
  source_turn_id       TEXT,
  provider             TEXT NOT NULL,
  native_ref           TEXT,
  handle               TEXT,                             -- 运行句柄，原 conversation.session_id；启动时清空
  cwd                  TEXT NOT NULL,
  model                TEXT,
  reasoning_effort     TEXT,
  service_tier         TEXT,
  permission_mode      TEXT NOT NULL,
  instructions         TEXT,                             -- 原 side_instructions，改成通用的；启动时交给 agent
  create_status        TEXT NOT NULL CHECK (create_status IN ('creating','ready','failed')),
  create_error_code    INTEGER,
  create_error_msg     TEXT,
  active_turn_id       TEXT,
  last_seq             INTEGER NOT NULL DEFAULT 0,
  pending_interactions INTEGER NOT NULL DEFAULT 0,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX session_owner  ON session (owner_kind, owner_id);
CREATE INDEX session_source ON session (source_session_id);
```

- `turn`、`message`、`message_file`、`event`、`interaction` 的列和 9.3.20 相同，只有两处改动：`conversation_id` 改名 `session_id`，外键指向 `session(id)`；`message` 加一列 `submission_id`（见下文“消息的提交 ID”）。索引照旧，名字里的 conversation 换成 session。
- `pending_interactions`、运行状态（由 `active_turn_id` 算出）是 session 的事实，由 agentrun 维护。

biz 一侧（`platform/store/agentconversation`）：

```sql
CREATE TABLE conversation (
  id                   TEXT PRIMARY KEY,                  -- 对话自己的 ID，协议里的 conversation_id
  session_id           TEXT NOT NULL,                     -- 指向 session.id，只是 ID 引用，不建外键
  kind                 TEXT NOT NULL CHECK (kind IN ('main','fork','side')),
  title                TEXT NOT NULL DEFAULT '',
  pinned               INTEGER NOT NULL DEFAULT 0,
  archived             INTEGER NOT NULL DEFAULT 0,
  queue_revision       INTEGER NOT NULL DEFAULT 0,
  queue_paused         INTEGER NOT NULL DEFAULT 0,
  queue_error_code     INTEGER,
  queue_error_msg      TEXT,
  queue_count          INTEGER NOT NULL DEFAULT 0,
  list_seq             INTEGER NOT NULL DEFAULT 0,
  last_message_preview TEXT NOT NULL DEFAULT '',
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE UNIQUE INDEX conversation_session  ON conversation (session_id);
CREATE INDEX        conversation_list     ON conversation (kind, archived, pinned, updated_at);
CREATE INDEX        conversation_list_seq ON conversation (list_seq);
```

- `submission`、`conversation_list_counter` 不变。`submission.message_id` 只存 platform 的消息 ID，不建外键；`submission.conversation_id`、`reserved_for_conversation_id` 指向本模块的 `conversation`，外键保留。
- **两边各自的 ID，加一列 `session_id`**（用户决定）。ID 换算不多花时间：biz 的每个操作本来就先读对话行，`session_id` 随行读出；回调方向由 `session.owner_id` 直接给出对话 ID，不用反查。两个值不同，传错层的 ID 时测试能发现。以后可以给一个对话换底层 session，对话 ID 不变。
- **跨模块不建外键**（用户决定，9.3.4 不改）。创建和删除的先后由 biz 在同一个事务里保证，并有测试覆盖：
  - 创建：先 `agentrun.Create` 拿到 session ID，再插入 `conversation`。
  - 删除：先删 `conversation`（`submission` 随之级联），再 `agentrun.Delete`（`turn`、`message`、`message_file`、`event`、`interaction` 随之级联）。
- 列的去向（拿不准的几列，用户确认）：

  | 原来对话行上的列                                    | 去向                                                                            |
  | --------------------------------------------------- | ------------------------------------------------------------------------------- |
  | `kind`                                              | biz：给用户看的种类，side 的规则也在 biz                                        |
  | `source_conversation_id`、`source_turn_id`          | platform 的 `source_session_id`、`source_turn_id`：fork 要复制历史、调原生 fork |
  | `create_status`、`create_error_*`                   | platform：fork 要等原生 fork 完成才算建好；main 直接 `ready`                    |
  | `side_instructions`                                 | platform 的通用列 `instructions`：每次启动、重开都要交给 agent                  |
  | `pending_interactions`                              | platform：交互记录在 platform                                                   |
  | `session_id`（运行句柄）                            | platform 的 `handle`                                                            |
  | 标题、置顶、归档、队列四列、`queue_count`、摘要两列 | biz                                                                             |

**契约**

`agentrun.Service` 管理持久化的 session。provider 进程的启动、发出、回调和句柄管理由 `agentrunimpl` 内部的运行时负责。

```go
Create(ctx, *CreateInput) (Session, error)
UpdateSettings(ctx, id string, patch SettingsPatch) (Session, SettingsPatch, error)
SetCwd(ctx, id, cwd string) (changed bool, err error)
Send(ctx, id string, in *SessionInput) (SendResult, error)
Answer(ctx, id, interactionID string, r Response) (AnswerResult, error)
Interrupt(ctx, id, turnID string) (Followup, error)
Append(ctx, id string, events []AppendEvent) ([]SessionEvent, error)
Delete(ctx, id string) (Followup, error)
Recover(ctx, id string) ([]SessionEvent, error)
ListRecoverable(ctx, ownerKind string) ([]Session, error)

Steer(ctx, id, turnID string, in *SessionInput) (Message, error)
ApplyPermission(ctx, id string, mode PermissionMode) error

Get(ctx, id string) (Session, error)
GetMany(ctx, ids []string) ([]Session, error)
ListTurns(ctx, id string, beforeIndex int64, limit int32) (TurnPage, error)
ReadTurn(ctx, id, turnID string) (TurnContent, error)
ListEvents(ctx, id string, afterSeq int64, limit int32) (EventPage, error)
Models(ctx, provider Provider) ([]Model, error)
Probe(ctx, provider Provider) (Runtime, error)

type Followup func(context.Context) error
type Observer interface {
    OnEvents(context.Context, *Session, []SessionEvent) error
}
Observe(ownerKind string, observer Observer)
```

- 写方法加入调用方的事务。调用方在提交和推送后执行 `Followup`。`Steer` 先与 provider 交互，再开自己的写事务并通知 `Observer`。`ApplyPermission` 只与 provider 交互，调用方再用 `UpdateSettings` 持久化设置。读方法可以加入调用方的读事务。
- `Session`、`Turn`、`Message`、`SessionInteraction`、`SessionEvent`、`Usage` 由 agentrun 定义，biz 用类型别名转发。已有的 JSON 字段和事件 payload 保持原样。
- `SessionInput` 携带文字、文件、路径、`SubmissionID`、需要关联到新轮次的 `ResumesInteractions`，以及 `ResetSettings`。biz 先用 `UpdateSettings` 保存提交覆盖项。发出任务用 `ResetSettings` 判断哪些被清空的字段需要恢复到 provider 默认值。
- `SendResult` 包含轮次、用户消息、session 快照、事件和发出动作。`AnswerResult` 包含已回答的交互、事件和送达动作。同一轮的 detached 交互全部结束时，还返回这些交互，供使用方组装续接输入。
- biz 把 `ErrStarted`、`ErrInteractionClosed` 和 `ErrInvalidResponse` 分别映射成 `201007`、`201008` 和 `201009`。这些业务码保持原有编号。

**和 9.3.4、9.3.6 的关系**（用户确认的例外）

- 9.3.6 规定 platform 只通过“一次执行的 sink”回送结果、不提供按种类登记的回调，回调里由 biz 开事务。session 是落库的，跨越 daemon 重启：agent 回调、回调出错补救这些时刻没有正在等待的发起者，只能按使用方的种类找接收者。所以 agentrun 用 `Observe(kind, o)` 按 owner 的种类登记，每个 session 的事件只回调给它所属种类的那一个 `Observer`（不是全局唯一的接收者），并且在 agentrun 的写入事务里同步回调，使用方加入这个事务写自己的表。
- 9.3.4 规定提交后的通知由开启事务的一方负责。agentrun 开的事务里，推送仍由使用方负责：topic 是业务上的名字。使用方在 `OnEvents` 里登记提交后的推送。
- 9.3.6“重启后 biz 的 Starter 标记中断”不变：biz 的 Starter 在自己的事务里调 `Recover`（见“启动恢复”）。
- agentrun 内部仍按 9.3.6 的 sink 规则接收各 provider 的结果；上面的例外只针对 agentrun 对使用方的回调。

**写入的两条路和回调**

| 写入从哪开始                                                                   | 谁开事务                        | 使用方怎么拿到事件                 |
| ------------------------------------------------------------------------------ | ------------------------------- | ---------------------------------- |
| 使用方调加入事务的方法（`Create`、`Send`、`Answer`、`Interrupt`、`Append` 等） | 使用方；agentrun 用 `InTx` 加入 | 方法的返回值；**不调 `Observer`**  |
| agentrun 自己（agent 回调、发出失败、中断收尾、`Steer`）                       | agentrun                        | 同一个事务里调 `Observer.OnEvents` |

- **为什么使用方自己调的不回调**：biz 在 `change` 里持有对话行，嵌套回调会改同一行，外层再保存就覆盖了回调的修改。返回值已经带着事件，不需要回调。
- **`OnEvents` 是事务里的最后一步**：agentrun 先保存 session 行和这批事件，再调回调。回调里可以调加入事务的方法（例如一轮结束后 `Send` 下一条），agentrun 在这些方法里重新读 session 行，不用内存里的旧值。
- **参数 `*Session` 只代表回调开始时的状态**。回调里调过 `Send` 等方法之后，要用它们返回的 `Session`，或者重新 `Get`；摘要（运行状态、待回答数）在 biz 的 `change` 收尾时按事务里最新的 session 算，不能用参数 `s` 算。现在的代码也是在 `commit` 时才算摘要，结束和下一轮在同一个事务里时，推送的状态是“运行中”。
- **回调只写库，不等待别的调用**（沿用 9.3.6 对 `Sink` 的规定）。回调返回错误时整个事务回滚，agentrun 按 9.3.22“回调自己出错”的做法另开事务把这一轮标成 `failed`，这次也调 `OnEvents`。
- 使用方的 `OnEvents` 按 `events` 里的类型做事。`biz/agentconversation` 的处理：
  - `turn.completed`：`completed` 时队列有下一条就 `Send`（开一轮）；`failed`、`interrupted` 时队列里还有消息就暂停，原因和现在一样：轮次的原因是 `202014`（daemon 重启）时用 `202014`，其他情况一律用 `201040` `queue_paused`；
  - `message.created`：更新预览；
  - `interaction.requested`、`interaction.resolved`：待回答数变了，重算摘要；
  - 以上都要推进 `list_seq` 并在提交后推送摘要；这批事件和 biz 追加的事件一起，按对话 ID 推送。

**提交之后的动作**

现在 biz 的 `commit` 用一个提交后回调，先推送事件和摘要，再放发出任务；`InterruptTurn`、`AnswerInteraction`、`DeleteConversation` 在送达 agent 后才返回，送达失败时把错误返回给请求方（9.3.21、9.3.22）。为了不改这些：

- 加入事务的方法不自己登记提交后的动作，而是把它作为 `Followup` 交给调用方。
- 使用方自己开的事务：提交后先推送，再按顺序执行收到的 `Followup`。`Answer`、`Interrupt`、`Delete` 的 `Followup` 在请求的 goroutine 里同步执行，错误返回给请求方（用不随请求取消、带超时的 ctx，和现在一样）；`Send` 的 `Followup` 只是把发出任务放进 `platform/asyncjobqueue`。
- agentrun 自己开的事务：`OnEvents` 里调用产生的 `Followup` 由使用方在它登记的提交后回调里执行，同样排在推送之后。
- `Interrupt` 的 `Followup` 送达时遇到 `ErrNoRunningTurn` 或 `ErrUnknownSession`，按 9.3.22“中断”排收尾任务并返回 `nil`；其他错误原样返回。`Delete` 的 `Followup` 忽略 `ErrUnknownSession`，其他错误原样返回。

**事件归谁写**

| 事件                                                                                                                                          | 谁写             |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `message.created`（用户消息、steer、agent 文字）、`turn.started`、`turn.completed`、`item.*`、`interaction.requested`、`interaction.resolved` | agentrun         |
| `conversation.updated`（标题、归档、设置）、`queue.updated`、`submission.updated`                                                             | biz，用 `Append` |

- 设置存在 session 上，但 `conversation.updated` 是对话的词：biz 调 `UpdateSettings` 拿到改了哪些字段，再 `Append` 一条 `conversation.updated`。设置覆盖随消息提交时，biz 先 `UpdateSettings` 再 `Send`，事件顺序和现在一样（`conversation.updated`、`message.created`、`turn.started`、取消 detached 交互的 `interaction.resolved`、`submission.updated`、`queue.updated`、首条消息的标题）。
- `seq` 由 agentrun 按 session 分配，biz 追加的事件也进这一串，前端看到的仍是一个连续的游标。
- 推送仍由 biz 做，topic 不变（`conversations`、`conversation/<conversation_id>`）：topic 是业务上的名字，agentrun 只知道 session ID。

**消息的提交 ID**

线上的 `Message` 带 `submission_id`（9.3.21）。现在读的时候靠 `message` 和 `submission` 连表得到，拆开后不能跨模块连表；写 `message.created` 时 agentrun 也要知道它。所以 `Send` 的 `Input` 带上调用方的 `SubmissionID`，agentrun 原样存进 `message.submission_id`、写进事件，不解释它。steer 和 agent 的文字没有提交，为空。迁移时从 `submission.message_id` 回填。

**原来 biz 里的代码去哪**（`biz/agentconversation/agentconversationimpl`，PR #42）

| 文件              | 去向                                                                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dispatch.go`     | agentrun：发出任务（启动或复用、`ErrUnknownSession` 重开、对齐权限、恢复默认设置、失败收尾）；任务的 key 改成 `session/<id>`                               |
| `callback.go`     | agentrun：记录条目和图片、轮次收尾、回调出错的补救、`Recover`。启动恢复的流程（`Starting`）留在 biz；收尾之后发下一条、暂停队列改由 biz 在 `OnEvents` 里做 |
| `events.go`       | agentrun：`seq`、`turn_seq`、`final`、条目的 `first_seq`；推送留在 biz                                                                                     |
| `commands.go`     | agentrun：`Steer`、`Interrupt`、收尾任务。biz 只做转换                                                                                                     |
| `interaction.go`  | agentrun：记录、取消、校验回答、送达。biz 保留 `continueDetached`：同一轮的 detached 交互都回答完后，走队列开新一轮，`Send` 带 `ResumesInteractions`       |
| `conversation.go` | agentrun：设置、对齐权限、改目录、删除 session。biz：创建、改名、归档、删除对话的先后                                                                      |
| `submission.go`   | agentrun：开一轮里的轮次、用户消息、`turn.started`、取消 detached 交互。biz：提交、排队、`sendNext`、`pauseQueue`、标题                                    |
| `read.go`         | agentrun：轮次、消息、事件、交互。biz：列表、摘要、队列，读时用 `GetMany` 合并 session 的字段                                                              |
| `service.go`      | 拆成两边各自的 `change`；biz 不再依赖 `platform/asyncjobqueue`                                                                                             |

- 9.3.22 的各种情况、状态流转、中断、steer、删除的规则都不变，只是执行方按上表换了。
- 列表的摘要里 provider、cwd、运行状态、待回答数来自 session：biz 按 `list_seq` 取出自己的行，在同一个读事务里 `GetMany`，在内存里合并。

**文件引用**

- 消息带的文件和 agent 产出的图片登记在 session 名下：`Owner{Kind: "session", ID: session id}`。种类写 `session`，不用暂定的模块名，免得改名时要改库里的数据。
- 排队中的提交带的文件仍登记在对话名下（`agentconversation`），受理时登记，删除对话时释放。
- 删除时两边各自 `Release`。没有引用的文件由清理任务删除（9.3.23，第一批之后）。

**错误码**（用户决定：轮次相关的移到 `202`）

| 原来（`201`）               | 现在（`202`）                             |
| --------------------------- | ----------------------------------------- |
| `201030` `no_running_turn`  | 用已有的 `202011` `agent_no_running_turn` |
| `201031` `turn_limit`       | 用已有的 `202012` `agent_turn_limit`      |
| `201032` `turn_interrupted` | 新增 `202013` `agent_turn_interrupted`    |
| `201041` `daemon_restarted` | 新增 `202014` `agent_daemon_restarted`    |

- biz 删掉这四个，直接返回 platform 的错误。重启造成的队列暂停，原因用 `202014`；`201040` `queue_paused` 留在 biz。
- `201007`、`201008`、`201009` 的号码不变，由 biz 从 agentrun 的哨兵错误换过来（见“契约”）。
- 号码变了，`make gen-codes` 重新生成 `shared/errs`、`docs/status-codes.md` 和 `packages/infra` 的 `status-codes`。前端有一处业务代码用到：`features/agent-conversation` 的 `conversation-command-manager.ts` 用 `StatusCode.noRunningTurn` 判断 steer 失败后改走提交，它和对应的测试要改成新名字。
- 旧号码 `201030`、`201031`、`201032`、`201041` 不再分配给别的意思（生成器没有保留号码的机制，靠这里记着）。

**启动恢复**（2026-11-21 修订：保持阶段 15 的单个事务）

阶段 15 对每个对话用一个事务恢复：结束正在跑的轮次、把待回答的交互标成 detached、暂停还有消息的队列，提交时只推进一次 `list_seq`、推送一条已经暂停的摘要。拆成 agentrun 和 biz 两个事务会推进两次 `list_seq`，中间还多推一条队列没暂停的摘要，所以由使用方驱动：

- agentrun 的 Starter 不写库，也不回调。session 的 `handle` 留到 `Recover` 时清空；运行时在内存里本来就是空的，没恢复的 session 再 `Send` 会得到 `ErrUnknownSession`，按 9.3.22 重开。
- `ListRecoverable(kind)`：这个种类里有 `handle` 或有正在跑的轮次的 session，对应现在 `RecoveryConversations` 里 `session_id IS NOT NULL OR active_turn_id IS NOT NULL` 这一半。
- `Recover(id)` 是加入调用方事务的方法，不调 `Observer`：清空 `handle`；`pending` 的交互 `detached` 改为 1；有正在跑的轮次时标成 `interrupted`（原因 `202014`），清掉 `active_turn_id`，写 `turn.completed`，不取消交互。返回写入的事件。
- biz 的 Starter 取 `ListRecoverable("agentconversation")` 对应的对话和 `queue_count > 0` 的对话。每个对话一个 `change` 事务，先 `Recover`，再以 `202014` 暂停非空队列、推进队列版本并写 `queue.updated`。只有结束了运行中的轮次或暂停了非空队列，才推进一次 `list_seq` 并推送一条摘要。仅清理空闲对话的旧 `handle` 时保留原来的 `list_seq`。
- 启动顺序仍是 agentrun 在 biz 之前；以后的使用方（智能体）同样在自己的 Starter 里调 `Recover`。每个种类都要这样做，agentrun 不替使用方兜底。

**数据库切换 `0004`**

阶段 16 落地时尚无用户。正式目录的 `0004_agent_session.sql` 先删除旧对话子表和父表，再创建 session、对话及各自的子表，清理旧对话的文件引用并重置对话列表游标。已有开发库的旧对话、历史和提交队列会清空。其余模块的表保留。新建对话时，对话和 session 分配各自的 ID。

已提交的 `0003` 和早期暂存的 SQL 受 `GO-MIGRATE` 保护。暂存目录的脚本保留为分阶段提交记录，迁移器和 sqlc 都只读取正式目录。

**以后**

- fork：`Fork` 放在 agentrun（复制历史、调原生 fork、`source_session_id`）；side 的规则放 biz，`instructions` 交给 agentrun。
- 智能体：第一批的扩展（HOME、启动配置、附加上下文、全局技能）见 9.3.26。不允许提问、用量补全、输出截断、派活用的回调，随委派再定。

**待定**

- 模块名 `agentrun` 是暂定的。智能体模块已定名 `biz/agent`，现在的 `biz/agent` 改名为 `biz/provider`（9.3.26）。
- `Observer` 现在只有一个方法。以后使用方要区分更多时机（例如创建完成），再加方法还是继续按事件类型分，到时定。

#### 9.3.25 以后的设想：助理和智能体（2026-11-21，只定方向）

目标是让用户不用了解智能体，只和助理打交道，活也干得更好。这也是 BatonAI（指挥棒）这个名字的本意。本节只记方向，细化时再拆成具体的小节和阶段。

**角色**

- **助理**（编排者，“队长”）：用户配置一个或多个，每个助理有自己的团队，团队由多个智能体组成。助理本身是一个 Claude Code 或 Codex 会话；派给谁、怎么派，由它自己的模型决定，也可以调 jev（一个做决策的小模型 API）。
- **智能体**（worker）：带指令、技能、MCP、记忆和模型设置的执行者，定义对齐 multica。
- **对话框模式**：在 agent 界面的对话框里聊天，结合用户的上下文决定用哪些智能体。它被看作一个默认助理，团队是全部智能体。

**已定的方向**

1. 助理派完活就结束本轮；智能体完成后回调通知助理，由 daemon 开助理的下一轮。助理不占着轮次等结果，否则会撞上并发上限。
2. 智能体的授权和提问交给助理处理。人只对接助理，助理需要时在它和用户的对话里问。
3. 用户能看到助理和每个智能体的上下文，可以在智能体原来的 session 里直接续聊。对同一个 session，助理派活和用户续聊互斥。
4. 上下文包括记忆、项目、代码和历史对话。
5. 助理验收智能体的产出，不合格就打回重做，或者换一个智能体。

**先打基础，再往上叠**

1. agentrun 的扩展：把运行配置交给命令行（指令、环境变量、命令行参数、技能目录、MCP、关闭自带记忆）；超出并发上限时排队等待；daemon 给智能体提供工具的通道（loopback 上的 MCP 或命令行，每个 session 一个凭证）。派活、回答智能体、读写记忆都靠这个通道。
2. 智能体：定义、技能、MCP、记忆，能独立执行一个任务。
3. 任务树：父子关系、完成后通知上级、交互转给上级、连带取消、重启恢复、重派和改派。
4. 助理：团队、派活和验收用的工具、助理自己的记忆；对话框入口就是默认助理。
5. 查看任意 session，并在里面续聊。
6. 上下文增强：项目、代码、历史对话检索。

每一层只依赖下面的层，可以单独验收。“助理”“智能体”“任务”这几个词在细化时再写进 9.8。对话模块的约束（9.3.22“主控 / worker”）不变：它不假设驱动它的是界面上的用户。

#### 9.3.26 智能体（第一批，2026-11-22 确认）

本节细化 9.3.25 的前两层：agentrun 的扩展和智能体。智能体是用户自己建的实体，带指令、技能、MCP、记忆和模型设置，用户直接和它聊天。系统不预置智能体。数据结构对齐 multica，去掉云端和多人协作的字段（逐项见“和 multica 的不同”）。界面见 9.10 和 design.md 的「智能体页面」。

**范围**

- 做：
  - agentrun 支持自定义 provider HOME 和启动配置；
  - 智能体的定义（新建、编辑、归档）；
  - 技能；
  - 记忆和记忆 MCP 服务；
  - 和智能体对话；
  - 对应的 RPC。
- 不做：
  - 界面；
  - 委派、助理、团队（`agent_member`）；
  - 项目，以及记忆的项目一层；
  - MCP 库；
  - 技能版本和技能导入；
  - 复制智能体；
  - 对话的排队、fork、side；
  - 对话里“已记住”的提示；
  - 用 Claude 钥匙串登录的用户（见“已知限制”）。

**模块**

| 模块                          | 内容                                                                                                                                                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform/agentrun`           | 加 session 的 `home`、启动配置 `Launch`（含技能）、附加上下文 `Context`、全局技能列表；适配器负责“继承后覆盖”和技能落盘；带 HOME 的 Codex 对话各用一个 app-server                                                                            |
| `platform/agentmemory`        | 记忆的文件存储：条目的读写和列表、`MEMORY.md` 索引、全文索引、回收站和 30 天的定时清理、同一个智能体的写入串行、每个对话的快照文件。不知道记忆的业务规则                                                                                     |
| `platform/credential`         | 本机密钥文件，以及用它做的 HMAC 签名和校验                                                                                                                                                                                                   |
| `biz/agent`                   | 新的智能体模块：智能体、技能、记忆的规则、智能体的对话。业务状态码前缀 `206`                                                                                                                                                                 |
| `biz/provider`                | 现在的 `biz/agent`（provider 和模型的目录）改名而来，行为不变，前缀 `205` 跟着走。proto 的 `AgentService` 改名 `ProviderService`（`ListProviders`、`ListModels`），`app/agent` 改名 `app/provider`，前端的 `agent-data` 改名 `provider-data` |
| `platform/store/agent`        | 智能体模块的表，约定只有 `biz/agent` 的实现引用                                                                                                                                                                                              |
| `app/agent`                   | 智能体、技能、记忆、对话四个 RPC 服务，以及给记忆 MCP 子命令用的内部服务                                                                                                                                                                     |
| daemon 的 `mcp memory` 子命令 | stdio MCP 服务，由 Claude Code 或 Codex 启动，把 MCP 调用转成 daemon 的 RPC，不含业务逻辑                                                                                                                                                    |

- 技能、记忆和智能体放在同一个 biz 模块。biz 之间不能互相引用；分开的话，启动智能体时要由 app 先取技能再交给智能体模块。以后确有需要再拆。
- `biz/agent` 自己不读写文件：技能随 `Launch` 交给 agentrun 落盘，记忆交给 `platform/agentmemory`，密钥交给 `platform/credential`。按 9.3.2，数据访问和需要锁、生命周期的资源都在 platform。
- 智能体只引用 agentrun 的 session ID，不建外键（9.3.24）。

**agentrun 的扩展（阶段 17）**

```go
type CreateInput struct {
	Owner        Owner
	Provider     Provider
	Cwd          string
	Home         string // 空：用系统默认；创建后不能改，恢复会话必须用同一个目录
	Settings     Settings
	Instructions string
}

type SessionInput struct {
	Text                string
	Context             string  // 只随本轮输入交给 provider；daemon 不写入消息或事件
	Launch              *Launch // 这一轮要启动进程时用的配置
	Files               []FileRef
	Paths               []PathRef
	SubmissionID        string
	ResumesInteractions []string
	ResetSettings       SettingsPatch
}

// Launch 是启动 provider 进程时用的配置，调用方每次发送都带上。
type Launch struct {
	Instructions         string // 有 Launch 时替代 session 上存的 instructions
	Env                  map[string]string
	Args                 []string
	MCPServers           []MCPServer
	AllowedTools         []string // 不用确认就能调用的工具
	DisabledRuntimeSkills []string // 关掉的全局技能名
	Skills               []Skill  // 智能体启用的技能，由适配器写进 HOME
}

type Skill struct {
	Name, Description, Content string
	Files                      []SkillFile // 技能目录里 SKILL.md 以外的文件
}
type SkillFile struct{ Path, Content string }
type RuntimeSkill struct{ Name, Description, Path string } // Path 指向 SKILL.md

// Service 新增：保存智能体时校验参数和环境变量有没有占用保留项。
ValidateLaunch(provider Provider, launch *Launch) error

type Session struct { /* …现有字段… */ Home string }

// Service 新增：本机的全局技能，供界面显示和开关。
RuntimeSkills(ctx context.Context, provider Provider) ([]RuntimeSkill, error)
```

- 不带 `Home` 和 `Launch` 时，行为和现在完全一样，普通对话不受影响。
- 需要写配置或落盘技能的启动选项使用独立 `Home`。Claude 的进程参数和环境变量可在现有 HOME 下按进程生效。Codex 的进程级配置随独占 app-server 启动。
- `Launch` 不存库。daemon 重启后 provider 进程都已退出，只有发送时才会重新启动，而发送总会带上最新的 `Launch`。
- **配置变了就重启进程**：agentrun 为每个运行句柄记下启动时 `Launch` 的指纹，指纹覆盖整个 `Launch`，包括技能的内容。发送时如果指纹变了，就先关掉这个对话的进程，再用 `native_ref` 恢复启动。发送前已经检查过没有正在运行的轮次，所以不会打断别的轮次。用户改了智能体的指令、技能或 MCP 后，下一轮立即生效，对话历史不丢，代价是这一轮要多等几秒。
- **恢复后的指令**：
  - Claude Code 会在首次请求时记录系统提示快照，恢复时继续使用这份快照，包括其中由 `--append-system-prompt` 附加的指令。带 `Home` 或 `Launch` 的会话在 CLI 支持时加上保留参数 `--system-prompt-snapshot off`，每次请求重新生成系统提示，已有快照的会话也适用。适配器按可执行文件路径缓存 `--help` 的检测结果。旧版不支持时沿用原有行为，并记录原因；普通对话沿用原有快照行为。
  - Codex 的 `thread/resume` 和 `thread/fork` 会接收新的 `developerInstructions`，但历史里的 developer 消息仍带着旧指令。适配器在指令变更后、发出下一轮前用 `thread/inject_items` 追加一条 developer 消息，说明新指令取代旧指令。清空指令时只说明旧指令已失效。追加成功后，指令摘要随 `session.updated` 存入 `native_ref`，只改技能或 daemon 恢复时若摘要相同就跳过追加。旧引用缺少摘要时，带 `Home`、`Launch` 或非空指令的会话补写一次，普通无指令对话继续使用原有行为。按指定轮次 fork 时，源引用的摘要可能晚于截取位置，因此有指令配置的 fork 会补写。追加失败则打开会话失败。
- **运行中拒绝发送**：现在的 `Send` 不检查有没有正在运行的轮次，会直接覆盖 `active_turn_id`。改成在事务里检查，有就返回 `ErrBusy`，并加上业务状态码 `202015`（`agent_session_busy`）。普通对话只在空闲时发送，不受影响。
- `Context` 以空行与 `Text` 分开，拼在这一轮发给模型的输入末尾。agentrun 只把 `Text` 写进 `message` 和相应事件；provider 按自己的机制记录原生历史。`Steer` 也接收 `SessionInput`，但不接受 `Launch` 和 `Context`，带了就返回 `ErrInvalid`。
- **环境变量的优先级**：从低到高依次是 daemon 自己的环境变量（去掉嵌套标记，和现在一样）、本机配置里继承来的登录变量、`Launch.Env`。所以智能体可以用 `custom_env` 换一个 API Key。
- **保留项**：每个 provider 有一张保留参数表和保留变量表，和 multica 的屏蔽表对齐，例如 `--resume`、`--session-id`、`--mcp-config`、`--allowedTools`、`--permission-mode`、`--append-system-prompt`、`CLAUDE_CONFIG_DIR`、`CODEX_HOME`、`BATONAI_*`。只检查 `Launch.Env` 和 `Launch.Args`，`MCPServers` 里各服务自己的 `Env` 不在此列。`Launch` 用到保留项时，`Send` 返回 `ErrInvalid`；`biz/agent` 在保存智能体时先调 `ValidateLaunch` 检查，同时拒绝 `mcp_config` 里名为 `batonai_memory` 的服务。
- **Codex 的进程**：不同对话的对话 ID 和令牌不同，`custom_env`、`custom_args` 也只能按进程生效，所以带 HOME 的 Codex 对话各用一个 app-server。它和 Claude 的进程一样计入空闲进程上限，空闲后回收。不带 HOME 的普通对话仍然共用一个全局 app-server。
  - 现在的回收器按适配器判断是不是“一个对话一个进程”（`adapter.ProcessPerSession`）。Codex 两种都有，连接通过 `OwnsProcess` 报告是否独占进程；回收独占的 Codex 连接时，一起停掉它的 app-server；适配器的 `Stop` 停掉所有 app-server。
  - `config.toml` 只写同一个智能体共用的部分；
  - MCP 服务的 `Env`（比如记忆服务的对话 ID、令牌、daemon 地址）按对话不同：适配器把它们提升为这个 app-server 的环境变量，再在 `config.toml` 里用 `[mcp_servers.<name>] env_vars = [...]` 转给对应的服务。同一 app-server 的环境变量名只能有一个值，配置对同一名字指定不同值时启动失败；
  - `custom_env` 是这个 app-server 的环境变量，`custom_args` 加在它的命令行上。
- 同一个 HOME 里写配置、技能和软链接，由适配器按 HOME 加锁，在启动进程时完成。
- 智能体模块的 Starter 在启动时调 `ListRecoverable("agent")` 和 `Recover`，和 9.3.24 的规则一致。

**继承后覆盖**

智能体在自己的 HOME 里运行：本机的配置只按白名单继承，然后叠加智能体自己的设置。哪些要继承、怎么继承，是 provider 的知识，放在适配器里；智能体模块只提供 `Launch`。本机目录（`~/.claude`、`~/.codex`、`~/.agents`）的位置可以通过适配器的配置注入，方便测试。

|                        | Claude Code                                                                                                                                                                                                                                                 | Codex                                                                                                                                                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HOME                   | `CLAUDE_CONFIG_DIR=<home>`                                                                                                                                                                                                                                  | `CODEX_HOME=<home>`；每个对话一个 app-server（见上文）                                                                                                                                                                                                                              |
| 登录                   | 每次启动时从本机 `~/.claude/settings.json` 的 `env` 里按白名单读出登录和代理变量（`ANTHROPIC_*`、`CLAUDE_CODE_USE_*`、`HTTP_PROXY`、`HTTPS_PROXY`、`NO_PROXY`；本机用的是 `ANTHROPIC_BASE_URL`、`ANTHROPIC_AUTH_TOKEN`），作为进程环境变量传入，不写进 HOME | `auth.json` 用软链接指向 `~/.codex/auth.json`。不能复制：刷新令牌会轮换，两份会互相作废。刷新时 Codex 通过软链接改写本机的 `auth.json`，这和用户直接用 Codex 时一样                                                                                                                 |
| 配置                   | 写 `settings.json`：`autoMemoryEnabled: false`                                                                                                                                                                                                              | 每次启动按白名单重新生成 `config.toml`：model、model_reasoning_effort、model_reasoning_summary、service_tier、personality，以及本机配置了的 model_provider(s)、openai_base_url、chatgpt_base_url、forced_login_method、cli_auth_credentials_store；加 `[features] memories = false` |
| 不继承                 | hooks、权限、状态栏、MCP、全局指令                                                                                                                                                                                                                          | notify、hooks、marketplaces、plugins、projects、tui、desktop、本机的 MCP、`.env`、`AGENTS.md`                                                                                                                                                                                       |
| 智能体的 MCP           | `--mcp-config`；免确认的工具用 `--allowedTools`                                                                                                                                                                                                             | 写进 `[mcp_servers.<name>]`；免确认的工具在 `[mcp_servers.<name>.tools.<tool>]` 下设 `approval_mode = "approve"`                                                                                                                                                                    |
| 全局技能               | `~/.claude/skills` 下的技能逐个软链接进 `<home>/skills/`                                                                                                                                                                                                    | `~/.codex/skills` 下的逐个软链接进 `<home>/skills/`；`~/.agents/skills` 由 Codex 按系统 `$HOME` 自己找到                                                                                                                                                                            |
| 关掉的、重名的全局技能 | 不建软链接，已有的删掉                                                                                                                                                                                                                                      | 不建软链接，已有的删掉；`~/.agents/skills` 里的用 `[[skills.config]] path = "<绝对路径>/SKILL.md"`、`enabled = false` 禁用                                                                                                                                                          |
| 会话记录               | `<home>/projects/`                                                                                                                                                                                                                                          | `<home>/sessions/`                                                                                                                                                                                                                                                                  |

- Codex 会在每个 HOME 的 `skills/.system` 自动安装内置技能。适配器列出本机的内置技能，并在需要禁用时使用新 HOME 下对应的 `SKILL.md` 路径。
- 重名时智能体自己的技能优先（用户决定）。
- 系统的 `$HOME` 不改，否则 git、ssh 等所有读 `$HOME` 的工具都会受影响。

**目录**

```
<data>/agents/<agent_id>/
  home/claude/                       Claude Code 的 HOME
  home/codex/                        Codex 的 HOME
  memory/                            记忆（见“记忆”）
  sessions/<agent_session_id>/       每个对话的记忆快照
```

两个 provider 分开放，智能体改了 provider 也不会互相干扰。

**表**

agentrun 一侧（迁移 `0005`）：

```sql
ALTER TABLE session ADD COLUMN home TEXT;
```

智能体一侧（迁移 `0006`，`platform/store/agent`）：

```sql
CREATE TABLE agent (
  id                      TEXT PRIMARY KEY,
  name                    TEXT NOT NULL UNIQUE,
  description             TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 255),
  avatar                  TEXT,                         -- 文件 ID（file_ref 的 owner_kind = 'agent'），或 'emoji:<表情>'
  provider                TEXT NOT NULL,
  instructions            TEXT NOT NULL DEFAULT '',
  model                   TEXT,                         -- 空：provider 的默认值
  reasoning_effort        TEXT,
  service_tier            TEXT,
  permission_mode         TEXT NOT NULL DEFAULT 'default',
  custom_env              TEXT NOT NULL DEFAULT '{}',   -- JSON 对象
  custom_args             TEXT NOT NULL DEFAULT '[]',   -- JSON 数组
  mcp_config              TEXT,                         -- {"mcpServers":{...}}，空表示没有
  conversation_starters   TEXT NOT NULL DEFAULT '[]'
    CHECK (json_type(conversation_starters) = 'array' AND json_array_length(conversation_starters) <= 3),
  disabled_runtime_skills TEXT NOT NULL DEFAULT '[]',   -- 关掉的全局技能名
  max_concurrent_tasks    INTEGER NOT NULL DEFAULT 6,   -- 保留，第一批不用
  archived_at             INTEGER,
  created_at              INTEGER NOT NULL,
  updated_at              INTEGER NOT NULL
);

CREATE TABLE skill (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  content     TEXT NOT NULL DEFAULT '',     -- SKILL.md 的正文，不含 frontmatter
  config      TEXT NOT NULL DEFAULT '{}',   -- 保留，第一批不用
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE skill_file (
  id         TEXT PRIMARY KEY,
  skill_id   TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  path       TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (skill_id, path)
);

CREATE TABLE agent_skill (
  agent_id   TEXT NOT NULL REFERENCES agent(id) ON DELETE CASCADE,
  skill_id   TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  enabled    INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (agent_id, skill_id)
);
CREATE INDEX agent_skill_skill ON agent_skill (skill_id);

CREATE TABLE agent_session (
  id                   TEXT PRIMARY KEY,
  agent_id             TEXT NOT NULL REFERENCES agent(id),
  session_id           TEXT NOT NULL UNIQUE,  -- agentrun 的 session.id，只是 ID 引用
  title                TEXT NOT NULL DEFAULT '',
  archived             INTEGER NOT NULL DEFAULT 0,
  last_message_preview TEXT NOT NULL DEFAULT '',
  created_at           INTEGER NOT NULL,
  list_seq             INTEGER NOT NULL DEFAULT 0,  -- 列表的增量游标，和 conversation 一样
  updated_at           INTEGER NOT NULL
);
CREATE INDEX agent_session_list     ON agent_session (agent_id, archived, updated_at);
CREATE INDEX agent_session_list_seq ON agent_session (list_seq);

CREATE TABLE agent_session_list_counter (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  last_seq INTEGER NOT NULL DEFAULT 0
);
INSERT INTO agent_session_list_counter (id) VALUES (1);
```

`conversation_starters` 的元素在阶段 19 改成 `{"label", "prompt"}`（迁移 `0022`，见 9.10.10）。

- 对话列表照 `conversation` 的做法：每次变化推进一次 `list_seq` 再推送，断线后按游标补齐。

- 同一个模块的表之间建外键，跨模块只存 ID。
- 智能体只能归档、不能删除，所以 `agent_session.agent_id` 不级联。
- 记忆存成文件，不建表；MCP 令牌现算，不建表。

**和 multica 的不同**

| 地方                    | multica                                                                                                                             | 这里                                | 原因                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------- |
| 云端和多人字段          | workspace_id、owner_id、visibility、runtime_*、status、archived_by、kind / system_key、composio、plugin_installation_id、created_by | 去掉                                | 本地单用户；没有运行环境、内置智能体和插件  |
| 名字唯一                | 工作区内唯一                                                                                                                        | 全局唯一                            | 没有工作区                                  |
| 推理强度                | `thinking_level`                                                                                                                    | `reasoning_effort`                  | 和 session 表、9.8 一致，创建对话时直接复制 |
| `permission_mode`       | 谁能调用这个智能体（private / public_to）                                                                                           | 新对话默认的权限档位                | 同名不同义                                  |
| 头像                    | `avatar_url`，表情也编码在里面                                                                                                      | `avatar`：文件 ID 或 `emoji:<表情>` | 上传的头像走 `file_ref`（9.3.23）           |
| `provider`              | 由运行环境决定                                                                                                                      | 新增一列                            | 没有运行环境这一层                          |
| 任务令牌                | `task_token` 表                                                                                                                     | 不建表，现算 HMAC                   | 见“记忆 MCP 服务”                           |
| `skill_version`、MCP 库 | 有                                                                                                                                  | 第一批没有                          | 范围                                        |
| 记忆的项目一层          | `project/<项目目录>/`                                                                                                               | 只有 `project/general/`             | 第一批不做项目                              |
| 智能体的执行            | 任务队列（`agent_task_queue`）                                                                                                      | 对话（`agent_session`）             | 第一批只有对话，任务随委派再定              |

**技能**

- 名字只用小写字母、数字和 `-`，最长 64 个字符。名字同时是目录名，也是两个 CLI 对技能名的要求。
- `skill_file.path` 是技能目录里的相对路径：不能是绝对路径，不能含 `..`，`SKILL.md` 保留。
- 第一批只能在界面里新建（名字和描述，正文为空）。
- `SetAgentSkills` 整体替换技能 ID 列表，仍挂着的技能保持原开关，新挂的技能默认启用；`SetAgentSkillEnabled` 单独暂停或恢复一个技能。
- `UpdateSkill` 可独立修改正文；附属文件列表省略时保留原值，传入列表时整体替换，传空列表时清空。
- 删除一个已经挂上的技能：允许，会从所有智能体上取下。界面在确认时列出受影响的智能体。
- **落盘**：数据库是唯一的来源，HOME 里的文件是运行时生成的。智能体模块每次发送时把启用的技能放进 `Launch.Skills`，适配器在启动进程时、持有这个 HOME 的锁写入：
  - 每个技能写到 `<home>/skill-versions/<name>-<内容哈希>/`：`SKILL.md` 由 name、description 生成 frontmatter，再拼上 `content`；附属文件照 `skill_file` 写；
  - `<home>/skills/<name>` 是指向当前版本的软链接，先建临时软链接再改名替换，替换是原子的。目录不能直接改名覆盖非空目录，所以用软链接；
  - `<home>/.batonai-skills.json` 记下自己建过哪些技能链接和全局技能链接。清理时只删清单里的，不碰别的文件；
  - 旧版本目录在这个 HOME 下没有存活的 provider 进程时删除（不论有没有轮次在跑），以免进程读到一半被删。空闲的进程被回收后，下一次启动时清理。

**记忆**

存储和行为对齐 multica，只有读写方式改成 MCP 工具。文件的读写、索引、回收站、按智能体串行在 `platform/agentmemory`；分类、路径、长度这些规则，以及快照和提醒的内容，在 `biz/agent`。

- **目录**：`<data>/agents/<agent_id>/memory/`，结构如下：
  - `MEMORY.md`：索引，自动生成，只读；
  - `feedback/<slug>.md`、`reference/<slug>.md`、`project/general/<slug>.md`；
  - `.trash/`：删除的条目在这里保留 30 天；
  - `.batonai/index.db`：SQLite FTS5 的全文索引，可以从文件重建。
- **一条记忆**：Markdown 文件，frontmatter 有 title、description、created_at、updated_at、source（写入它的对话，或 `user`）。和 multica 一样：title 1–100 个字符、description 1–200 个字符，都只能一行；正文不能为空，最多 8KB。slug 是 `^[a-z0-9][a-z0-9-]{0,63}$`。
- **回收站的清理**：删除超过 30 天的条目，由 `platform/agentmemory` 启动时及其后的每日清理执行（常驻工作只在 platform）。
- **写入规则**：
  - 路径要校验，目录里的任何一层都不能是软链接；
  - `update` 为假时，路径已存在就拒绝；
  - 界面保存时带上读到的 `updated_at`，智能体在这期间改过就冲突，界面要重新读；
  - 同一个智能体的写入串行。
- **交给模型**：
  - **记忆说明**：沿用 multica 的英文模板，命令换成下面的工具名。说明里有用法和索引快照，接在智能体的指令后面，作为 `Launch.Instructions`。
  - **索引快照**：最多 8KB，超出时先去掉最旧的条目。对话第一次发送时生成，存到 `sessions/<agent_session_id>/memory_snapshot.json`；之后这个对话一直用这份，进程重启、恢复会话也不变，这样提示缓存不会失效。首次发送回滚时，下次首次发送重新生成索引；之后缺失或读坏的快照按失败处理。
  - **指令**：智能体自己的指令总是用最新的，只有记忆快照固定（和 multica 一致）。
  - **变更提醒**：每次发送时，算出快照文件里记下的“已告知”状态与按同样大小上限生成的当前索引的差别，渲染成 `<system-reminder>`（新增 `+`、修改 `~`、删除 `-`），放进 `Context`。`Send` 提交成功后才更新已告知的状态，发送失败时这次提醒留到下一次。
  - **失败时降级**：读不到记忆或快照时，和 multica 一样照常发送，记忆说明里的索引写成 `(unavailable)`，并记一条警告日志。
- **关掉 CLI 自带的记忆**：Claude 用 `autoMemoryEnabled: false`，Codex 用 `features.memories = false`。
- **界面的读写**走普通 RPC，来源记为 `user`。

**记忆 MCP 服务**

- **连接方式**：stdio。智能体启动时，`Launch.MCPServers` 里有一项 `batonai_memory`，命令是 daemon 程序自己的 `mcp memory` 子命令。
  - 子命令从环境变量拿到 daemon 的地址（`BATONAI_ENDPOINT`，来自 `httpserver` 的 `Addr()`）、证书指纹（`BATONAI_CERT_SHA256`，来自 `Certificate()`）、对话 ID（`BATONAI_AGENT_SESSION`）和令牌（`BATONAI_TOKEN`），通过 HTTPS 连回 daemon，像 Electron 一样只信任这一张证书。子命令从未通过验证的首次 TLS 握手获取证书，核对指纹后将这张证书作为唯一信任根。令牌随通过验证的 HTTPS 请求发送。
  - daemon 的端口每次启动都会变。daemon 重启后 provider 进程都已退出，下次启动时会带上新的地址。
  - `main` 像现在的 supervisor 子命令一样，在解析参数之前分派 `mcp memory`：不拿数据目录的锁，也不要求 `BATONAI_DAEMON_TOKEN`。
  - `app/server` 给 `MemoryToolService` 单独注册一条路由，不经过 Bearer 中间件，只检查 Host；令牌由 `biz/agent` 校验（app 不直接调 platform，9.3.23）。
- **为什么不用别的方式**：
  - daemon 只有自签名、`CA:FALSE` 的 HTTPS 接口，两个 CLI 都不认这张证书（Node 默认会拒绝，见 V6.7）；
  - 另开一个纯 HTTP 端口，又违背 daemon 只走 HTTPS 的原则；
  - stdio 是两个 CLI 支持得最好的 MCP 方式。
- **工具**：

  | 工具            | 参数                                             | 对应 multica                      |
  | --------------- | ------------------------------------------------ | --------------------------------- |
  | `memory_list`   | 无（第一批没有项目，不需要 multica 的 `--all`）  | `multica memory list`             |
  | `memory_read`   | `path`                                           | `multica memory read`             |
  | `memory_search` | `query`                                          | `multica memory search`           |
  | `memory_write`  | `path`、`title`、`description`、`body`、`update` | `multica memory write [--update]` |
  | `memory_delete` | `path`                                           | `multica memory delete`           |

- **免确认**：五个工具放进 `Launch.AllowedTools`。Claude 用 `--allowedTools mcp__batonai_memory__<工具>`，Codex 每个工具设 `approval_mode = "approve"`。用户不会被问“是否允许写记忆”。
- **鉴权**：
  - daemon 的数据目录里有一个随机密钥文件，权限 0600，第一次启动时生成，由 `platform/credential` 管理；
  - 令牌是 `HMAC(密钥, agent_session.id)`，由智能体模块在启动配置里通过 `env` 交给子命令；
  - daemon 收到请求时，app 把令牌原样交给 `biz/agent`，由它通过 `platform/credential` 校验，再由 `agent_session.id` 查出智能体。接口里没有 `agent_id` 参数，一个令牌只能读写一个智能体的记忆；
  - 对话删除后查不到 `agent_session`，令牌自然失效。
  - 智能体能读到自己进程的环境变量，也就能看到这个令牌。但令牌能做的事本来就是它被允许做的，multica 的任务令牌同样放在环境变量里。
- **分层**：
  - 内部 RPC 服务在 app 层，不认界面的 Bearer 令牌，只把 HMAC 令牌交给 `biz/agent` 校验；
  - 规则在 `biz/agent`；
  - 子命令只做 MCP 和 RPC 之间的转换。

**对话**

和智能体聊天由 `biz/agent` 自己负责，不经过 `biz/agentconversation`。那个模块只管不选智能体的普通对话（用户决定）。

- **新建**：
  - 用户选一个工作目录。第一次发送前可以改；发送之后不能改：agentrun 的 `SetCwd` 返回 `ErrStarted`，而且 Claude 按目录存会话记录，改了就恢复不了。这和普通对话的 `201007` 一致，智能体模块返回 `206` 的“目录已锁定”；
  - 在一个事务里调 `agentrun.Create` 并写一行 `agent_session`：Owner 是 `{agent, agent_session.id}`，Home 是这个智能体当前 provider 的目录；
  - 模型、推理强度、服务档位、权限档位只在这时从智能体复制，之后以对话自己的设置为准；
  - 不发消息，第一次发送时才启动进程。
- **发送**：
  1. 检查智能体没有归档。是否有正在运行的轮次由 `agentrun.Send` 在同一个事务里检查（`202015`）。没有排队，运行中要先停下，或者用 steer 插话；
  2. 准备记忆快照和变更提醒；
  3. 组装 `Launch`：
     - 指令：智能体的指令，加上记忆说明；
     - 环境变量：`custom_env`；
     - 命令行参数：`custom_args`。对话的 provider 和智能体现在的 provider 不同时（智能体建对话后换了 provider），不带 `custom_args`，因为参数只对原来的 provider 有意义；
     - MCP：`mcp_config` 里的服务，加上 `batonai_memory`（它的 `Env` 里有 daemon 地址、证书指纹、对话 ID 和令牌）；
     - 免确认的工具：五个记忆工具；
     - 技能：启用的技能和附属文件；
     - 关掉的全局技能：`disabled_runtime_skills`。
  4. 调 `agentrun.Send`，提交后更新记忆的已告知状态；
  5. 如果是第一条消息，用消息开头生成标题，不调模型。
- **回调**：构造时 `Observe("agent", …)`。在 agentrun 的事务里更新 `agent_session` 的 `last_message_preview` 和 `updated_at`，推进 `list_seq`，提交后推送对话列表的变化。这一轮的事件推到 `agent-session:<agent_session_id>`，列表的更新和删除推到 `agent-sessions`（按 9.3.24，推送由使用方负责）。
- **其他操作**：
  - 改标题、归档；
  - 改设置、改工作目录；
  - steer、中断、回答交互：先检查对话属于这个智能体，再转给 agentrun。
  - 回答 detached 的交互（daemon 重启后留下的）会开新的一轮，走 `Send` 加 `ResumesInteractions`。这条路径和发送一样：检查智能体没有归档，组装 `Launch` 和 `Context`。
- **删除**：
  - 在一个事务里删掉 agentrun 的 session 和 `agent_session` 这一行，提交后通过 `platform/agentmemory` 删掉这个对话的快照文件；
  - 它写过的记忆保留：记忆属于智能体，不属于对话。
- **智能体归档后**：定义、已有的对话和记忆可读。要编辑智能体及技能挂载、改写记忆、操作已有对话或新建对话，先恢复智能体。

**接口（草案）**

```
智能体  CreateAgent / UpdateAgent / ArchiveAgent / RestoreAgent / GetAgent / ListAgents(archived)
技能    CreateSkill / UpdateSkill（正文和文件的增删改）/ DeleteSkill / GetSkill / ListSkills（带使用它的智能体）
        SetAgentSkills / SetAgentSkillEnabled / SetDisabledRuntimeSkills / ListRuntimeSkills(provider)
记忆    GetMemoryIndex / ListMemory / ReadMemory / SearchMemory / WriteMemory / WriteMemoryDocument / DeleteMemory
        ListTrash / ReadTrash / RestoreMemory / ClearMemory
对话    CreateSession(agent_id, cwd) / ListSessions(agent_id, archived, after_list_seq) / GetSession
        ListSessionTurns / ListSessionEvents / UpdateSession(title, archived)
        UpdateSessionSettings / SetSessionDirectory / DeleteSession
        Send / SteerSession / Interrupt / AnswerSessionInteraction
```

- proto 分四个服务：`AgentService`、`SkillService`、`AgentMemoryService`、`AgentSessionService`。另有给子命令用的 `MemoryToolService`，只认 HMAC 令牌。四个客户端服务沿用 daemon 的 Bearer 鉴权和业务响应体。对话方法用 `Session` 限定与普通对话重名的 RPC，保持每个方法自己的 `XxxRequest`、`XxxResponse` 和 `XxxData`（3.1）。需要定位某个对话的客户端请求带上 `agent_id` 和 `agent_session_id`。
- `UpdateAgent` 只修改传入的字段，空值可清空可选配置。名称去掉首尾空白后必须非空且全局唯一。头像更换时，定义和 `file_ref` 在同一事务里更新。
- `ListSkills` 带使用该技能的智能体，包含已暂停的挂载；附属文件通过 `GetSkill` 读取。
- 错误码用前缀 `206`，至少要有这些：
  - 智能体不存在、已归档、重名；
  - 技能不存在、重名、名字不合法、文件路径不合法；
  - 记忆不存在、已存在、有冲突、超过大小、路径不合法；
  - 对话不存在、目录已锁定；
  - 参数或环境变量占用了保留项；
  - 令牌无效。

  对话正在运行（新加的 `202015`）、没有正在运行的轮次等情况沿用 agentrun 的 `202`。

**验证结论（2026-11-21、2026-11-22，Claude Code 2.1.329、Codex 0.170.0）**

- Claude Code：
  - 空的 `CLAUDE_CONFIG_DIR` 没有登录态；把登录变量作为进程环境变量传入就能用；
  - `<dir>/skills/` 能被发现，`~/.claude/skills` 和本机的 hooks、MCP 都读不到；
  - `autoMemoryEnabled: false` 有效；
  - 会话记录写在 `<dir>/projects/`，只有用同一个目录才能恢复。
- Codex：
  - 空的 `CODEX_HOME` 返回 401；软链接的 `auth.json` 能用，刷新时也是通过软链接原地写入；
  - `<CODEX_HOME>/skills` 能被发现，`~/.agents/skills` 也会被找到；
  - `[[skills.config]]` 每条只能用 `path` 或 `name` 一种选择器：`path` 必须指向 `SKILL.md`，写目录会被静默忽略；`name` 会禁用所有同名的技能；
  - 重名时两份都会列出，都启用，没有哪份优先；
  - app-server 的 `skills/list` 按 HOME 返回。
- stdio MCP：
  - 两个 CLI 都能把 `env` 交给服务；
  - Claude 用 `--allowedTools` 后，在默认权限档位下直接调用；不加时被拒，记在 `permission_denials` 里；
  - Codex 设了 `approval_mode = "approve"` 后，`codex exec` 和 app-server（`approvalPolicy: untrusted`）都直接调用；不设时 app-server 会发出 `mcpServer/elicitation/request`；
  - Claude 把自己的整个环境变量传给 MCP 服务；Codex 只传一组默认变量，加上 `env` 里写的，以及 `env_vars` 列出的、从自己进程的环境变量里取的值。

**已知限制**

- **钥匙串登录**：
  - Claude：用 claude.ai 账号、登录态存在钥匙串里的用户没有验证。设了 `CLAUDE_CONFIG_DIR` 后，钥匙串条目名会加上目录的哈希后缀；`CLAUDE_SECURESTORAGE_CONFIG_DIR=""` 可以切回默认条目，但没有实测。
  - Codex：`cli_auth_credentials_store` 设为 `keyring` 或 `auto` 的用户，登录态可能不在 `auth.json` 里，条目名也可能和 `CODEX_HOME` 有关，没有验证。
  - 第一批都不支持：找不到可继承的登录态时，进程启动失败，报 `agent_auth`（`202005`）。
- **Codex 并发刷新令牌**：同一台机器上可能有好几个 app-server 通过软链接共用 `~/.codex/auth.json`（每个智能体对话一个，加上普通对话的全局那个）。两个进程同时刷新时，后一个可能拿着已经作废的刷新令牌，于是失败，报 `agent_auth`。阶段 17 实测一个 app-server 主动刷新并轮换令牌时，两个 app-server 的会话在刷新中和刷新后均完成轮次。两个进程在同一时刻都主动刷新仍可能有竞争，确有问题时再考虑由适配器串行刷新。
- **环境变量会传给 MCP 服务**：Claude 把自己的整个环境变量（包括登录变量）传给 stdio MCP 服务，这和用户直接用 Claude 时一样。Codex 只传一组默认变量，加上 `env` 和 `env_vars` 里写明的。
- **工具延迟加载**：Claude 不会一开始就把 MCP 工具交给模型，模型要先查找再调用。记忆说明里写明工具名。

**以后**

- 界面：见 9.10（第一批，不含和智能体对话的界面）。
- 委派、助理、团队、任务（9.3.25 的第 3、4 层）。
- 项目，以及记忆的项目一层。
- MCP 库（`agent_mcp_server`）。
- 技能版本、技能导入。
- 复制智能体；对话里“已记住”的提示。
- 对话的排队：需要时下沉到 agentrun，不在智能体模块里再写一套。
- `max_concurrent_tasks` 的限制，随任务再定。

### 9.4 server 的设计（第一版）

- 结构和 daemon 相同：模块有 `config`、`info`、`rpc`（实现 `ServerService`）、`httpserver`。
- 参数：`--listen`，默认 `:8080`。
- 第一版只实现 `GetInfo`，不连数据库，没有账号体系。
- 返回体和业务状态码与 daemon 相同（3.1、3.2）：业务状态码用 `3` 开头的段，`rpc` 的拦截器是唯一生成 `code` 的地方。和 daemon 的一处不同是 `msg` 不带错误链，完整的错误链只进日志。

**daemon 与 server 的通信（已定方向，第一期不实现）**（2026-11-18）

- **第一期不做经过 server 的调度**。`server/` 目录和现有骨架（`GetInfo`）保留，daemon 第一期不连接 server。
- 走公网，用 **HTTPS + WebSocket**：HTTPS 负责请求和响应，WebSocket（`wss://`）负责推送和流式内容，与渲染进程 ↔ daemon 的分工一致（见 4.3）。HTTPS 部分**用 Connect**（接口定义在 `proto/batonai/server/v1/`，每个接口就是一个 HTTPS POST 请求），WebSocket 帧同样用 proto 定义。
- server 使用**正规证书**，daemon 按标准方式校验，不做指纹锁定。
- 鉴权由以后单独提供的 **account 服务**负责，**第一期不做**。daemon 是 Go 程序，WebSocket 握手可以直接带 `Authorization` 请求头，不需要一次性票据。
- 可靠性设计（断线重连、心跳、消息编号与确认、离线暂存、幂等重试）**第一期不做**，实现 daemon ↔ server 通信时再设计。
- 实现时还要处理（备忘）：系统代理（Go 读不到 macOS 系统代理设置，需要主进程解析后传给 daemon）；daemon 与 server 版本不一致时的握手和升级提示；server 多实例时的消息中转；大文件不走 WebSocket。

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
- 代码检查使用推荐集和 7.9 的显式规则。`pnpm lint` 输出全部诊断，warning 会让命令失败。
- 2026-11-18 修订后新增（见 7.8）：`plugins` 引入 `biome-plugins/*.grit`，每个插件用 `includes` 限定路径，服务用法检查允许测试替身；`useFilenamingConvention` 设为 kebab-case；`overrides` 按路径配置 `noRestrictedImports`，限制 MobX 的使用范围。豁免目录（bedrock、proto）不启用这些规则。
- 排除：`packages/proto/src/`（生成的代码）、`out/`、`release/`。
- 不需要开启参数装饰器相关的开关，因为 bedrock 已经改成 `static deps`。

**测试**：每个包用自己的 `vitest run`，由 Turbo 统一调度。bedrock 的类型测试通过 `tsc --noEmit` 执行，包含在 `typecheck` 任务里。feature 包和桌面端的 Vitest 配置加 setup 文件：设置 MobX `enforceActions: 'always'`，并把 `[MobX]` 警告变成测试失败（见 7.7）。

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

- 第一版只有一个 IPC 通道 `daemon:get-endpoint`，返回 `{ baseUrl, wsUrl, token }`（见 4.2）。
- 主进程检查 `event.senderFrame.url` 的来源：开发时必须是 Vite 地址，生产时必须是 `app://batonai`。来源不对就拒绝。
- `IDesktopBridgeService` 提供 `getDaemonEndpoint(): Promise<DaemonEndpoint>` 和 `onNativeNavigation(listener): () => void`。后者只传递系统通知点击提供的内部目的地，渲染进程通过窗口内的 hash 处理导航。
- 2026-11-18 修订：preload 只暴露普通函数对象 `DesktopBridgeApi`（`contextBridge` 会丢掉 class 的原型）；渲染进程的 `DesktopBridgeService` 包装它，见 7.6。

**渲染进程的服务**

| 层           | 服务                                                       | 职责                                                                                                                                                       |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| infra        | `IDaemonEndpointService`                                   | 取 daemon 的 `baseUrl`、`wsUrl`、`token`。契约在 infra，桌面端实现 `DaemonEndpointService`（依赖 `IDesktopBridgeService`）                                 |
| infra        | `IDaemonTransportService`                                  | 通用的 Connect 通道：用 proto service 定义创建客户端，带 token，按构建模式选择 JSON 或二进制；换 WebSocket 票据。不含业务方法（原 `IDaemonClientService`） |
| infra        | `IDaemonStreamService`                                     | WebSocket 换票、订阅、续传、心跳和重连，通过 `status` 与 `onDidChangeStatus` 提供连接状态                                                                  |
| infra        | `ILifecycleService`                                        | 推进启动阶段，等待 job、记录错误和耗时                                                                                                                     |
| data-service | `IDaemonInfoDataService`                                   | 调用 `GetInfo`，转换成领域类型 `DaemonInfo`（原 `IDaemonClientService.getInfo`）                                                                           |
| feature      | `IDaemonStatusService`（`@batonai/feature-daemon-status`） | 连接状态、daemon 信息和错误放在 `model`；连接成功和 resync 时刷新（原 `IDaemonInfoService`）；视图 `DaemonStatusPanel`                                     |
| apps/desktop | `IDesktopBridgeService`                                    | 契约从 `packages/core` 移到 `apps/desktop/src/renderer/desktop-bridge/`，实现不变；通知点击后的跳转由 app 处理                                             |

**主进程的服务**（`src/main/services/<模块>/`）

| 服务                         | 职责                                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `IDesktopEnvironmentService` | 只读的路径和来源配置，在构造函数里从 `app` 计算（阶段 8 前是入口里手写的对象 `IDesktopEnvironment`）                                                               |
| `ILifecycleService`          | 单实例锁，以及启动、退出各阶段的事件                                                                                                                               |
| `IDaemonProcessService`      | 启动 daemon、握手（端口、版本、证书指纹）、检查版本一致、退出时关闭；监控 daemon 意外退出，按 fatal 的 `reason` 提示并给出日志目录（daemon 自己写日志，见 9.3.11） |
| `ICertificateService`        | 用 `setCertificateVerifyProc` 只放行 daemon 证书，其他请求交回默认校验；为主进程的 `ws` 客户端提供 TLS 选项（见 4.5）                                              |
| `IDaemonChannelService`      | 用 `ws` 连接 daemon 的 `/stream`（Bearer token），接收原生能力请求，重连、续传、回报结果（见 4.4、4.7）                                                            |
| `INativeService`             | 执行原生能力：系统通知、Dock 角标、托盘状态等；通知被点击时显示窗口并通知渲染进程跳转                                                                              |
| `IProtocolService`           | 注册 `app://` 协议                                                                                                                                                 |
| `IWindowService`             | 创建主窗口、应用安全设置；关闭按钮只隐藏窗口，点 Dock 图标重新显示（见 4.8）                                                                                       |
| `IIpcService`                | 注册 IPC 处理函数，校验来源                                                                                                                                        |

**daemon 运行中意外退出**：第一版弹窗提示，按 fatal 的 `reason` 给出提示，并给出 daemon 的日志目录（打包版为 `~/.baton/logs`，开发版为 `~/.baton-dev/logs`），然后退出 app。自动重启策略以后再定，已列入第 13 节。

**开发时连接单独启动的 daemon（attach 模式，2026-11-18 确认）**

用途：在调试器里断点调试 daemon；只改 Go 代码时只重启 daemon，Electron 窗口不用重启（WebSocket 自动重连、续传）；日志直接打在终端里。

| 项目          | 规定                                                                                                                                                                                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 启动 daemon   | `pnpm dev:daemon [--port <n>]`：经 `batonctl up --id dev --home ~/.baton-dev --electron-native` 启动常驻实例 `dev`（随机 token，见 9.7）。也可以在 IDE 的调试器里直接启动 daemon                                                                                                        |
| 启动 Electron | `pnpm dev:attach`：设置 `BATONAI_DAEMON_ENDPOINT` 指向实例的 `endpoint.json` 后运行 `pnpm dev`                                                                                                                                                                                          |
| 主进程的行为  | 检测到这个变量时：不拉起 daemon；读取 `endpoint.json` 里的地址、token 和证书，校验证书指纹，用于证书校验函数和主进程的 `ws` 客户端；调用 `GetInfo` 确认 daemon 可用并检查版本（只打警告）；daemon 断开时**不退出 app**，界面显示“daemon 已断开”并等待重连；退出 app 时**不关闭** daemon |
| 正式版        | `app.isPackaged` 为真时**完全忽略**这些变量，避免被利用来连接伪造的 daemon                                                                                                                                                                                                              |

**CSP**：`connect-src 'self' https://127.0.0.1:* wss://127.0.0.1:*`（见第 5 节）。

**`electron-builder.yml`**

- `appId: ai.batonai.desktop`，`productName: BatonAI`，输出目录 `release/`，开启 asar。
- `extraResources`：把 `../../bin/daemon` 放进 `bin/`。运行时的路径是 `process.resourcesPath/bin/daemon`。
- 第一版只打 macOS arm64 的 dmg 和 zip；签名和其他平台以后再做。

### 9.7 面向 agent 的验证能力（2026-11-19 确认）

**目标**：让 agent（Claude Code、Codex 这类工具）独立完成一次 daemon 验证，全程不需要人参与——拉起干净的实例、调用接口、观察推送、查日志和数据、留下证据、收尾清理。

**原则**

1. **环境隔离**：每次验证一个独立的 daemon 实例，可以并行。
2. **入口唯一**：agent 只需要会用 `batonctl`，输出稳定的 JSON，出错时有明确的退出码和错误信息。
3. **结果可控**：不确定的输入只来自两端（上游请求；下游的 agent、时钟、ID），下游可以换成脚本化实现，biz 的行为就是确定的。
4. **证据可追溯**：一个 trace ID 串起一次操作的全部日志；证据集中在实例目录，并通过接口提供。

#### 结构

三层，全部放在独立的 Go module `devtools/`，与产品主流程无关，不打进安装包：

```
外层  batonctl（命令行）、pnpm 脚本        只做客户端
        │ Connect + proto，走 Unix socket
中层  batonlab 管理进程                    每台机器一个（单实例锁），同时管理多个 daemon 实例
        │ 调用
底层  Go 启动库                            单个实例：启动、等待 ready / fatal、停止、收集退出结果；go test 直接使用
        │ 持有 stdin
      daemon × N                           每个实例独立的 BATONAI_HOME、端口 :0、随机 token
```

- **devtools 只把 daemon 当黑盒**：只依赖 daemon 的命令行接口、握手协议、Connect 接口和退出码。独立的 Go module 让编译器保证它引用不到 daemon 的 `internal` 包；与 daemon 共用的握手结构放在 `shared/`。
- **管理进程的接口**用 proto 定义，放在 `proto/batonai/lab/v1/`。
- **实例只用 ID 标识**：默认由管理进程生成（UUIDv7），创建时也可以指定（如常驻的开发实例用 `dev`），已存在的 ID 拒绝重复创建。
- **残留回收靠租约**：调用方定期续租，租约到期由管理进程停止实例。实例不记录归属。
- Go 1.27.4 的 Darwin 运行时用 `mach_absolute_time` 提供单调时钟。该时钟在 macOS 睡眠期间暂停，因此睡眠时长不计入租约。依据是 Go 运行时的 `nanotime_trampoline` 和 [Apple 时钟文档](https://developer.apple.com/documentation/driverkit/mach_absolute_time)。
- 验证工具默认使用 `~/.baton-dev/lab/`。本机自动化可以通过 `BATONAI_LAB_HOME` 隔离管理进程状态，通过 `BATONAI_DAEMON_BINARY` 为 `up` 指定待测打包产物。
- **管理进程持有每个 daemon 的 stdin**：管理进程崩溃时，daemon 读到 EOF 后跟着退出，不做重新接管；管理进程重启后把这些实例标记为异常退出，保留它们的目录。
- **管理进程以主进程的身份**连接每个实例的 `/stream`，接收原生能力指令并记录进证据（隔离实例里没有 Electron 主进程）。
- **dev 专用能力用 `dev` 构建标签控制**：Connect 反射服务（列出接口）、脚本化的 agent provider（按场景文件返回输出、授权请求和退出结果）等测试用实现和调试路由只在 `dev` 构建标签下编译，正式版不包含这些代码。按 `daemon.json` 选择 platform 实现的逻辑写在组合根。

#### agent 的一次验证

```
1. batonctl up [--id <ID>] [--from <快照>]           → 实例 ID 和 endpoint，租约开始计时
2. batonctl methods <实例>                              → 列出所有接口和字段（dev 构建的反射服务）
3. batonctl call <实例> <Service/Method> --json '{…}'   → 调接口，返回结果和 trace ID
   batonctl watch <实例> <topic>                        → 按行输出收到的推送
4. batonctl logs <实例> --trace <trace_id>                    → 这次操作的全部日志
   batonctl db <实例> "select …"                  → 只读核对写进库里的结果
5. batonctl evidence <实例> ls                       → 列出、读取证据文件
6. batonctl down <实例> [--keep]                  → 停止；中途中断时租约到期自动回收
```

验证 agent 执行这类链路时，实例用 `daemon.json` 选择脚本化的 agent provider，链路每次都能稳定复现。

#### 各项能力的约定

- **Endpoint**。 `GetInstance` 的返回值为准；管理进程同时写一份 `<home>/run/endpoint.json` 方便本机使用（daemon 自己不写，正式版的 token 不落盘）。`schema` 为 2。字段为 `instance_id`、`home`、`base_url`、`ws_url`、`port`、`token`、`tool_origin`、`cert_path`、`cert_sha256`、`version`、`channel`、`daemon_pid`、`log_path`、`started_at`、`lease_expires_at`。token 每个实例随机生成；文件 0600，目录 0700。 `batonctl status <实例>` 返回 `id`、`status`、`home`、`daemon_path`、`exit_code`、`fatal_reason`、`fatal_msg`、`lease_expires_at` 和 `endpoint`。正常退出为 `exited`，保留实例的凭证随退出清除。
- **订阅推送走渲染进程同一条链路**：管理进程创建实例时额外传入一个专用 Origin（如 `tool://batonlab`）作为允许的 origin；`batonctl` 先调用 `IssueStreamTicket` 换票据，再带着这个 Origin 和票据连接 `/stream`，自己处理订阅和续传。能力与线上渲染进程一致，daemon 不需要新增客户端类型；这个 Origin 只有隔离实例会加。
- **日志**：daemon 自己写 `<home>/logs/`（9.3.11），不依赖启动方收集 stderr；调用结果、推送、原生能力指令记录等由上层的 `batonctl`、管理进程负责写。
- **只读查库**：由管理进程以只读方式打开实例的数据库（只读连接、`query_only`、限制返回行数），结果以 JSON 返回；daemon 运行中或已退出都能查。这是“数据库只由 daemon 写入”之外唯一的访问方式。
- **证据文件**：管理进程提供接口列出并读取实例的证据文件（日志、原生能力指令记录 `native.jsonl`、`batonctl call` 的调用记录 `calls.jsonl`、`batonctl watch` 收到的推送 `watch.jsonl`、退出结果、数据库快照等，放在 `<home>/run/evidence/`）；`manifest.json` 说明有哪些文件，以及 daemon 版本、channel、起止时间、退出码和 fatal 原因。证据中不包含 token。
- **从快照启动**：默认干净启动；`--from <快照>` 先把快照复制为数据库文件再启动。快照格式沿用迁移前 `VACUUM INTO` 生成的备份，用户反馈问题时附带的备份可以直接复现；从旧版本快照启动会经过迁移，本身就是迁移回归。普通测试优先通过 RPC 造数据；仓库只放人工构造的快照。
- **保留策略**：`down` 正常结束（退出码 0）时删除实例目录；非正常退出、有 fatal 记录、带 `--keep`、租约到期被回收时保留；管理进程定期清理保留超过 24 小时或超出数量、体积上限的目录，`batonctl gc` 可手动触发；Go 测试失败时保留并打印目录路径，通过时删除。常驻实例不参与清理。
- **`dev:daemon`、`dev:attach` 并入**：`dev:daemon` 改为常驻实例 `dev`（home 为 `~/.baton-dev`，不清理、不设租约，`pnpm dev:daemon --port <n>` 指定端口）；只有 ID 为 `dev` 的实例是常驻实例，`up --id dev` 遇到已停止的 `dev` 记录时替换它（保留 home），`--lease` 对它是用法错误；其他实例传入 `--home` 时仍按租约回收，但这个目录由调用方提供，`down`、清理和保留策略都只删除记录，不删除目录；`dev:attach` 通过 `batonctl` 读取这个实例的地址、token 和证书交给 Electron；去掉固定 token。attach 时由 Electron 主进程接收原生能力指令，管理进程不以主进程身份连接这个实例。IDE 调试器里直接启动 daemon 时，`dev:attach` 退回读取环境变量。
- **用 curl 调用**：`endpoint.json` 的 `cert_sha256` 是整张证书的摘要，不能直接作为 curl 的公钥锁定值。可以用 `curl --cacert <cert_path> …`，或者先算出公钥摘要再锁定：`curl -k --pinnedpubkey "sha256//$(openssl x509 -in <cert_path> -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64)" -H "Authorization: Bearer <token>" -H 'Content-Type: application/json' -d '{}' <base_url>/batonai.daemon.v1.DaemonService/GetInfo`（2026-11-19 在 macOS 上验证）。
- **管理进程的辅助接口**：除 LabService 外，Unix socket 上还有 `/health`（版本探测）和 `POST /restart`（版本不一致时由 `batonctl lab restart` 调用，不经过版本检查）；管理进程重启后，把它没能接管的实例标记为 fatal `lab_interrupted`（只出现在 batonlab 的实例记录里，不是 daemon 的 reason）。
- daemon 为多实例要满足的约束见 9.3.11。

#### 架构上的支撑

| 能力               | 依靠的设计                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------ |
| 多实例隔离         | `BATONAI_HOME`、端口 `:0`、数据目录锁、多实例约束、子进程只在本实例范围内（9.3.9、9.3.11） |
| 启动和退出可判断   | ready / fatal 两行 JSON、固定的退出码、30 秒和 10 秒的时间契约（9.3.8）                    |
| 下游可替换         | 只依赖接口，实现由组合根选择；不确定的输入只经过 platform（9.3.3、9.3.6）                  |
| 结果可复现         | UUIDv7 生成器和时钟注入使用（9.3.12）                                                      |
| 全链路追踪         | OpenTelemetry，日志自动带 trace（9.3.12）                                                  |
| 测试代码不进正式版 | `dev` 构建标签、channel 在构建时决定（9.3.11）                                             |

#### 以后再定

- 上云：连接信息和证据是否一律以接口返回为准，以及远程传输和鉴权。
- app 边界的请求录制和回放（在 app 拦截器和 platform 两个边界上录制，biz 不需要改动）。

### 9.8 全局词汇表（2026-11-20 确认）

**目的**：同一个意思只用一个词、一种写法。协议、数据库、日志、跨进程的文件用的是同一个词，层与层之间不改名。

**范围**

- 必须统一：出现在协议（Connect、WebSocket、事件载荷）、数据库、日志、跨进程文件（握手行、配置文件、连接信息）里的词和写法。
- 进程内部的标识（Go 的类型名、前端组件的内部状态、job 的名字）遵守各自语言的习惯，但概念词要和词汇表一致。比如前端的类型可以叫 `InteractionModel`，不能叫 `RequestModel`。
- 不在范围内：provider 自己的协议（Claude Code 的 stream-json、Codex 的 JSON-RPC）原样使用，只出现在 adapter 里；透传的工具 `input`、`result` 不改键名。
- chovy-multica 和我们的用词不同时，没有默认以谁为准，逐个拿出来定。以后出现新的不同，照此处理。

**通用规则**

| 词       | 用法                                                                     |
| -------- | ------------------------------------------------------------------------ |
| `type`   | 只用于区分事件和推送（事件的 `type`、推送载荷的 `type`）                 |
| `kind`   | 给一个对象分类（条目、交互、会话的种类）                                 |
| `status` | 一个业务对象走到了哪一步（轮次、条目、提交、交互）。不用 `state`         |
| `reason` | 一个原因的名字（业务状态码的 `reason`、fatal 行、运行环境不可用的原因）  |
| `id`     | 我们自己生成的标识                                                       |
| `ref`    | provider 给的、我们只存储和原样传回的标识，如 `native_ref`。不再用 `key` |
| `msg`    | 错误的文字说明。不用 `errmsg`、`message`、`error`、`fatal_message`       |
| `seq`    | 序号。不用 `sequence`                                                    |

- 事件名是“对象.过去式”，用点分隔：
  - 会运行的对象用 `started`、`updated`、`completed`，结束的结果放在 `status` 里。
  - 交互用 `requested`、`resolved`。
  - 例外只有 `item.delta`。
- 取值一律小写下划线。JSON 的键也一律小写下划线，包括本机的配置文件和握手行。
- 标识的字段名是 `<对象>_id`，日志里也一样（`session_id`，不写成 `session`）。
- 时间以 `_at` 结尾，时长用毫秒、以 `_ms` 结尾（3.1）。

**词表**

通用：

| 意思                | 统一的词      | 不再用的说法                                |
| ------------------- | ------------- | ------------------------------------------- |
| 子进程的一次执行    | `execution`   | `run`、“process ID”                         |
| daemon 的地址和凭证 | `endpoint`    | `DaemonConfig`、`Connection`                |
| 工作目录            | `cwd`         | `work_dir`                                  |
| 图片、附件的类型    | `mime_type`   | `media_type`                                |
| 失败的原因          | `{code, msg}` | `error.kind`、`*_error_reason` 加 `*_error` |

agent：

| 意思                    | 统一的词           | 不再用的说法          |
| ----------------------- | ------------------ | --------------------- |
| Claude Code 还是 Codex  | `provider`         | `kind`                |
| provider 的原生会话标识 | `native_ref`       | `provider_session_id` |
| 权限档位这个字段        | `permission_mode`  | `permission`          |
| 推理强度                | `reasoning_effort` | `effort`              |

轮次和条目：

| 意思                           | 统一的词                                            | 不再用的说法                        |
| ------------------------------ | --------------------------------------------------- | ----------------------------------- |
| 一轮结束的事件                 | `turn.completed`                                    | `turn.ended`                        |
| 轮次被中途停下                 | `interrupted`                                       | `cancelled`                         |
| 轮次以外的对象被中途停下       | `cancelled`（条目、交互、后台任务）                 | `canceled`、`stopped`               |
| 用户发的消息                   | `message.created` 事件                              | `user.message`、`user_input` 条目   |
| 条目的标识                     | `item_id`                                           | `key`                               |
| agent 输出的文字               | `assistant_text`                                    | `agent_text`                        |
| 工具调用                       | `tool_call`                                         | `mcp_call`                          |
| 工具的名字                     | `tool`                                              | `name`                              |
| 工具已运行的时间               | `elapsed_ms`                                        | `elapsed_seconds`                   |
| 文件改动的列表                 | `changes`                                           | `files`                             |
| 文件改动的类型                 | `add`、`delete`、`update`、`move`                   |                                     |
| Claude Code 的 `Edit`、`Write` | 记成 `file_change`，和 Codex 一致                   | `tool_call` 附带文件改动            |
| 被用户拒绝的条目               | 状态 `declined`                                     |                                     |
| 一个条目由另一个条目派生       | `parent_item_id`（子 agent 的条目、后台任务都用它） | `parent_tool_use_id`、`tool_use_id` |
| 子 agent 的条目                | 类型不变，只带 `parent_item_id`                     | `subagent` 类型加 `item_kind`       |

交互：

| 意思           | 统一的词                | 不再用的说法            |
| -------------- | ----------------------- | ----------------------- |
| 等用户回应的事 | `interaction`           | `request`、“待确认记录” |
| 两种类型       | `approval`、`question`  | `permission`            |
| 授权的结果     | `approved`、`declined`  | 布尔值 `allow`          |
| 提问的结果     | `answered`、`cancelled` |                         |

智能体（9.3.26）：

| 意思                                | 统一的词                                                  | 不再用的说法                   |
| ----------------------------------- | --------------------------------------------------------- | ------------------------------ |
| 用户建的、带指令技能记忆的执行者    | `agent`（智能体）                                         | `worker`                       |
| 和智能体的一段对话                  | `agent_session`                                           | `chat_session`、`conversation` |
| 技能                                | `skill`；`SKILL.md` 的正文是 `content`                    |                                |
| 本机 CLI 自带的全局技能             | `runtime skill`（`disabled_runtime_skills`）              | `global skill`、`local skill`  |
| 一条记忆                            | `memory entry`；被删除的在 `trash` 里                     | `memory item`、`memory file`   |
| provider 的配置目录                 | `home`                                                    | `config_dir`、`profile`        |
| 启动 provider 进程时用的配置        | `launch`                                                  | `runtime config`               |
| 只发给模型、不存的一段输入          | `context`                                                 | `hidden_text`、`reminder`      |
| 对话开场建议的一条                  | `conversation starter`：`label`（标题）、`prompt`（内容） | `starter.title`、`text`        |
| 记忆文件的完整文本（YAML 头加正文） | `document`                                                | `raw`、`content`               |
| 记忆的索引文件 `MEMORY.md`          | `index`；记忆目录是 `root`                                | `summary`、`dir`               |
| 给人看的 provider 启动命令          | `command`（`ProviderRuntime.command`）                    | `launch_header`                |
| 本机的主机名                        | `hostname`                                                | `device_name`、`machine`       |

- 新的名字里，`agent` 只用来指智能体；Claude Code、Codex 这一层叫 `provider`。
- 例外：已有的 `agentrun`、`agentconversation` 等模块名，以及本表“agent：”一节、“子 agent”“agent 输出的文字”里的 agent，指的是 provider 这一层，保留不改。

**生命周期的状态**

不同的对象各有一套词，同一个意思在一套里只用一个词：

| 对象           | 状态                                                                |
| -------------- | ------------------------------------------------------------------- |
| 轮次           | `running`、`completed`、`failed`、`interrupted`                     |
| 条目           | `in_progress`、`completed`、`failed`、`cancelled`、`declined`       |
| 交互           | `pending`，结束后是 `approved`、`declined`、`answered`、`cancelled` |
| 会话的创建     | `creating`、`ready`、`failed`                                       |
| 进程、测试实例 | `starting`、`running`、`exited`、`failed`；测试实例另有 `expired`   |
| 连接           | `connecting`、`connected`、`disconnected`                           |

- 进行中：条目用 `in_progress`（chovy-multica、`platform/agent` 和 Codex 都这么叫），其余用 `running`。
- 正在准备：创建一个资源用 `creating`，启动一个进程用 `starting`。
- 等用户：`pending`，不用 `waiting`。
- 不用 `stopped`：测试实例被正常关闭是 `exited`，界面上表示轮次被停下是 `interrupted`。
- 握手行的 `ready`、`fatal` 是事件的名字，不是状态，不改。

**事件**

| 来源             | 事件                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `platform/agent` | `session.updated`（原生标识已知或变了）、`session.failed`（进程意外退出或 fork 失败）                                        |
|                  | `turn.started`、`turn.completed`                                                                                             |
|                  | `item.started`、`item.delta`、`item.updated`、`item.completed`                                                               |
|                  | `interaction.requested`、`interaction.resolved`                                                                              |
| `biz`            | `message.created`、`queue.updated`、`submission.updated`、`conversation.updated`、`conversation.resources_changed`（9.3.21） |

- `session.*` 只在 `platform/agent` 和 biz 之间使用，不对外。会话没有“正常结束”的事件，所以失败单独是一个事件，不用 `completed` 加 `status`。
- 上表说的是词从哪来。落库和推送的 `turn.started`、`turn.completed`、`interaction.resolved` 有几种情况是 biz 自己写的：开一轮、发出失败、重启恢复、用户回答（9.3.22）。这些事件的 `payload`，以及交互的 `request`、`answer` 的 JSON 结构由谁定义还没定：`agent.Interaction`、`Approval`、`Question`、`Usage` 现在没有 `json` 标签。草案：`request` 和用量照条目的做法，由 `platform/agent` 加 `json` 标签、biz 原样存；`answer` 和事件的 `payload` 由 `biz/agentconversation` 定义（2026-11-21 评审记下）。 各事件 `payload` 和 `request`、`answer` 的字段见 9.9.3（2026-11-21 确认）。
- 原来的 `session.ready`、`session.exited`、`turn.ended`、`request.created`、`request.withdrawn` 都改名。provider 撤回一个交互时，发 `interaction.resolved`，`status` 为 `cancelled`。

**条目**

- 类型：`assistant_text`、`reasoning`、`command`、`file_change`、`tool_call`、`image`、`compaction`、`background_task`、`error`。没有 `user_input` 和 `subagent`。
- 状态：`in_progress`、`completed`、`failed`、`cancelled`、`declined`。
- 轮次的状态：`running`、`completed`、`failed`、`interrupted`。

所有条目都有的字段：

| 字段             | 必填 | 说明                             |
| ---------------- | ---- | -------------------------------- |
| `item_id`        | 是   | 条目的标识                       |
| `kind`           | 是   | 条目的类型                       |
| `status`         | 是   | 见上                             |
| `parent_item_id` | 否   | 由另一个条目派生时才有（第二批） |
| `error`          | 否   | 失败时的 `{code, msg}`           |

各类型自己的字段：

| 类型              | 字段                                                                                 | 必填          | 说明                                                                    |
| ----------------- | ------------------------------------------------------------------------------------ | ------------- | ----------------------------------------------------------------------- |
| `assistant_text`  | `text`                                                                               | 是            | 开始时可以为空，完成时是全文                                            |
| `reasoning`       | `text`                                                                               | 是            | 同上                                                                    |
| `command`         | `command`                                                                            | 是            | 命令内容                                                                |
|                   | `cwd`                                                                                | 否            | Claude 不给                                                             |
|                   | `output`                                                                             | 否            | 完成时的输出                                                            |
|                   | `exit_code`                                                                          | 否            | Claude 不给                                                             |
|                   | `duration_ms`                                                                        | 否            | 总耗时，只有 Codex 给                                                   |
|                   | `elapsed_ms`                                                                         | 否            | 运行中已经过的时间，只有 Claude 给，随 `item.updated` 更新              |
|                   | `input`                                                                              | 否            | provider 的原始输入，透传                                               |
|                   | `result`                                                                             | 否            | provider 的结构化结果，透传；界面折叠显示                               |
|                   | `changes`                                                                            | 否            | 这条命令改了哪些文件，结构同 `file_change` 的 `changes`；只有 Claude 给 |
|                   | `changes_incomplete`                                                                 | 否            | 改动记录不完整时为真                                                    |
| `file_change`     | `changes`                                                                            | 是            | 开始时可以为空                                                          |
|                   | `changes[].path`                                                                     | 是            |                                                                         |
|                   | `changes[].kind`                                                                     | 是            | `add`、`delete`、`update`、`move`                                       |
|                   | `changes[].move_path`                                                                | `move` 时必填 | 移动后的路径                                                            |
|                   | `changes[].diff`                                                                     | 否            | provider 没给时为空                                                     |
| `tool_call`       | `tool`                                                                               | 是            | 工具的名字                                                              |
|                   | `server`                                                                             | 否            | MCP 工具才有                                                            |
|                   | `input`                                                                              | 否            | provider 的原始输入，透传                                               |
|                   | `output`                                                                             | 否            | 文本形式的结果                                                          |
|                   | `result`                                                                             | 否            | provider 的结构化结果，透传                                             |
|                   | `elapsed_ms`                                                                         | 否            | 同 `command`                                                            |
| `image`           | `mime_type`                                                                          | 是            |                                                                         |
|                   | `file_id`                                                                            | 是            | biz 把图片存进 `platform/filestore` 后填（9.3.23）                      |
| `error`           | `error`                                                                              | 是            | 由 biz 产生，没有其他字段                                               |
| `compaction`      | 没有自己的字段                                                                       |               | 第二批                                                                  |
| `background_task` | `task_id`、`description`                                                             | 是            | 第二批                                                                  |
|                   | `task_type`、`progress_summary`、`summary`、`output_file`、`resource_links`、`usage` | 否            | 第二批；`usage` 里有 `total_tokens`、`tool_uses`、`duration_ms`         |

增量事件 `item.delta`：

| 字段      | 必填 | 说明                                        |
| --------- | ---- | ------------------------------------------- |
| `item_id` | 是   | 追加到哪个条目                              |
| `field`   | 是   | `text`（文字、推理）或 `output`（命令输出） |
| `text`    | 是   | 追加的内容                                  |

- `item.started` 带开始时已知的字段，比如命令内容、工具名和输入。`item.completed` 带这个条目完整的最终内容，不依赖之前的增量。
- chovy-multica 的 `file_changes`、`file_changes_incomplete` 改叫 `changes`、`changes_incomplete`。`tool_call` 上不再有文件改动：它原来是 Claude 的 `Edit`、`Write` 用的，这两个工具已经记成 `file_change`。
- 两处默认做法，没有单独确认过：Claude 的 MCP 工具名拆成 `server` 和 `tool`（chovy-multica 保留完整的 `mcp__服务__工具`；`platform/agent` 和 Codex 都是拆开的）；Codex 的网页搜索记成 `tool_call`，`tool` 为 `WebSearch`（和 chovy-multica 一致）。
- 后台任务和子 agent 只有 Claude Code 有，放在会话迁移的第二批（2026-11-20 确认）。第一批里 Claude 派出子 agent 或发起后台任务时，界面只显示那一次工具调用和它最后的结果。词现在一起定好，第二批不用改名。
- `item.updated` 在第一批就做，先只用来报工具已运行的时间（`elapsed_ms`）；第二批用它报后台任务的进度。
- 第二批要改 `platform/agent` 的契约：产出带 `parent_item_id` 的条目和 `background_task` 条目，并能表达没有用户输入、由 Claude 自己开的一轮。

**条目的结构由 `platform/agent` 定义**（2026-11-20 确认）

- `platform/agent` 为每种条目定义带 `json` 标签的结构体，键就是上面的词。biz 原样存储和转发，不另外定义一套再转换。
- biz 只在一处改动条目：图片的内容存进 `platform/filestore` 后，换成 `file_id`（9.3.23）。
- biz 自己产生的事件（`message.created`、`queue.updated` 等）和 `error` 条目由 `biz/agentconversation` 定义。

**词放在哪**

- 以代码里的常量为准。每个词只在拥有它的模块里定义一次，其他地方引用它，不另写字符串。
- 说明写在所属模块自己的文档里，和契约放在一起。agent 的词写在 `daemon/internal/platform/agent/agent.md`；其他模块的词（如 stream 的 `seq`、process 的 `execution`）写在各自模块的 `<模块>.md`。Go 目录不放 JS/TS 文件的规定不受影响。
- 通用规则写进 AGENTS.md。
- 本节记录结论和改动范围。模块文档写好之后，词以常量和模块文档为准，本节不再逐词维护。

**阶段 14 的实施记录**

- 真实 adapter 用 BatonAI 生成的 ID 表示条目和交互。adapter 内为原生引用建立关联，确保开始、增量、完成以及交互回应与撤回使用同一个 BatonAI 标识。
- [agent](../daemon/internal/platform/agent/agent.md) 定义平铺的条目 JSON 和增量，共享校验函数验证各类型的字段。必填的空文本和空改动列表保留在 JSON 中。Claude 和 Codex 的原始输入和结构化结果按各自协议携带。
- [process](../daemon/internal/platform/process/process.md) 用 UTC 的 `started_at` 保存 Darwin 子进程启动时间，保留微秒精度。[handshake](../shared/handshake/handshake.md) 是 fatal 原因的来源，lint 同时检查本文档的表和桌面端提示。
- [stream](../daemon/internal/platform/stream/stream.md) 统一使用 `seq`。WebSocket JSON 帧使用 proto 字段名。lab 和桌面端用 `endpoint.json` schema 2 与 `BATONAI_DAEMON_ENDPOINT` 传递本机地址和凭证。
- 失败的命令和普通工具用 `output` 保存 provider 文字。`file_change` 的失败用 `status` 表示，它的类型专属内容是 `changes`。`FailureReason` 和条目 `error` 中的业务码随 `202` 段实现。

**2026-11-21 的补充**

- **`agent.Manager` 改叫 `agent.Service`**（用户决定）。阶段 14 的 D6 把 `platform/agent` 契约里的接口从 `Provider` 改成了 `Manager`；`Manager` 容易被读成模块之外多出来的一层，所以再改一次。文档里的契约（9.3.16）已经按 `Service` 写。
- **模块名**：会话的业务模块叫 `biz/agentconversation`，对象、字段、topic 和事件名仍叫 conversation（9.3.22）。
- **存储里的旧词已改**（9.3.19、9.3.20）：表 `pending_request` → `interaction`，`request.created` → `interaction.requested`，`*_error_reason` 加 `*_error` → `*_error_code` 加 `*_error_msg`。附件的词随文件模块定了（9.3.23）：`attachment` → `file`，`attachment_id` → `file_id`，`media_type` → `mime_type`。
- **新模块名** `platform/asyncjobqueue`（9.3.16）。没有用 `task`：和 `background_task`、`task_id` 冲突。
- **服务档位**叫 `service_tier`（草案），值是模型给出的档位 ID，空表示默认（9.3.16）。
- **steer** 保留英文原词：方法 `Steer`，消息上的标记 `steered`。
- **session 和 conversation**（用户决定，9.3.24）：platform 一层叫 session（表 `session`，模块 `platform/agentrun`，暂定），biz 一层仍叫 conversation。对话行上指向 session 的列叫 `session_id`；原来的运行句柄 `session_id` 改叫 `handle`。session 的使用方叫 owner（`owner_kind`、`owner_id`）。

要改的代码（除了标明已改好的，都还没做，等用户说开始）：

| 位置                                                                                 | 改动                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `daemon/internal/platform/agent/agent.go`                                            | 接口 `Manager` → `Service`；包注释、接口注释和 `go:generate` 那一行                                                                                                                                                              |
| `daemon/internal/platform/agent/agent.go`                                            | 条目的 `AttachmentID`（`attachment_id`）→ `FileID`（`file_id`），连同校验和注释（9.3.23）                                                                                                                                        |
| `daemon/internal/platform/agent/agenttest/mock.go`                                   | `make mock` 重新生成                                                                                                                                                                                                             |
| `daemon/internal/platform/agentrun/agentrunimpl/manager.go`                          | `wire.Bind`、`var _` 断言和各方法的注释；实现的类型名和文件名是否跟着改待定                                                                                                                                                      |
| `daemon/cmd/daemon/dev_enabled_test.go`                                              | 参数类型 `agent.Manager`                                                                                                                                                                                                         |
| `daemon/internal/platform/agent/agent.md`                                            | 正文里的 `Manager`                                                                                                                                                                                                               |
| `shared/errs/prefixes.json`                                                          | `201` 的目录改成 `daemon/internal/biz/agentconversation`（随模块实现）                                                                                                                                                           |
| `shared/errs/prefixes.json`                                                          | 登记 `203`（`biz/file`）、`204`（`platform/filestore`）、`205`（`biz/agent`），随各模块实现                                                                                                                                      |
| `platform/agentrun` 的 `agent.go`、`agent.md`、`agentimpl/claude`、`agentimpl/codex` | 轮次成对（9.3.16）。已合入 `main`（PR #38）                                                                                                                                                                                      |
| `daemon/internal/infra/config/config.go`                                             | `DefaultMaxRunningTurns` 20 → 30。已合入 `main`（PR #38）                                                                                                                                                                        |
| `daemon/internal/platform/agent/agent.go`                                            | `Input` 加 `Model`、`ReasoningEffort`、`ServiceTier`；`Model` 加 `ServiceTiers`；新增 `ServiceTier` 类型（9.3.16）                                                                                                               |
| `agentimpl/manager.go`、`adapter/adapter.go`、`claude/`、`codex/`、`scripted/`       | `Send` 时比较并切换设置；模型列表带服务档位；脚本化 adapter 的场景文件能声明档位、核对收到的设置                                                                                                                                 |
| `proto/batonai/daemon/v1/stream.proto`                                               | `Event.payload` 从 `bytes` 改成 `string`，新增 `Subscribed` 帧（4.4 已定，代码还没改）。`pnpm breaking:proto` 只检查 `batonai/server/v1`，不拦这个改动；项目还没发布，直接改                                                     |
| `daemon/internal/platform/stream`、`daemon/internal/app/ws`                          | 处理完 `Subscribe` 回一帧 `Subscribed`，不进续传缓冲；topic 载荷用 `encoding/json` 序列化（现在只接受 `[]byte`）                                                                                                                 |
| `daemon/internal/app/server`、`daemon/internal/app/common`                           | 不走 Connect 的路由：登记、file key 校验、访问日志和返回体（9.3.23）                                                                                                                                                             |
| `daemon/internal/platform/store`                                                     | 加读事务，给快照用（9.3.20）                                                                                                                                                                                                     |
| `daemon/internal/platform/agent/agent.go`、`agentimpl/manager.go`                    | 新增 `ErrNoRunningTurn`（`Steer` 现在用 `ErrInvalid`，`Interrupt` 现在返回 `nil`）和 `ErrTurnLimit`（现在和“这个 session 正在跑一轮”共用 `ErrBusy`），见 9.3.16、9.3.22“中断”；`FailureReason` 对应的 `202` 段业务码第一批就要用 |
| `agentimpl/codex`                                                                    | 非图片的文件和目录现在被丢掉，改成把路径写进正文（9.3.23）；`Close` 要结束正在跑的轮次（9.3.22）                                                                                                                                 |
| `agentimpl/scripted`                                                                 | 交互和条目的标识每次生成，不直接用场景文件里的 `id`（9.3.20 待定）                                                                                                                                                               |

### 9.9 agent 对话的前端（2026-11-21 确认）

本节定 agent 对话在渲染进程里的逻辑层和数据：data-service、feature 的服务、manager、model，以及 infra 和 daemon 要配合的改动。界面组件不在本节，以后另外讨论。协议见 9.3.21，daemon 一侧见 9.3.22、9.3.23。

标“草案”的名字和签名实现时可以调整，调整后把这里改成实际的写法。本节经过两个 subagent 的架构和逻辑评审，按评审结果改过（9.9.18）。

#### 9.9.1 参考和原则

- **参考**：chovy-multica 2026-11-21 的 main（`6503e9f55`）。它在 2026-11-03 去掉了 iframe，会话逻辑在 `packages/conversation-client`（MobX 的 model 和 service，不含测试约 6000 行），视图是收归自有的 `vendor/tutti` 代码。这里沿用它的结构和做法（按轮次建索引、流式字段单独存放、关掉的对话留在 LRU 里、列表按行比较序号），按本项目的分层、7.6 的约定和 9.3.21 的协议重写。
- **尽量少做数据转换**（7.1）：前端只有 data-service 一处转换，把协议的下划线键名改成驼峰并校验。事件写进 model 之后不再转换，界面要的结构由 getter 算出（9.9.6）。
- **逻辑先行**（7.10）：不挂载任何界面也能完整运行和测试。服务的构造函数不发起 IO。列表的订阅由启动 job 发起；对话的订阅由标签页的服务（逻辑层）持有，组件不调用 `open`，也不用 `useEffect` 驱动订阅（7.12）。
- **范围**：9.3.21 的第一批接口。第二批、第三批的功能（fork、side、编辑后重试、已读、导航、预热、队列的暂停和排序、资源面板、导入）不做。

#### 9.9.2 分层和目录

```
daemon ── Connect、HTTP ──┐            ┌── /stream（按 topic 推送）
                          ▼            ▼
infra          daemon-transport    daemon-stream             要改：推送带 payload，订阅有 ready
               （要改：文件地址、带进度的上传）
               host-file（新）                                选目录、取拖入文件的路径
                          └─────┬──────┘
data-service   agent-conversation-data、agent-data、file-data
               每个接口一个类型化方法，外加订阅方法；唯一的转换点
                                │
features/agent-conversation
  IAgentConversationService（对外唯一的服务）
   └─ IComposerService（内部服务：输入框的草稿、附件、设置）
```

```
packages/data-service/src/
├── agent-conversation-data/
│   ├── agent-conversation-data.interface.ts   IAgentConversationDataService、领域类型、错误类型
│   └── impl/
│       ├── agent-conversation-data-service.ts
│       ├── agent-conversation-mapper.ts        proto → 领域类型；领域类型 → 请求
│       ├── agent-conversation-schema.ts        zod：按线上的下划线形状校验，再转成驼峰
│       └── *.test.ts                           解析 Go 生成的样例
├── agent-data/                                 IAgentDataService
└── file-data/                                  IFileDataService

packages/features/agent-conversation/src/
├── index.ts、register.ts
├── agent-conversation/                         对外服务
│   ├── agent-conversation.interface.ts         IAgentConversationService 和各 model 的只读契约
│   └── impl/
│       ├── agent-conversation-service.ts       持有各 manager，转发调用
│       ├── agent-conversation-job.ts           启动时订阅列表
│       ├── list-manager.ts                     列表的订阅和补读
│       ├── retention-manager.ts                打开、持有计数、LRU
│       ├── conversation-manager.ts             一个对话的同步
│       ├── conversation-command-manager.ts     一个对话的发送和其他命令
│       ├── new-conversation-manager.ts         还没创建的“新对话”
│       ├── agent-catalog-manager.ts            agent 列表和模型
│       ├── apply-event.ts                      纯函数：事件 → model
│       ├── project-turn-rows.ts                纯函数：轮次 → 行
│       ├── *-model.ts                          9.9.5 的各个 model
│       └── *.test.ts
├── composer/                                   内部服务：注册到容器，不从 index.ts 导出
│   ├── composer.interface.ts                   IComposerService、IComposerModel
│   └── impl/ composer-service.ts、composer-model.ts、*.test.ts
└── views/                                      以后再定
```

- 有状态的类都以 `-manager.ts` 结尾，这样 TS-MGR-01 和 `_register` 的检查能覆盖到（7.8）。manager 由对外服务在构造函数里或运行中用 `createInstance` 创建，交给 `_register`（7.6）。每个对话一个的 `ConversationManager` 是运行中创建的，要有单元测试覆盖创建过程。
- 输入框是内部服务 `IComposerService`（2026-11-21 用户确认：设置记在输入框对应的服务里），契约见 9.9.13。对外服务依赖它，它不依赖对外服务（7.10）；需要的信息由对外服务调用它的方法时传进去。视图仍只用对外服务。
- 先不用子容器（7.10“大 feature 的子容器”）；以后内部服务变多再拆。
- `zod` 是新依赖，加进 pnpm catalog，`packages/data-service` 引用。

#### 9.9.3 数据：线上的 JSON 和前端的领域类型

**键名**（2026-11-21 确认）：daemon、proto、推送和事件的 JSON 用下划线；前端的领域类型用驼峰。改键名只在 data-service 做（7.1）：

- proto 的资源：protobuf-es 生成的类型已经是驼峰，mapper 直接取字段。
- JSON（推送、事件的 `payload`、条目、交互的 `request` 和 `answer`）：zod 按线上的下划线形状校验，再用 `.transform` 转成驼峰的领域对象。每个字段在 schema 里写明，不用通用的“深度改键”函数。
- 原样透传、不改键名的字段：条目的 `input`、`result`；授权请求的 `input`；回答里 `answers` 的键（问题 id）。它们的形状由 provider 决定（9.3.21）。
- 发出的请求（提交内容、steer、回答、设置）由 mapper 转回下划线。
- 时间保持 RFC 3339 字符串，界面显示时再格式化；`int64` 的序号转成 `number`（序号远小于 2^53）。
- proto 资源和事件里的 JSON 描述的是同一个对象时，两者字段相同；样例同时覆盖两边，防止两个解析器各走各的（见“样例”）。

**线上的事件 `payload`**（2026-11-21 确认，评审后修订。阶段 15 按此实现）

规则：资源类事件的 `payload` 就是这个资源的完整 JSON，字段和 proto 资源相同，归约时整条替换，前端不用把外壳的字段拼进去。

条目（9.8 的字段表，`platform/agent` 定义）：

```jsonc
// item.started、item.updated、item.completed：payload 就是条目
{ "item_id": "i3", "kind": "command", "status": "in_progress", "parent_item_id": "",
  "command": "go test ./...", "cwd": "/repo", "output": "", "elapsed_ms": 1200 }
// item.updated 只带有变化的字段（条目用 omitempty，例如只有 elapsed_ms）
// item.delta
{ "field": "text", "text": "修好了" }          // field：text 或 output
```

消息、轮次（`biz/agentconversation` 定义）：

```jsonc
// message.created：完整的 Message。agent 一段文字完成时也写一行 message（9.3.20），role 为 assistant
{ "message_id": "m1", "turn_id": "t3", "role": "user", "submission_id": "s1", "text": "帮我修一下测试",
  "files": [{ "file_id": "f1", "name": "截图.png", "mime_type": "image/png", "size": 48213 }],
  "paths": [{ "path": "/Users/me/report.pdf", "kind": "file" }],
  "steered": false, "created_at": "2026-11-21T10:00:00Z" }     // steer 时 submission_id 为空，steered 为 true
// turn.started、turn.completed：完整的 Turn
{ "turn_id": "t3", "index": 3, "status": "failed",             // running、completed、interrupted、failed
  "reason": { "code": 201031, "msg": "达到同时运行的轮次上限" }, // 只有 failed、interrupted 时带
  "usage": { "input_tokens": 1200, "cached_input_tokens": 800, "output_tokens": 300,
             "reasoning_tokens": 0, "cost_usd": 0.01 },        // provider 给了才带
  "started_at": "2026-11-21T10:00:00Z", "completed_at": "2026-11-21T10:00:01Z" }
```

交互（外层由 biz 定义；`request` 来自 `platform/agent` 的 `Approval`、`Question`，`answer` 来自 `Response`，都要加 `json` 标签）：

```jsonc
// interaction.requested、interaction.resolved：完整的 Interaction
{ "interaction_id": "q1", "turn_id": "t3", "item_id": "i3", "kind": "approval",
  "status": "pending",                                         // pending、approved、declined、answered、cancelled
  "detached": false, "created_at": "…", "resolved_at": "",
  "request": { "tool": "Bash", "command": "rm -rf build", "cwd": "/repo", "paths": [], "reason": "",
               "input": { } },                                 // input 原样透传
  "answer": null }                                             // 结束后带 answer；被撤回、取消时为 null
// 提问的 request
{ "questions": [{ "id": "a", "header": "范围", "text": "要改哪些包？",
    "options": [{ "label": "全部", "description": "" }], "multi_select": false,
    "allow_other": true, "secret": false }] }
// answer
{ "scope": "once", "answers": { "a": ["全部"] }, "msg": "" }
```

队列、提交和对话属性（`biz/agentconversation` 定义）：

```jsonc
// queue.updated：只带顺序，提交的内容由 submission.updated 推送（队列最多 100 条、每条最多 2 MB）
{ "revision": 7, "paused": true, "reason": { "code": 201040, "msg": "上一轮失败，队列已暂停" },
  "submission_ids": ["s4", "s5"] }
// submission.updated：完整的 Submission
{ "submission_id": "s4", "status": "queued", "message_id": "",          // attached 后带 message_id
  "item": { "text": "…", "files": [], "paths": [] }, "created_at": "2026-11-21T10:00:00Z" }
// conversation.updated：只带变了的字段
{ "title": "修测试", "cwd": "/repo", "archived": false,
  "settings": { "model": "…", "reasoning_effort": "high", "service_tier": "default", "permission_mode": "auto" } }
```

- `turn.started`、`turn.completed` 也有 biz 自己写的情况（开一轮、发出失败、重启恢复，9.3.22），形状相同。
- **批量取消也要写事件**：一轮结束时把还没回答的交互改成 `cancelled`、开一轮时把对话里 detached 的交互改成 `cancelled`（9.3.20“交互记录”、9.3.22），每条都在同一个事务里写一条 `interaction.resolved`。前端只靠事件知道交互结束了。
- 读已结束的轮次时只返回 `final` 事件（9.3.20）。`interaction.requested`、`interaction.resolved` 标为 `final`；此外快照和 `ListTurns` 的每一轮都带上这一轮交互的当前记录（9.9.4 的 `TurnContent.interactions`）。
- `conversation.resources_changed` 属于第三批的资源面板，第一批的前端忽略它。
- 这些也回答了 9.8 留下的“事件 `payload`、`request`、`answer` 由谁定义”。

**推送**

```jsonc
// topic conversations
{ "type": "conversation.summaries", "list_seq": 12, "conversations": [ /* 对话摘要 */ ] }
{ "type": "conversation.deleted", "list_seq": 13, "conversation_id": "c1" }   // 9.3.22 待定的草案
// topic conversation/<id>
{ "type": "conversation.events", "conversation_id": "c1", "from_seq": 31, "to_seq": 33, "events": [ /* 事件 */ ] }
```

对话摘要的字段：`conversation_id`、`list_seq`（这一行最后一次变化时的列表序号，9.3.20）、`provider`、`title`、`cwd`、`status`（`idle`、`running`，9.3.22 待定的草案）、`archived`、`queue_count`、`pending_interaction_count`、`last_message_preview`、`created_at`、`updated_at`。`ListConversations` 返回的 proto 资源字段相同。

**前端的领域类型**（驼峰，定义在 data-service 的契约里，feature 直接使用）

```ts
type Provider = 'claude' | 'codex';
type PermissionMode = 'default' | 'auto' | 'full_access';   // 取值不改，只改键名
interface Reason { code: number; msg: string }
interface Settings { model: string; reasoningEffort: string; serviceTier: string; permissionMode: PermissionMode }
interface ConversationSummary {
  conversationId: string; listSeq: number; provider: Provider; title: string; cwd: string;
  status: 'idle' | 'running'; archived: boolean;
  queueCount: number; pendingInteractionCount: number; lastMessagePreview: string;
  createdAt: string; updatedAt: string;
}
interface FileRef { fileId: string; name: string; mimeType: string; size: number }
interface PathRef { path: string; kind: 'file' | 'directory' }
interface Message {
  messageId: string; turnId: string; role: 'user' | 'assistant'; submissionId: string; text: string;
  files: FileRef[]; paths: PathRef[]; steered: boolean; createdAt: string;
}
interface Turn {
  turnId: string; index: number; status: 'running' | 'completed' | 'interrupted' | 'failed';
  reason?: Reason; usage?: Usage; startedAt: string; completedAt?: string;
}
interface Interaction {
  interactionId: string; turnId: string; itemId?: string; kind: 'approval' | 'question';
  status: 'pending' | 'approved' | 'declined' | 'answered' | 'cancelled';
  detached: boolean; request: ApprovalRequest | QuestionRequest; answer?: Answer;
  createdAt: string; resolvedAt?: string;
}
interface Answer {   // 回答时由前端带上 status
  status: 'approved' | 'declined' | 'answered' | 'cancelled';
  scope?: 'once' | 'session'; answers?: Record<string, string[]>; msg?: string;
}
interface Submission {
  submissionId: string; status: 'queued' | 'attached' | 'removed';
  messageId?: string; item: SubmitItem; createdAt: string;
}
interface Queue { revision: number; paused: boolean; reason?: Reason; submissionIds: string[] }
interface SubmitItem {
  text: string; files: FileRef[]; paths: PathRef[];
  // 设置覆盖：不带表示沿用，null 表示清除（9.3.21）
  model?: string | null; reasoningEffort?: string | null;
  serviceTier?: string | null; permissionMode?: PermissionMode | null;
}
type Item = { itemId: string; kind: ItemKind; status: ItemStatus; parentItemId?: string; /* 其余按 kind，9.8 */ };
type ConversationEvent = {
  seq: number; turnId: string; turnSeq: number; itemId: string; final: boolean;
  createdAt: string; firstSeq: number; firstAt: string;
} & ({ type: 'message.created'; payload: Message } | { type: 'item.delta'; payload: { field: 'text' | 'output'; text: string } } | /* … */);
```

**样例**（2026-11-21 确认）：Go 测试为每种推送、事件、`request`、`answer`，以及 `GetConversation`、`ListTurns`、`ListEvents`、`ListConversations` 的响应（proto 按 proto 字段名转成 JSON）生成样例，写到仓库根目录的 `samples/agent-conversation/*.json`，提交进仓库。data-service 的测试逐个解析：JSON 用 zod，proto 的样例先转回 proto 再走 mapper，两条路得到的领域对象要相同。

#### 9.9.4 data-service

```ts
interface IAgentConversationDataService {
  listConversations(
    afterListSeq?: number,
    signal?: AbortSignal,
  ): Promise<{ listSeq: number; conversations: ConversationSummary[] }>;
  getConversation(
    conversationId: string,
    turnLimit: number,
    signal?: AbortSignal,
  ): Promise<ConversationSnapshot>;
  listTurns(
    conversationId: string,
    beforeIndex: number,
    limit: number,
    signal?: AbortSignal,
  ): Promise<TurnPage>;
  listEvents(
    conversationId: string,
    afterSeq: number,
    limit: number,
    signal?: AbortSignal,
  ): Promise<EventPage>;
  getQueue(
    conversationId: string,
    signal?: AbortSignal,
  ): Promise<{ queue: Queue; submissions: Submission[] }>;

  createConversation(input: {
    provider: Provider;
    cwd: string;
    settings: Partial<Settings>;
  }): Promise<ConversationSummary>;
  updateConversation(
    conversationId: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<void>;
  updateSettings(conversationId: string, patch: Partial<Settings>): Promise<void>;
  setDirectory(conversationId: string, cwd: string): Promise<void>;
  deleteConversation(conversationId: string): Promise<void>;
  submit(
    conversationId: string,
    item: SubmitItem,
  ): Promise<{ submission: Submission; queue: Queue; turn?: Turn }>;
  steer(
    conversationId: string,
    input: { text: string; files: FileRef[]; paths: PathRef[] },
  ): Promise<{ message: Message }>;
  interruptTurn(conversationId: string, turnId: string): Promise<void>;
  answerInteraction(conversationId: string, interactionId: string, answer: Answer): Promise<void>;
  updateQueue(
    conversationId: string,
    action: { type: 'resume' } | { type: 'remove'; submissionId: string },
    revision: number,
  ): Promise<Queue>;

  subscribeConversations(receive: (push: ListPush) => void): IDaemonSubscription;
  subscribeConversation(
    conversationId: string,
    receive: (push: ConversationPush) => void,
  ): IDaemonSubscription;
}

interface ConversationSnapshot {
  conversation: ConversationSummary;
  settings: Settings;
  turns: TurnContent[]; // 最近 turnLimit 轮
  hasOlderTurns: boolean;
  queue: Queue;
  submissions: Submission[];
  lastSeq: number;
}
interface TurnContent {
  turn: Turn;
  messages: Message[]; // 用户和 agent 的文字消息
  events: ConversationEvent[]; // 已结束的轮次只有 final 事件
  interactions: Interaction[]; // 这一轮交互的当前记录，包括 detached 的
}
interface TurnPage {
  turns: TurnContent[];
  hasOlderTurns: boolean;
}
interface EventPage {
  events: ConversationEvent[];
  lastSeq: number;
}
```

| 服务                | 方法                                                                                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `IAgentDataService` | `listAgents(): { provider, available, version, reason? }[]`；`listModels(provider): { id, name, description, isDefault, reasoningEfforts, defaultReasoningEffort, serviceTiers }[]`                                                         |
| `IFileDataService`  | `upload(blob, { name, mimeType, onProgress, signal }): Promise<FileRef>`；`importFile(path): Promise<FileRef>`；`fileUrl(fileId): string`。上传和地址都用 infra 的通用能力（9.9.14），data-service 不碰 token、file key 和 `XMLHttpRequest` |

- 无状态（7.10）：除了注入的依赖没有字段。订阅方法只把 topic 名拼好，向 `IDaemonStreamService` 注册，收到推送后解析再交给回调。
- **错误**：请求失败原样抛出 `DaemonRequestError`（`code`、`message`、`traceId`）。响应解析失败抛出 `AgentConversationDataError('invalid-response')`。推送解析失败不吞掉，回调收到 `{ type: 'invalid', error }`，由 feature 处理。
- 前端要分支判断的业务状态码只有三个：“没有正在运行的轮次”（`Steer`，改走 `Submit`）、“队列版本号不对”（`UpdateQueue`，重读队列）、“对话已开始，不能改目录”（`SetDirectory`）。和生成的 TS 常量比较，其余只判断成功与否（9.3.21）。

#### 9.9.5 model

model 是贫血的（7.6），直接持有领域对象（7.1），用性能最高的写法（7.6 的 overrides）。事件的归约是 `apply-event.ts` 里的纯函数，由 manager 在 `runInAction` 里调用。

| Model                                 | 字段                                                                                                                                                                                                           | 写法要点                                                                                                          |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `ConversationListModel`               | `summaries: Map<id, ConversationSummary>`、`deleted: Map<id, listSeq>`（删除的记录）、`listSeq`、`status`（`loading`、`ready`、`error`）、`error`                                                              | 摘要整条替换，Map 用 `observable.shallow`；排序后的 id 列表是 getter                                              |
| `ConversationModel`                   | `settings`、`seq`、`turnIds`（按 `index`）、`turns`、`items`、`messages`、`interactions`、`submissions`、`queue`、`hasOlderTurns`、`sync`、`pending`                                                           | 标题、目录、状态等摘要字段不在这里，从列表 model 读，只有一份。各表 `observable.shallow`，`seq` 不做成 observable |
| `TurnModel`                           | `turn`（领域对象）、`itemIds`（按 `firstSeq`）、`messageIds`、`interactionIds`、`stopping`、`stopError`；getter `rows`、`showProcessing`、`finalItemId`、`workCollapsed`（9.9.6）                              | `turn` 用 `observable.ref`；`rows` 用 `computed.struct`                                                           |
| `ItemModel`                           | `kind`、`status`、`parentItemId`、`firstSeq`、`text`、`output`、`data`（条目的其余字段）、`lastSeq`                                                                                                            | 见下方说明                                                                                                        |
| `MessageModel`                        | `message`（领域对象）                                                                                                                                                                                          | `observable.ref`                                                                                                  |
| `InteractionModel`                    | `interaction`（领域对象）、`answering`、`error`                                                                                                                                                                | `answering` 防止重复提交                                                                                          |
| `PendingMessage`                      | `key`、`content`（`SubmitItem`）、`status`（`sending`、`failed`）、`error`（`code`、`message`、`traceId`）、`submissionId`、`messageId`                                                                        | 本地的，daemon 没有对应的行                                                                                       |
| `NewConversationModel`                | `key`、`provider`、`cwd`、`creating`、`error`                                                                                                                                                                  | 草稿和设置在 `IComposerService` 里                                                                                |
| `AgentCatalogModel`                   | `agents`、`models: Map<provider, Model[]>`、各自的加载状态                                                                                                                                                     | —                                                                                                                 |
| `ComposerModel`（`IComposerService`） | `text`、`attachments`（每个：`key`、`name`、`mimeType`、`size`、`status`、`progress`、`file`、`error`）、`paths`、`settings`（界面上选中的值）、`dirty`（改过、还没生效的设置项和发出去的值）、`settingsError` | 每个对话或新对话一份                                                                                              |

- `ItemModel` 把条目拆成 `text`、`output`、`data` 三块，是 7.1“不复制成另一种结构”的明确例外：流式追加只改 `text` 或 `output`，不用每次复制整个条目。键名不变，`data` 里是条目其余字段的原样。`data` 用 `observable.ref`，`lastSeq` 不做成 observable。
- `sync` 的取值：`loading`（第一次取快照）、`live`、`catching_up`（补读中）、`error`（附带 `DaemonRequestError` 或解析错误）。

#### 9.9.6 投影：从 model 到界面的行（2026-11-21 确认）

整条链路只有 data-service 一处转换（7.1）：事件写进 model 之后不再转换，界面需要的结构由 `TurnModel` 的 getter 算出，行里只放 id。

```ts
type TurnRow =
  | { type: 'user_message'; id: string }
  | { type: 'assistant_text'; id: string; reasoningIds: string[] }
  | { type: 'tool_group'; ids: string[] }
  | { type: 'interaction'; id: string };
```

- 规则写成纯函数 `projectTurnRows(...)`，getter 只负责调用它。以后执行模式要用同样的规则时搬这个函数。`TurnModel` 持有所属 `ConversationModel` 里条目表的引用，用来按 id 查条目。
- `rows` 只读条目的 `kind`、`status`、`parentItemId` 和 id 的顺序，不读 `text`、`output`、`data`。流式文本只让读这一条的组件重绘；新增条目才重新计算 `rows`。用 `computed.struct` 比较，结果相同就不通知。
- 要读文本的判断放在单独的 getter 里，不进 `rows`：`showProcessing`（轮次运行中，还没有任何条目，或者只有一段还没有文字的回答）；`finalItemId` 只在轮次结束后才计算，运行中直接返回空，流式输出时不会触发它。
- 用户消息的行只来自 `role` 为 `user` 的 `Message`；agent 的文字由 `assistant_text` 条目显示，`role` 为 `assistant` 的 `Message` 不出行。
- 行里只放 id：组件之间不透传 model（AGENTS.md），行组件拿着 id 通过对外服务读 model 并观察它。只有 id 的行比较起来也便宜。
- 行里不带显示文字，文案只在视图里。工具用哪个渲染组件，由组件按 `kind`（`tool_call` 再按 `tool`）分发；diff 统计等只为显示用的值，在叶子组件里按需计算，不存回 model。
- 前端的投影不按 provider 分支。provider 各自的特殊情况在 `platform/agent` 的 adapter 里处理（7.1）。

规则（照 chovy-multica 保留）：

| 判断         | 规则                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| 不出行的条目 | 授权只作为交互显示，不进对话流；带 `parentItemId` 的条目并到父条目下（子 agent 第一批只显示发起它的工具调用）；不认识的 `kind` 不显示 |
| 推理挂在哪里 | 紧跟着一段回答的推理挂到这段回答上；夹在两次工具调用之间的推理并进工具组；其余的推理单独一行                                          |
| 工具调用分组 | 相邻的工具调用合成一组，一次也算一组；交互、任务不参与分组                                                                            |
| 最终回答     | 轮次结束后，最后一段非空的 `assistant_text` 是最终回答，提供复制                                                                      |
| 折叠工作过程 | 轮次结束后，最终回答之前的工作过程折叠起来                                                                                            |
| 处理中       | 运行中的轮次还没有可见的输出时，显示“处理中”（`showProcessing`）                                                                      |

例：一轮依次产生 `m1`（用户消息）、`r1`（推理）、`a1`（回答）、`c1`（命令）、`r2`（推理）、`f1`（文件修改）、`c2`（命令）、`a2`（回答），`rows` 是 `user_message m1`、`assistant_text a1`（推理 `r1`）、`tool_group [c1, r2, f1, c2]`、`assistant_text a2`；轮次结束后 `finalItemId` 是 `a2`，`a1` 和工具组折叠。

- 待回答的交互：问题按所在轮次作为 `interaction` 行出现；授权不进对话流，由界面在输入框上方显示（`ConversationModel` 上的 getter `pendingApprovalIds`）。detached 的交互留在原来的位置，显示成带按钮的节点（9.3.22）。
- chovy-multica 从事件到行经过 12 个阶段、6 种中间结构（`ConversationMessage`、`AgentActivityDurableMessage`、timeline item、规范化的轮次、`AgentConversationVM` 的各种行、`TranscriptPresentationModel`），这里都不要。它们之中真正有用的判断就是上表这几条。
- “本轮修改的文件”汇总（一轮结束后列出改了哪些文件）先不做（2026-11-21）。chovy-multica 的本地对话里这一行也从来没出现过：数据源的字段没有赋值。

#### 9.9.7 推送：全局归 stream，局部归业务方

| 谁                              | 负责                                                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `IDaemonStreamService`（infra） | 连接、换票据、心跳、重连；重连后重新订阅当前全部 topic 并 `Resume`；收到 `ResyncRequired` 时调用各方用 `onResync` 登记的刷新函数。不认识任何业务 topic |
| 业务方                          | 只管自己的 topic：第一次订阅时等它生效，再用 Connect 取状态；之后按业务事件自己的 `seq` 判断缺口并补读；`onResync` 时刷新自己的数据                    |

- 重连对业务方透明。daemon 的 `Resume` 从全局续传缓冲里只补发这条连接已订阅的 topic（`platform/stream` 的 `client.Resume`），渲染进程重连时先发 `Subscribe` 再发 `Resume`。所以重连后要么事件接着到，要么收到 `ResyncRequired`。
- `Subscribed` 只对“新订阅一个 topic”有意义：订阅生效之前发布的事件不会进这条连接的发送队列。它作为单次订阅的 `ready` 交给订阅方，重连时不再触发。
- **刷新函数不能拖住推送**：stream 要等所有刷新函数结束才发 `Resume`，这之前 daemon 不发任何推送（`hub.go` 的 `client.Resume`）；刷新函数失败时连接会断开重来，又收到 `ResyncRequired`。所以业务方登记的刷新函数只把自己标成“要补读”、启动补读后立即返回，不等补读完成，也从不抛错；补读的错误记进 model。
- 注册 topic 的是 data-service（9.9.4）。

```ts
// infra
interface IDaemonStreamService {
  subscribe(topic: string, receive: (event: DaemonEvent) => void): IDaemonSubscription;
  onResync(refresh: (signal: AbortSignal) => Promise<void>): IDisposable; // 已有
}
interface DaemonEvent {
  readonly topic: string;
  readonly seq: bigint;
  readonly payload: string; // 新增
}
interface IDaemonSubscription extends IDisposable {
  /** daemon 第一次确认这个 topic 时为 true；已被别的监听者订阅并确认的 topic 立即为 true；断线时等重连后的确认；订阅被释放时为 false。不会 reject */
  readonly ready: Promise<boolean>;
}
```

#### 9.9.8 列表

1. 启动 job（`LifecyclePhase.Ready`，草案）调 `ListManager.start()` 后立即返回，不等列表读完，避免读失败、重试时拖住启动（7.11）。
2. `start()`：订阅 `conversations`，等 `ready`，调 `listConversations()` 取全部。读的过程中到的推送先暂存。
3. 写入：按行比较序号（照 chovy-multica 的 `conversation-list-model.ts`）。
   - 摘要：这一行的 `listSeq` 比已有的大才替换；比 `deleted` 里记下的删除序号小的忽略。
   - `conversation.deleted`：删掉这一行，在 `deleted` 里记下删除时的 `listSeq`，挡住比它旧的摘要（读的结果、迟到的推送）。
   - 列表的 `listSeq` 取较大的值。
   - 读完后先写读到的结果，再按同样的规则写暂存的推送。
   - daemon 在事务提交后才推送，两个事务的推送可能乱序到达（9.3.20），所以按行比较是必需的。
4. 被删掉的对话：释放它的 manager 和缓存，发出 `onDidDeleteConversation`。不管是自己删的、别的窗口删的，还是重读时发现没了。
5. `ResyncRequired`：刷新函数启动一次整个列表的重读后立即返回（9.9.7）。重读看不到删除，所以重读结果里没有、而本地有的行，按删除处理（9.3.22 待定的草案）。
6. 读失败：`status` 记成 `error`，按 1、2、4、8 秒退避重试，最多 30 秒一次。

标签上的状态图标、图标栏的提示圆点、列表里的预览，以及打开的对话的标题、目录、状态，都只读这个 model。

#### 9.9.9 同步一个对话

**持有和保留**

- `open(id)` 返回 `IDisposable`，按持有计数管理。持有者是标签页的服务（逻辑层，以后的标签页 feature 或 app）：对象标签存在就持有它的对话，在后台的标签照样持有。组件不调用 `open`。
- 第一次持有时创建 `ConversationManager`，开始同步；最后一个持有者释放时取消订阅，model 留在 LRU 里。
- LRU 最多保留 20 个没被持有的对话，超出的连同 manager 一起释放。再打开被保留的对话时订阅并补读；已被释放的重新取快照。

**流程**

1. **订阅**：`subscribeConversation(id)`，收到的推送先放进暂存区。
2. **等 `ready`**，然后取状态：model 是新的就调 `getConversation(id, 10)`，在一次 `runInAction` 里写入，`seq` 设为 `lastSeq`；model 是 LRU 保留下来的就走第 4 步的补读。`sync` 进入 `live`。
3. **应用推送**（每批 `conversation.events`）：
   - `toSeq <= seq`：丢弃。
   - `fromSeq == seq + 1` 且带 `events`：在一次 `runInAction` 里归约，`seq` 设为 `toSeq`。
   - 其他情况（有缺口，或批次太大没带 `events`）：进入补读。
4. **补读**：`sync` 设为 `catching_up`，循环调 `listEvents(id, seq, 500)`，每页在一次 `runInAction` 里归约并推进 `seq`，直到读到 `lastSeq`。补读期间到的推送放进暂存区，读完后按第 3 步再判断一遍。每个对话同时只有一个补读。
5. **`ResyncRequired`**：只给正被持有的对话启动第 4 步的补读，刷新函数立即返回（9.9.7）。LRU 里没被持有的对话不订阅，等再打开时补读。
6. **更早的历史**：`loadOlder(id)` 调 `listTurns(id, 最早已加载轮次的 index, 10)`，合并进 model，不移动 `seq`。同时只有一个请求；`hasOlderTurns` 为假时不再请求。触发时机由界面决定（视口上方不足三屏时）。
7. **出错**：取快照或补读失败时 `sync` 设为 `error`，保留已有内容；提供 `retry(id)`，连接恢复时自动重试一次。推送解析失败也进入 `error`，不再应用后面的事件，直到重试成功。
8. **每次写入后**（快照、推送、补读、历史页）：`pending` 里非空的 `submissionId` 或 `messageId` 已经出现在 model 里的那几条去掉（9.9.11）。

所有写入都按 `seq` 的顺序直接进行，没有第二条路径，所以不会出现“后到的结果写在先到的推送前面”的问题。

**归约**（`apply-event.ts`，纯函数，在 `runInAction` 里调用；快照和历史页里的 `TurnContent` 用同样的函数写入）

| 事件                             | 对 model 的改动                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `message.created`                | 加 `MessageModel`，挂到所在轮次的 `messageIds`                                                                            |
| `turn.started`、`turn.completed` | 没有这一轮就新建 `TurnModel`；有就整条替换 `turn`。`turn.completed` 时清掉 `stopping`                                     |
| `item.started`                   | 没有这个条目就新建，按 `firstSeq` 插进所在轮次的 `itemIds`；有就合并字段                                                  |
| `item.delta`                     | 把 `text` 追加到 `field` 指定的字段                                                                                       |
| `item.updated`                   | 只合并带了的字段（条目用 `omitempty`，常常只有 `elapsed_ms`），不清掉已有的 `text`、`output`                              |
| `item.completed`                 | 没有这个条目就新建（已结束的轮次只有 `final` 事件，没有 `item.started`）；有就整条替换 `status`、`text`、`output`、`data` |
| `interaction.requested`          | 没有这条记录才新建，挂到所在轮次；已有的不覆盖（快照里的当前记录比重放的事件新，例如 `detached`）                         |
| `interaction.resolved`           | 整条替换记录，清掉 `answering`                                                                                            |
| `queue.updated`                  | `revision` 比已有的大才替换                                                                                               |
| `submission.updated`             | 整条替换这条提交                                                                                                          |
| `conversation.updated`           | 合并变了的 `settings`；其余字段由列表推送更新，这里不重复存                                                               |

- 条目的事件按 `seq` 去重：`seq <= lastSeq` 的跳过（历史页和实时推送会重叠）。
- 不认识的事件 `type` 视为解析失败（daemon 和 app 同版本）。
- 命令的返回值不写轮次：`submit` 返回的 `turn` 只用来记下轮次 id（中断时用），轮次的状态只来自事件。否则一轮很快就发出失败时，迟到的返回会把已经收到的 `failed` 改回 `running`。命令返回的 `Queue` 同样按 `revision` 比较后再写。

#### 9.9.10 不设写入节拍

chovy-multica 用 30 毫秒的 `CommitCadence` 把推送攒起来再写，原因是它每次写入后要重跑 12 个阶段的投影，开销大。这里不需要：

- daemon 已经把流式输出按 50 毫秒合并成一批（9.3.20），每批推送本身就是一次批量；
- 每批推送在一次 `runInAction` 里写完，MobX 只通知读到变化字段的组件，投影不会因为文本变化重算（9.9.6）；
- 只有一条写入路径（9.9.9），不会出现缓冲里的旧推送和直接写入的结果交错的问题。评审指出，加一层缓冲后补读的结果会写在缓冲中的推送前面，导致流式文本丢一段。

如果以后实测同时流式输出的对话多、渲染跟不上，再加节拍，并且所有直接写入之前都要先把缓冲写完。

#### 9.9.11 输入框和发送

**输入框**（`IComposerService`，每个对话或新对话一份 `ComposerModel`）

| 用户的动作                                     | 处理                                            |
| ---------------------------------------------- | ----------------------------------------------- |
| 粘贴或拖入没有本地路径的文件（截图、网页图片） | `upload`，附件显示进度，可以取消                |
| 粘贴的文字不小于 32 KiB                        | 作为文本文件 `upload`（9.3.23）                 |
| 拖入有本地路径的图片                           | `importFile`，由 daemon 复制                    |
| 拖入有本地路径的其他文件、文件夹               | 只记进 `paths`，不复制、不限大小                |
| 移除附件                                       | 上传中就取消；已经上传的不通知 daemon（9.3.23） |

- 本地路径通过 infra 的 `IHostFileService.getPathForFile(file)` 取（9.9.14）。
- 有附件还在上传或上传失败时不能发送。
- 对话被 LRU 释放或删除时，它的输入框一起释放（由对外服务调用 `IComposerService.release`）。

**设置**（2026-11-21 确认：记在输入框对应的服务里）

- 输入框里选的模型、推理强度、服务档位、权限档位都记在 `ComposerModel.settings`。打开对话时用对话的设置初始化。新对话用上次用过的 agent 和设置，只记在内存里，重启后用 daemon 的默认（和草稿不保留一致）。
- 模型、推理强度、服务档位：改了记进 `dirty`。随下一条 `Submit` 作为设置覆盖发出（包括 steer 改走 `Submit` 的情况），记下发出去的值。daemon 在这条消息开一轮时把设置写进对话，推送 `conversation.updated`（9.3.21）。收到的设置和 `dirty` 里记下的值相同，才清掉这一项。所以：
  - steer 不带设置，运行中改了设置，`dirty` 一直留到下一条 `Submit`；
  - 消息进了队列还没开一轮时，`dirty` 不清，用户移除了这条排队的消息，设置也不会丢；
  - 发送失败，`dirty` 不变。
- 权限档位：改了由 `IComposerService` 立即调 `updateSettings`（9.3.22：对话有 session 时先送到 agent），失败时改回并记下 `settingsError`。新对话还没有 id，随 `createConversation` 一起带上。
- 收到 `conversation.updated` 的设置时，不在 `dirty` 里的项跟着更新，在 `dirty` 里的保留用户的选择。

**流程**

```
send(id):
  从 IComposerService 取出内容和 dirty 的设置，加一条 PendingMessage（sending），清空输入框
  有正在运行的轮次 → steer（不带设置）
      成功：记下 messageId
      返回“没有正在运行的轮次” → 改走 submit
  没有              → submit（带 dirty 的设置作为覆盖；daemon 决定立即发出还是排队）
      attached：记下 submissionId 和轮次 id
      queued：去掉 PendingMessage，这条显示在队列里
  失败 → PendingMessage 改成 failed，记下 code、message、traceId
```

- 消息可能先通过推送、补读或快照到达，也可能先拿到返回：每次写入后（9.9.9 第 8 步）和拿到返回后都检查一次，`submissionId` 或 `messageId` 已经出现在 model 里就去掉 `PendingMessage`。空的 id 不参与比较（steer 的消息没有 `submissionId`）。快照写入不清空 `pending`。
- 失败的 `PendingMessage` 留在对话末尾，`resend(id, { pendingKey })` 用同一份内容重新走一遍上面的流程；已上传的文件复用 `fileId`。重启后它就没了（草稿不保留）。
- 一轮发出失败（已受理，但发给 agent 时失败，9.3.22）：这一轮 `failed` 并且没有任何条目时，提供 `resend(id, { turnId })`，用这一轮的用户消息（文本、文件、路径）再 `submit` 一次，开新的一轮，失败的那一轮保留。运行中途失败的轮次已经有输出，不提供重新发送，避免重复它已经做过的操作。队列暂停并且还有消息时，重新发送的这条会排在队尾，和普通的排队一样显示。
- 用户主动选择“排队”而不是 steer 的入口随界面定。

**新建对话**

1. 点“新建”：`createDraft()` 返回一个本地 key（`new:<uuid>`），建 `NewConversationModel` 和它的 `ComposerModel`，agent 和设置取上次用过的，目录为空。
2. 选目录：`IHostFileService.chooseDirectory()`，写进 `cwd`。
3. 第一次 `send(key)`：`createConversation({ provider, cwd, settings })` → 用返回的 id `open`（订阅、等 `ready`、取快照）→ 把输入框从 key 移到对话 id（`IComposerService.move`）→ 按上面的流程 `submit`。服务发出一次性事件 `onDidCreateConversation(key, conversationId)`，标签页的服务据此换成对话 id，并接手持有。
4. `createConversation` 失败：留在新对话里，显示错误，内容不丢。`submit` 失败：对话已经存在，按发送失败处理。
5. 关掉没发送过的新对话：`discardDraft(key)`，内容直接丢弃。

#### 9.9.12 其他命令

| 方法                                         | 调用                                                                                                          | 本地状态         | 结束                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------- |
| `interrupt(id)`                              | `interruptTurn(id, 轮次 id)`。轮次 id 取正在运行的那一轮；还没收到它的事件时，用 `submit` 返回里记下的轮次 id | 轮次 `stopping`  | `turn.completed`；请求失败时清掉 `stopping`，记下 `stopError`              |
| `answer(id, interactionId, answer)`          | `answerInteraction`                                                                                           | 交互 `answering` | `interaction.resolved`；失败时清掉并记下错误                               |
| `resumeQueue(id)`                            | `updateQueue(resume, revision)`                                                                               | —                | 返回的 `Queue`（按 `revision` 比较后写）；版本不对时 `getQueue` 后再试一次 |
| `removeQueued(id, submissionId)`             | `updateQueue(remove, revision)`                                                                               | —                | 同上                                                                       |
| `setDirectory(id, cwd)`                      | `setDirectory`                                                                                                | 失败时提示       | 列表推送                                                                   |
| `rename(id, title)`、`archive(id, archived)` | `updateConversation`                                                                                          | 同上             | 同上                                                                       |
| `remove(id)`                                 | `deleteConversation`                                                                                          | —                | 列表收到删除后按 9.9.8 第 4 步处理                                         |

中断时命令行还在启动的那几秒，要等启动完才会停下（9.3.22“中断”），这期间轮次一直显示 `stopping`。

#### 9.9.13 契约（草案）

对外服务：

```ts
interface IAgentConversationService {
  readonly list: IConversationListModel;
  readonly agents: IAgentCatalogModel;
  readonly onDidCreateConversation: Event<[key: string, conversationId: string]>;
  readonly onDidDeleteConversation: Event<[conversationId: string]>;

  conversation(id: string): IConversationModel | undefined;
  open(id: string): IDisposable; // 由标签页的服务调用
  loadOlder(id: string): Promise<void>;
  retry(id: string): void;

  createDraft(): string;
  draft(key: string): INewConversationModel | undefined;
  discardDraft(key: string): void;
  chooseDirectory(idOrKey: string): Promise<void>;

  composer(idOrKey: string): IComposerModel; // 以下几个转发给 IComposerService
  setText(idOrKey: string, text: string): void;
  addFiles(idOrKey: string, files: readonly File[]): void;
  removeAttachment(idOrKey: string, key: string): void;
  setSettings(idOrKey: string, patch: Partial<Settings>): void;
  send(idOrKey: string): void;
  resend(id: string, target: { pendingKey: string } | { turnId: string }): void;

  interrupt(id: string): void;
  answer(id: string, interactionId: string, answer: Answer): void;
  resumeQueue(id: string): void;
  removeQueued(id: string, submissionId: string): void;
  setDirectory(id: string, cwd: string): void;
  rename(id: string, title: string): void;
  archive(id: string, archived: boolean): void;
  remove(id: string): void;

  loadAgents(): void;
  loadModels(provider: Provider): void;
}
```

内部服务：

```ts
interface IComposerService {
  composer(idOrKey: string): IComposerModel; // 没有就按传入的初始设置新建
  init(idOrKey: string, settings: Settings): void; // 打开对话、新建草稿时
  setText(idOrKey: string, text: string): void;
  addFiles(idOrKey: string, files: readonly File[]): void;
  removeAttachment(idOrKey: string, key: string): void;
  setSettings(idOrKey: string, patch: Partial<Settings>, conversationId?: string): void; // 权限档位有 id 时立即更新
  canSend(idOrKey: string): boolean;
  take(idOrKey: string): { content: SubmitItem; sentSettings: Partial<Settings> }; // 取出并清空文本和附件
  restore(idOrKey: string, content: SubmitItem): void; // 取出后发现不能发时放回
  receiveSettings(idOrKey: string, settings: Settings): void; // conversation.updated、快照；按 dirty 规则合并
  move(fromKey: string, toConversationId: string): void; // 新对话创建后
  release(idOrKey: string): void; // LRU 释放、删除、丢弃草稿
}
```

- 命令都不返回 Promise：结果写进 model（失败状态、错误），界面只读 model。`loadOlder` 例外，界面要知道这一页什么时候读完再测量。
- `loadAgents`、`loadModels` 第一次调用时读，之后用缓存；新对话打开或模型菜单展开时调。

#### 9.9.14 要改的地方

| 位置                                             | 改动                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/infra/src/daemon-stream`               | `DaemonEvent` 带 `payload`；`subscribe` 返回带 `ready` 的订阅，收到 `Subscribed` 时为 true（9.9.7）。阶段 15 的“例外”里改 `daemon-stream` 时按这个接口做                                                                                                                                                                                                                                                                 |
| `packages/infra/src/daemon-transport`            | 通用的文件能力，不认识任何业务：`resourceUrl(path): string`（带 file key 的地址，给 `<img>` 用）；`upload(path, blob, { headers, onProgress, signal })`（`XMLHttpRequest`，带进度和取消，返回 3.1 的返回体里的 `data`）。endpoint 和 file key 在 `Starting` 阶段解析好、存在服务里，所以 `resourceUrl` 是同步的。file key 由渲染进程用 token 自己算（9.3.23，WebCrypto 的 HMAC-SHA256），不经过主进程                    |
| `packages/infra/src/host-file`（新）             | `IHostFileService`（2026-11-21 确认）：`chooseDirectory(): Promise<string \| undefined>`、`getPathForFile(file): string \| undefined`。契约在 infra，桌面端用 `IDesktopBridgeService` 实现（7.10“平台差异”）                                                                                                                                                                                                             |
| 主进程、preload                                  | 选目录的系统对话框（9.3.21）；`webUtils.getPathForFile`（9.3.23）                                                                                                                                                                                                                                                                                                                                                        |
| pnpm catalog、`packages/data-service`            | 加 `zod`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `biome-plugins/model-shape.grit`                 | TS-MDL-01 允许 `makeAutoObservable(this, overrides)`（现在只认 `makeAutoObservable(this)`）                                                                                                                                                                                                                                                                                                                              |
| `scripts/arch-check-test.mjs`                    | 补上带 overrides 的样例                                                                                                                                                                                                                                                                                                                                                                                                  |
| `daemon/internal/platform/agent/agentimpl/codex` | 后台终端的续接（同一个后台进程后续的输入输出被 Codex 报成新的命令条目，输出里带 “Process running with session ID”）并回原来的命令条目，先验证 app-server 的实际行为。其余特殊情况 adapter 已经处理：`error` 通知只写日志、不产生条目，不认识的通知忽略，工具统一成 `command`、`file_change`、`tool_call`，文件改动的类型已规范化                                                                                         |
| daemon（阶段 15）                                | 9.9.3 的事件 `payload`（资源类事件带完整资源）、`request`、`answer` 的 `json` 标签；`Message` 加 `role`、`paths`（`message` 表加 `paths` 列，存 JSON），`Turn` 加 `usage`，`Interaction` 加 `item_id`、`resolved_at`，摘要加 `list_seq`；批量取消交互时逐条写 `interaction.resolved`；交互事件标为 `final`，快照和 `ListTurns` 每一轮带交互的当前记录；`conversation.deleted` 推送；`samples/agent-conversation/` 的样例 |

#### 9.9.15 测试

| 对象                           | 测什么                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| data-service 的 mapper、schema | 逐个解析 `samples/agent-conversation/` 的样例并转成驼峰；proto 和 JSON 两条路得到相同的领域对象；透传字段保持原样；请求转回下划线                                      |
| `apply-event.ts`               | 每种事件的归约；只有 `final` 事件的轮次；重复和乱序的条目事件；`item.updated` 只合并带了的字段；`interaction.requested` 不覆盖已有记录；旧 `revision` 的队列不覆盖新的 |
| `project-turn-rows.ts`         | 规则表的每一条，以及 9.9.6 的例子；`role` 为 `assistant` 的消息不出行                                                                                                  |
| `ListManager`                  | 读的过程中到的推送和删除；乱序的摘要；删除挡住旧摘要；重读时消失的行；被删对话的清理                                                                                   |
| `ConversationManager`          | 用假的 data-service：`ready` 之前的推送、缺口补读、补读期间的推送、`ResyncRequired` 时刷新函数立即返回且只补读被持有的对话、读历史、出错和重试、LRU 释放和重新打开     |
| `IComposerService`             | 各种附件的处理；`dirty` 的清除条件（排队、移除、失败、steer）；权限档位立即生效和失败回滚；`receiveSettings` 不覆盖 `dirty` 的项；`move`、`release`                    |
| 发送                           | steer 改走 submit；消息先于返回到达（推送、补读、快照三种途径）；空 id 不误删；失败和重发；发出失败的轮次才能重发；新对话的创建和失败                                  |
| 组装                           | 逐个创建服务和启动 job（7.11）；启动 job 不等列表读完；MobX 在 action 外修改即失败（7.7）                                                                              |
| 性能                           | 一个流式条目的 delta 不让 `rows`、`finalItemId` 重新计算（数 computed 的执行次数）                                                                                     |

#### 9.9.16 chovy-multica 有、这里不迁的

| 内容                                                           | 处理                                                 |
| -------------------------------------------------------------- | ---------------------------------------------------- |
| 多设备、多工作区；`store_generation`；其他设备的快照缓存       | 不做                                                 |
| `request_id` 身份、ledger、用 sessionStorage 暂存未确认的发送  | 不做（不做幂等）                                     |
| `ActivationService`（客户端生成 id、激活超时）                 | 不需要：创建是短操作，agent 在第一次 `Submit` 时启动 |
| `CommitCadence`（30 毫秒写入节拍）                             | 不需要（9.9.10）                                     |
| 编辑后重试、fork、完成后的已读标记、会话导航、预热用的焦点通知 | 第二批                                               |
| 队列的暂停、停止、立即发送、排序                               | 第二批                                               |
| 资源面板                                                       | 第三批                                               |

#### 9.9.17 待定

- 界面组件：对话流组件的来源（搬 `vendor/tutti` 的视图还是按本项目分层重写）、第一批界面的范围、用户主动“排队”的入口。
- 标签页的服务放在哪里（app 还是一个标签页 feature），它负责持有打开的对话（9.9.9）。
- 前端的实施阶段：在第 10 节加一个阶段，只做逻辑层和数据，用无界面的测试验收。

#### 9.9.18 评审记录（2026-11-21）

两个 subagent 分别从架构和逻辑评审了本节的第一版，结论逐条对照文档和代码核实后改进了方案：

| 问题                                                                                                                                                                                                                                                         | 改法                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `Message` 没有 `role`，agent 的文字消息会被当成用户消息                                                                                                                                                                                                      | 加 `role`，只有用户消息出行（9.9.3、9.9.6）                             |
| 已结束的轮次只有 `final` 事件，归约只在 `item.started` 时建条目；交互在历史里会消失                                                                                                                                                                          | `item.completed` 也能建条目；交互事件标 `final`，每一轮带交互的当前记录 |
| 消息的 `paths` 在库里没有存处，重发和历史都拿不到                                                                                                                                                                                                            | `message` 表加 `paths`，`Message` 资源加字段（阶段 15）                 |
| 事件 `payload` 缺字段，要把外壳拼进去                                                                                                                                                                                                                        | 资源类事件带完整资源，和 proto 资源字段相同，样例覆盖两边               |
| 刷新函数要等补读完才返回，会拖住所有推送；失败时反复重连                                                                                                                                                                                                     | 刷新函数只启动补读、立即返回、不抛错；只补读被持有的对话                |
| 列表没有按行比较序号，乱序的推送和读的结果会覆盖新数据、找回已删除的对话                                                                                                                                                                                     | 摘要带 `list_seq`，按行比较，删除记下序号，读的过程中暂存推送           |
| 30 毫秒的写入节拍和直接写入交错，会丢流式文本                                                                                                                                                                                                                | 去掉节拍，只有一条按 `seq` 的写入路径（9.9.10）                         |
| 批量取消交互没有事件，界面上的按钮一直在                                                                                                                                                                                                                     | daemon 逐条写 `interaction.resolved`                                    |
| 待确认的消息只和推送对比，消息从快照到达时会显示两遍                                                                                                                                                                                                         | 每次写入后检查；空 id 不比较                                            |
| 排队时清掉 `dirty`，移除排队消息后设置丢失                                                                                                                                                                                                                   | 收到相同的设置才清                                                      |
| `submit` 返回的轮次覆盖已收到的失败状态；命令返回的队列覆盖新的                                                                                                                                                                                              | 轮次只来自事件；队列按 `revision` 比较                                  |
| 组件调用 `open` 等于用 `useEffect` 驱动订阅                                                                                                                                                                                                                  | 持有者是标签页的服务                                                    |
| 同步的 `fileUrl` 在无状态的 data-service 里做不到；file key 的来源前后矛盾                                                                                                                                                                                   | 放到 infra 的 `daemon-transport`；渲染进程自己算 file key               |
| `IComposerService` 没有契约                                                                                                                                                                                                                                  | 补上（9.9.13）                                                          |
| 其他：`ready` 释放后 reject；有状态的类不以 `-manager` 结尾；`item.updated` 整条替换会清掉文本；启动 job 等列表；`DaemonRequestError` 的字段名；`zod` 依赖；`queue_count` 的名字；`ItemModel` 的拆分；摘要字段两处存；发出失败和中途失败的区分；中断请求失败 | 逐条改在对应小节                                                        |

### 9.10 智能体的界面（第一批，2026-11-22 确认）

本节定智能体和技能页面的逻辑层、数据，以及 ui、daemon 要补的东西。页面长什么样、怎么交互，见 design.md 的「智能体页面」；后端见 9.3.26。标“草案”的名字和签名实现时可以调整，调整后把这里改成实际的写法。本节经过一个 subagent 评审，按评审结果改过（9.10.13）。

#### 9.10.1 参考和原则

- **1:1 复刻**：参考 chovy-multica 2026-11-21 的 main（`6503e9f55`）桌面端的智能体和技能页面。截图在 `docs/reference/multica-agent-ui/`，源码在 multica 的 `packages/views/agents`、`packages/views/skills`、`packages/views/layout`、`packages/core/agents`。
- **照着画，不搬代码**：multica 用 TanStack Query、zustand、base-ui 和大量任意值的 Tailwind 类，这些在本项目都不允许（7.6–7.12、design.md）。照搬的是结构、尺寸、文案和交互，代码按本项目的分层重写：数据走 data-service，状态和逻辑在 feature 的 MobX 服务里，控件从 `@batonai/ui` 取，缺的先补到 `packages/ui`。
- **尽量少转换**（7.1）、**规则只在 daemon**：前端只有 data-service 一处转换；记忆文件的解析、各字段的校验都在 daemon，前端只做能提前做的提示，以 daemon 的结果为准。
- **逻辑先行**（7.10）：不挂载界面也能完整跑通和测试所有命令；页面只读 model、调用服务的方法。
- **范围**：design.md「智能体页面」列出的内容。和对话有关的部分以后随智能体对话的界面一起做。

#### 9.10.2 分层和目录

```
daemon      AgentService  SkillService  AgentMemoryService  ProviderService  DaemonService  FileService
                 │             │               │                   │               │              │
data-service  agent-data    skill-data   agent-memory-data     provider-data   daemon-info-data  file-data
              （新）         （新）        （新）               （已有）         （已有）           （已有）
              agent-presentation-data（新）：列表的显示设置和筛选，存在渲染进程本地
              agent-draft-data（新）：创建智能体的草稿，存在渲染进程本地
                 └─────────────┴───────┬───────┴───────────────────┴───────────────┴──────────────┘
features                      packages/features/agent（新，用 pnpm new:feature 生成）
                              对外只有 IAgentService（9.10.7）；内部可以拆 manager 和内部服务
                              views：智能体列表、创建、详情（含设置弹窗和记忆）、技能列表、技能详情
                                       │
ui                            packages/ui：补齐 9.10.9 的组件和 Storybook 示例
                                       │
apps/desktop                  registrations/agent/：页面、图标栏入口、对象标签；删掉 planned-pages 里的智能体
```

- 智能体、技能、记忆在 daemon 是同一个 biz 模块，前端也放在同一个 feature：技能详情要列出智能体，智能体详情要挂技能，拆开就要互相引用。
- Provider 目录（列表、版本、模型）由 provider-data 提供，主机名由 daemon-info-data 提供。feature 自己持有这些 model，不复用 agent-conversation 的（feature 之间不互相引用）。

#### 9.10.3 数据

data-service 把下划线键名改成驼峰并用 zod 校验，其余结构跟协议一致（7.1）。以下为领域类型。

| 类型                               | 字段                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Agent`                            | `agentId`、`name`、`description`、`avatar`、`provider`、`instructions`、`model`、`reasoningEffort`、`serviceTier`、`permissionMode`、`customEnv`、`customArgs`、`mcpConfig`、`conversationStarters`、`disabledRuntimeSkills`、`skills`（`skillId`、`enabled`）、`archivedAt`、`createdAt`、`updatedAt` |
| `AgentInput`                       | `Agent` 里可写的字段，都可选；`CreateAgentInput` 要求 `name`、`provider`                                                                                                                                                                                                                               |
| `ConversationStarter`              | `label`、`prompt`（9.10.10）                                                                                                                                                                                                                                                                           |
| `McpConfig`                        | `mcpServers`：名字到 `{ command, args, env, url }`                                                                                                                                                                                                                                                     |
| `Skill`                            | `skillId`、`name`、`description`、`content`、`files`（`path`、`content`）、`createdAt`、`updatedAt`                                                                                                                                                                                                    |
| `SkillPatch`                       | `name`、`description`、`content`、`files`，都可选；带 `files` 时整组替换                                                                                                                                                                                                                               |
| `ListedSkill`                      | `skill`、`agents`（`agentId`、`name`）                                                                                                                                                                                                                                                                 |
| `RuntimeSkill`                     | `name`、`description`、`path`                                                                                                                                                                                                                                                                          |
| `MemoryEntry`                      | `path`、`title`、`description`、`body`、`source`、`createdAt`、`updatedAt`、`document`（9.10.10）                                                                                                                                                                                                      |
| `MemoryTrashEntry`                 | `trashPath`、`originalPath`、`title`、`deletedAt`                                                                                                                                                                                                                                                      |
| `MemoryHit`                        | `path`、`title`、`snippet`                                                                                                                                                                                                                                                                             |
| `MemoryIndex`                      | `index`（`MEMORY.md` 的全文）、`root`（记忆目录的绝对路径）（9.10.10）                                                                                                                                                                                                                                 |
| `ProviderRuntime`、`ProviderModel` | provider-data 已有；`ProviderRuntime` 加 `command`（9.10.10）                                                                                                                                                                                                                                          |
| `ListDisplay`                      | `sort`（字段和方向）、`columns`（可见列）、`filters`（按列表分别定义），智能体列表还有 `scope`（当前范围）。搜索词离开列表时清空（design.md「状态记忆」）                                                                                                                                              |

- 条目所在的分类（feedback、project、reference）由路径的第一段得出，用 getter，不另存。
- 头像是 `file_id` 或 `emoji:<字符>`。创建时随机给一个 emoji，和 multica 一样；换成图片时先经 file-data 上传，再把 `file_id` 写进智能体。
- 智能体和技能没有推送（9.3.26 只推送对话）。每个命令成功后用返回的对象替换 model 里的那一份。挂载、取下、暂停技能会改变技能列表的「被谁使用」，这类命令成功后重新读一次技能列表。

#### 9.10.4 data-service

每个 RPC 一个类型化方法，失败时抛 `DaemonRequestError`（带业务状态码），返回的数据解析失败时抛各自的 `XxxDataError`（照 `daemon-info-data`）。

```ts
interface IAgentDataService {
  listAgents(archived: boolean, signal?: AbortSignal): Promise<Agent[]>;
  getAgent(agentId: string, signal?: AbortSignal): Promise<Agent>;
  createAgent(input: CreateAgentInput): Promise<Agent>;
  updateAgent(agentId: string, input: AgentInput): Promise<Agent>; // 只带要改的字段
  archiveAgent(agentId: string): Promise<Agent>;
  restoreAgent(agentId: string): Promise<Agent>;
}

interface ISkillDataService {
  listSkills(signal?: AbortSignal): Promise<ListedSkill[]>;
  getSkill(skillId: string, signal?: AbortSignal): Promise<Skill>;
  createSkill(name: string, description: string): Promise<Skill>;
  updateSkill(skillId: string, patch: SkillPatch): Promise<Skill>;
  deleteSkill(skillId: string): Promise<void>;
  setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<Agent>;
  setAgentSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<Agent>;
  setDisabledRuntimeSkills(agentId: string, names: readonly string[]): Promise<Agent>;
  listRuntimeSkills(provider: AgentProvider, signal?: AbortSignal): Promise<RuntimeSkill[]>;
}

interface IAgentMemoryDataService {
  getMemoryIndex(agentId: string, signal?: AbortSignal): Promise<MemoryIndex>;
  listMemory(agentId: string, signal?: AbortSignal): Promise<MemoryEntry[]>;
  readMemory(agentId: string, path: string, signal?: AbortSignal): Promise<MemoryEntry>;
  searchMemory(agentId: string, query: string, signal?: AbortSignal): Promise<MemoryHit[]>;
  writeMemory(agentId: string, entry: MemoryWrite): Promise<MemoryEntry>;
  writeMemoryDocument(
    agentId: string,
    path: string,
    document: string,
    expectedUpdatedAt?: string,
  ): Promise<MemoryEntry>;
  deleteMemory(agentId: string, path: string): Promise<void>;
  listTrash(agentId: string, signal?: AbortSignal): Promise<MemoryTrashEntry[]>;
  readTrash(agentId: string, trashPath: string, signal?: AbortSignal): Promise<MemoryEntry>;
  restoreMemory(agentId: string, trashPath: string): Promise<MemoryEntry>;
  clearMemory(agentId: string): Promise<void>;
}

interface IAgentPresentationDataService {
  // 照 conversation-presentation-data，同步读写
  readListDisplay<K extends keyof ListDisplay>(list: K): ListDisplay[K] | undefined;
  writeListDisplay<K extends keyof ListDisplay>(list: K, display: ListDisplay[K]): void;
}

interface IAgentDraftDataService {
  // 照 conversation-draft-data，同步读写，失败抛给调用方
  readDraft(key: string): AgentDraft | undefined;
  writeDraft(key: string, draft: AgentDraft): void; // step、provider、input、skillIds 和复制的停用项
  deleteDraft(key: string): void;
}
```

日期用 RFC 3339 字符串。记忆文档的版本保留 protobuf 时间戳的纳秒精度，写入时按原精度还原。带全文的读写方法校验 `document`，列表、结构化写入和恢复的结果可携带空的 `document`。字段映射覆盖消息的结构键，MCP 服务名和环境变量键由用户定义。

#### 9.10.5 model

model 是贫血的（7.6），直接持有领域对象，用性能最高的写法。

| Model                  | 字段                                                                                                                                                                            | 要点                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `AgentListModel`       | `agents: Map<id, Agent>`（含已归档）、`status`、`error`、`display`（`ListDisplay`）、`query`（搜索词）                                                                          | 排序筛选后的 id 列表、两个范围的数量是 getter；`Agent` 整条替换，Map 用 `observable.shallow`                               |
| `AgentDraftModel`      | `key`、`draft`、`step`、`dirty`、`errors`、`creating`、`uploadingAvatar`、`createdAgentId`、`skillError`、`error`                                                               | 一个创建标签一份；改动写进 agent-draft-data；「复制一个」用已有智能体初始化（9.10.6）                                      |
| `AgentEditModel`       | 显式保存的分区各一份草稿：`instructions`、`customEnv`、`customArgs`、`mcpServer`（正在编辑的那一个）；每份带 `dirty`、`saving`、`error`。另有 `autosave`（「通用」的排队状态）  | 打开智能体详情时建，关掉标签时释放；离开确认读 `dirty`。开场建议在设置弹窗里逐条编辑，点「完成」时走自动保存，不单独存草稿 |
| `AgentMemoryModel`     | `index`、`entries`、`trash`、`selected`（路径或回收站路径）、`document`（完整文本）、`documentBytes`、`baseUpdatedAt`、`dirty`、`saving`、`conflict`、`query`、`hits`、`status` | 每个智能体一份，打开记忆分区时读取，切回来时重读                                                                           |
| `SkillListModel`       | `skills: Map<id, ListedSkill>`、`status`、`error`、`display`、`query`                                                                                                           | 同 `AgentListModel`                                                                                                        |
| `SkillModel`           | `skill`、`status`、`error`；编辑中的 `files: Map<path, string>`、`added`、`removed`、`saving`                                                                                   | getter `dirtyCount` 给「已修改：n 个文件」用                                                                               |
| `ProviderCatalogModel` | `providers`、`hostname`、`models: Map<provider, ProviderModel[]>`、各自的加载状态                                                                                               | 启动 job 读 Provider 列表和主机名；模型在第一次用到某个 Provider 时读                                                      |
| `RuntimeSkillsModel`   | 每个 Provider 一个 model，含 `skills`、`status`、`error`                                                                                                                        | 打开设置的技能分区时读，「刷新」重读                                                                                       |

#### 9.10.6 规则

- **校验**：daemon 的规则是名称必填且不重名；描述最多 255 字；开场建议最多 3 条、标题 1–80 字、内容 1–4000 字；技能名是小写字母、数字和连字符，1–64 个字符；技能文件路径按 9.3.26；记忆的标题 1–100 字、描述 1–200 字、正文不为空且最多 8 KB。前端在能提前判断的地方先提示，最终以 daemon 返回的状态码为准。
- **错误提示**：返回体不带错误详情（3.2），界面按状态码显示中文。对照表放在 feature 里，覆盖 `206` 段的所有码和 `202015`；没有对照的码显示通用的「操作失败」加 `trace_id`。保留的参数和环境变量只有一个码 `206008`，提示「包含 BatonAI 保留的参数或环境变量」，不指出具体哪一项。
- **自动保存**：设置弹窗「通用」的文本在输入停顿 500ms 后保存，选择类和完成的开场建议立即保存。同一个智能体的写入按 ID 排队，读取每个字段最新待保存的值。失败时保留在 `autosave.input` 并发出错误，支持手动重试。
- **显式保存**：指令、环境变量、自定义参数、MCP、技能文件、记忆。保存时整组提交；有改动时离开要确认。
- **记忆文档**：编辑器里是完整的文件（YAML 头加正文），原样交给 daemon 的 `WriteMemoryDocument`，由 daemon 解析和校验（9.10.10）。daemon 报冲突（`206014`）时设 `conflict`，提示「这条记忆已被智能体更新」，可以选择重新读取或覆盖。
- **创建时挂技能**：`CreateAgent` 不带技能，创建成功后再调 `SetAgentSkills`。挂技能失败时智能体已经建好，照样进入第 3 步，并提示「技能没有挂上」和原因，可以在详情页重试；草稿在创建成功时删除。
- **复制一个**：打开一个新的创建标签，从第 2 步开始，复制名称（加「副本」）、描述、头像、Provider、指令、模型、推理强度、速度、权限、环境变量、自定义参数、MCP、开场建议、技能（含暂停状态）和关掉的 Provider 技能。创建成功后依次调 `SetAgentSkills`、`SetAgentSkillEnabled`、`SetDisabledRuntimeSkills`，失败的处理同上。
- **从技能添加到多个智能体**：对每个选中的智能体读出现有技能、加上这个技能再调 `SetAgentSkills`，逐个执行。部分失败时 Toast 写明成功几个、失败的是哪几个。列表不显示已归档的智能体。
- **归档的智能体**：已知归档状态时，feature 在本地拒绝修改命令。恢复命令可用。

#### 9.10.7 契约

[`IAgentService`](../packages/features/agent/src/agent/agent.interface.ts) 是 feature 唯一的对外服务。以下方法配合只读 model 使用。

```ts
interface IAgentService extends BrandedService {
  readonly agents: IAgentListModel;
  readonly skills: ISkillListModel;
  readonly providers: IProviderCatalogModel;
  readonly inspectorLayout: AgentInspectorLayout;
  readonly onError: Event<[AgentNotice]>;
  readonly onDidAutosave: Event<[agentId: string]>;

  loadProviderCatalog(): Promise<void>;
  loadProviderModels(provider: Provider): Promise<void>;
  runtimeSkills(provider: AgentProvider): IRuntimeSkillsModel;
  refreshRuntimeSkills(provider: AgentProvider): Promise<void>;

  openList(list: keyof ListDisplay): IDisposable;
  refreshList(list: keyof ListDisplay): Promise<void>;
  setAgentScope(scope: IAgentListModel['scope']): void;
  setListDisplay<K extends keyof ListDisplay>(list: K, display: ListDisplay[K]): void;
  setListQuery(list: keyof ListDisplay, query: string): void;

  agent(agentId: string): Agent | undefined;
  setInspectorLayout(change: Partial<AgentInspectorLayout>): void;
  openAgent(agentId: string): IDisposable;
  edit(agentId: string): IAgentEditModel | undefined;
  update(agentId: string, input: AgentAutosaveInput): void;
  updateExecution(
    target: { agentId: string } | { draftKey: string },
    change: AgentExecutionChange,
    quiet?: boolean,
  ): void;
  retryUpdate(agentId: string): void;
  setEditDraft<K extends keyof AgentEditValues>(
    agentId: string,
    field: K,
    value: AgentEditValues[K],
  ): void;
  discardEditDraft(agentId: string, field: keyof AgentEditValues): void;
  saveInstructions(agentId: string): Promise<void>;
  stageCustomEnv(
    agentId: string,
    rows: readonly { key: string; value: string }[],
  ): string | undefined;
  parseEnvironment(
    rows: readonly { key: string; value: string }[],
  ): Readonly<Record<string, string>> | string;
  parseMcpServer(json: string): { server: McpServer } | { error: string };
  saveCustomEnv(agentId: string): Promise<void>;
  saveCustomArgs(agentId: string): Promise<void>;
  saveMcpServer(agentId: string): Promise<void>;
  removeMcpServer(agentId: string, name: string): Promise<void>;
  archive(agentId: string): Promise<void>;
  restore(agentId: string): Promise<void>;
  avatarUrl(avatar: string): string | undefined;
  setAvatar(agentId: string, avatar: AvatarInput): Promise<void>;
  addSkills(agentId: string, skillIds: readonly string[]): Promise<void>;
  setSkills(agentId: string, skillIds: readonly string[]): Promise<void>;
  setSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<void>;
  setRuntimeSkillEnabled(agentId: string, name: string, enabled: boolean): Promise<void>;

  createDraft(from?: { agentId: string }): string;
  restoreDraft(key: string): IAgentDraftModel;
  draft(key: string): IAgentDraftModel | undefined;
  updateDraft(key: string, patch: Partial<AgentDraft>): void;
  advanceDraft(key: string): boolean;
  setDraftAvatar(key: string, avatar: AvatarInput): Promise<void>;
  submitDraft(key: string): Promise<string>;
  discardDraft(key: string): void;

  memory(agentId: string): IAgentMemoryModel | undefined;
  openMemory(agentId: string): IDisposable;
  selectMemory(agentId: string, selection: MemorySelection): Promise<void>;
  refreshMemory(agentId: string): Promise<void>;
  reloadMemory(agentId: string): Promise<void>;
  setMemoryDocument(agentId: string, document: string): void;
  discardMemoryDocument(agentId: string): void;
  saveMemory(agentId: string, overwrite?: boolean): Promise<void>;
  deleteMemory(agentId: string, path: string): Promise<void>;
  restoreMemory(agentId: string, trashPath: string): Promise<void>;
  clearMemory(agentId: string): Promise<void>;
  searchMemory(agentId: string, query: string): Promise<void>;

  skill(skillId: string): ISkillModel | undefined;
  openSkill(skillId: string): IDisposable;
  createSkill(name: string, description: string): Promise<string>;
  selectSkillFile(skillId: string, path?: string): void;
  editSkillFile(skillId: string, path: string, content: string): void;
  addSkillFile(skillId: string, path: string): void;
  removeSkillFile(skillId: string, path: string): void;
  saveSkill(skillId: string): Promise<void>;
  discardSkill(skillId: string): void;
  deleteSkill(skillId: string): Promise<void>;
  addSkillToAgents(skillId: string, agentIds: readonly string[]): Promise<AddSkillResult>;
}
```

- 持有对象由页面注册方释放。列表首次持有时还原显示设置并加载数据，之后数据常驻。最后一个列表持有释放时清空搜索词。详情持有编辑器和记忆模型，进入记忆分区时通过 `refreshMemory` 读取。已有编辑时保留未保存的文档。属性面板宽度和开关通过 agent-presentation-data 保存。
- 技能文件编辑沿用技能的对象标签。选中的文件与草稿由技能模型持有，切换标签时可继续编辑。删除当前文件时选中 `SKILL.md`，离开编辑区或关闭有改动的标签时确认丢弃。
- 创建标签按 key 恢复草稿。第 1 步通过 `advanceDraft` 验证 Provider 后进入第 2 步。第 3 步由本次创建的结果派生。复制只初始化第 2 步的草稿，提交才创建智能体。
- `onError` 发出有作用域的错误，包含状态码和可用的 trace id。写命令失败保留输入，调用方可等待 Promise。创建后的技能失败通过 `skillError` 显示，批量添加通过 `AddSkillResult` 返回结果。`onDidAutosave` 发出保存成功的智能体 ID。
- `load-agent-catalog` 在 Ready 阶段读取 Provider 目录和主机名。失败写入相应加载状态，可通过 `loadProviderCatalog` 重试。`updateExecution` 在切换 Provider 或模型时清除依赖选项，属性面板的自动保存只在失败时提示。模型在首次需要时读取，Provider 自带技能在进入分区或刷新时读取。
- `addSkills` 在同一个智能体的写入队列里合并选中的技能。环境变量和 MCP 的编辑输入由 feature 校验，继续使用现有的写入字段。

#### 9.10.8 页面和入口

`apps/desktop/src/renderer/ui-configuration/registrations/agent/` 照 `agent-conversation/` 写，并删掉 `planned-pages.ts` 里的智能体：

| 页面 id     | 路径                     | 类型                        | 图标栏             |
| ----------- | ------------------------ | --------------------------- | ------------------ |
| `agents`    | `/agents`                | 入口                        | 智能体，`order` 40 |
| `skills`    | `/skills`                | 入口                        | 技能，`order` 45   |
| `agent-new` | `/agents/new/:key/:step` | 对象标签，所属入口 `agents` | —                  |
| `agent`     | `/agents/:agentId`       | 对象标签，所属入口 `agents` | —                  |
| `skill`     | `/skills/:skillId`       | 对象标签，所属入口 `skills` | —                  |

- 智能体标签的图标用它的头像。`UIPageRegistration` 的可选方法 `resolveIcon(params, services)` 从状态派生标签图标。解析结果为空时使用注册的静态图标，写法同 `resolveTitle`。
- `agent-new` 的标签恢复时，从 agent-draft-data 读回草稿；草稿已经不存在（例如已创建）时显示第 1 步的空白表单。关闭有改动的草稿标签前确认放弃；在第 3 步打开智能体时，用详情替换此标签的创建步骤历史。
- 技能的图标在 `@batonai/ui/icons` 里选最接近 multica 的一个，没有就加进白名单。

#### 9.10.9 ui 要补的组件

先查 `packages/ui` 已有的组合（`PageHeader`、`DetailLayout`、`PropertyList`、`SettingsSection`、`SelectionBar`、`EmptyState`、`ChoiceList`、`MultiSelect`、`Combobox`、`Dialog`、`Tabs`、`Textarea`、`Table`、`VirtualList`、`Avatar`、`ConversationMarkdown`），能扩展的扩展，不另起一套。可能要补的（名字是草案）：

| 组件                          | 用在哪里                 | 要点                                                                                                           |
| ----------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `CollectionList`              | 智能体和技能的列表       | 列定义、可见列、表头排序、行选择、行尾和右键菜单、骨架行；行高 36px，sticky 表头                               |
| `GuideEmptyState`、`Carousel` | 两个列表的首次为空       | 左文右卡片，卡片可左右切换，背后是骨架行                                                                       |
| `FlowShell`、`Stepper`        | 创建智能体               | 页头步骤条、贴底的底栏                                                                                         |
| `SettingsDialog`              | 智能体设置               | 左侧分组导航，按分区名定位；切换分区前询问有没有未保存的改动                                                   |
| `AvatarPicker`                | 头像                     | 预览、换图片（上传加裁剪）、emoji                                                                              |
| `MarkdownEditor`              | 指令、技能文件           | 「编辑 / 预览」切换、字数、底部操作区                                                                          |
| `CodeEditor`                  | 记忆                     | Monaco，Markdown 加 YAML 头的高亮，行号，YAML 语法检查，状态栏；Monaco 和它的 worker 只在 `packages/ui` 里配置 |
| `FileTree`                    | 记忆的目录树             | 文件夹折叠、计数、锁形和回收站图标、键盘上下选择                                                               |
| `KeyValueEditor`              | 环境变量、MCP 的环境变量 | 逐行和 `.env` 批量两种模式，值可隐藏                                                                           |
| `ListEditor`                  | 自定义参数、MCP 的参数   | 有序列表，行内添加、编辑、删除                                                                                 |
| `UnsavedBar`                  | 技能文件                 | 底部浮出「已修改：n 个文件」「丢弃」「保存修改」                                                               |
| `ClampedContent`              | 详情页的指令             | 限高、渐隐、「查看详情」展开                                                                                   |

每个组件写单测、Storybook 示例、浏览器测试和视觉基线；可复用的组合加进 design.md「共享组合」，并链接到示例。

#### 9.10.10 daemon 要补的

- **开场建议改成两部分**：multica 的开场建议是 `{label, prompt}`，阶段 18 存成了字符串，按「数据结构对齐 multica」改：
  - proto 加 `ConversationStarter { label, prompt }`，`Agent.conversation_starters` 和 `AgentInput` 的 `ConversationStarters.values` 使用该类型（允许的破坏性改动，前端和 daemon 一起发布，`pnpm breaking:proto` 的报错在 PR 里说明）；
  - biz 校验最多 3 条，标题 1–80 字、内容 1–4000 字，去掉首尾空白后为空的报错；
  - 迁移 `0022` 把已有的字符串改成 `{"label": 前 80 字, "prompt": 原文}`。
- **校验的状态码**：开场建议和描述长度现在报的是通用的 `ErrInvalidArgument`，各加一个 `206` 段的码（`invalid_conversation_starter`、`invalid_agent_description`），跑 `make gen-codes`。
- **记忆文件**：
  - `ReadMemory`、`ReadTrash` 返回的 `MemoryEntry` 加 `document`：完整的文件文本（YAML 头加正文）；
  - 加 `WriteMemoryDocument(agent_id, path, document, expected_updated_at)`：编辑已有条目，daemon 解析 YAML 头里的标题和描述，按记忆的规则校验，YAML 头里的时间和来源以 daemon 为准。解析失败报 `206017`，版本不匹配报 `206014`，省略版本时覆盖当前条目；
  - 加 `GetMemoryIndex(agent_id)`：返回当前 `MEMORY.md` 的全文和记忆目录的绝对路径。索引和新对话的快照使用相同的格式和排序，新对话的快照按 9.3.26 保留 8 KB 以内的最新条目，已生成的快照继续冻结。
- **Provider 的启动命令**：`ProviderRuntime` 加 `command`，是给人看的启动命令（例如 `claude`、`codex app-server`），用于「命令预览」。
- **主机名**：`DaemonInfo` 加 `hostname`，创建流程第 1 步显示。
- 新增的词已登记在 9.8 的智能体一节。

#### 9.10.11 测试和验收

- **data-service**：从 `samples/agent/` 读取 protobuf JSON 样例测试解析和键名转换，覆盖写入字段的存在性、记忆版本的精确回传以及本地设置和草稿的读写。
- **feature**：不挂界面测完整流程——列表的范围、筛选、排序和显示设置的保存；创建的三步、校验、草稿的保存和恢复、失败后保留输入；复制一个；自动保存的排队；显式保存和离开确认；归档后拒绝修改；技能文件的增删改和丢弃；挂载技能后技能列表刷新；添加到多个智能体的部分失败；记忆的编辑、冲突、删除、恢复和清空；状态码到文案的对照。
- **ui**：每个新组件的单测、Storybook 示例、浏览器测试和视觉基线。
- **无界面启动测试**：桌面端组装五个数据服务、智能体服务和 Ready job。feature 用假的数据服务执行 job，确认 Provider 和主机名已加载，列表仍等待首次打开。
- **对照验收**：在隔离实例（9.7）里造出和截图相同的数据，窗口 1280×800、浅色，逐张截图，只比对内容卡片（design.md「智能体页面」的比对范围），版式、尺寸、间距、文案和交互要一致，颜色、字体和圆角按本项目的 token。预期的差异先列出来：multica 的「团队」侧栏和「AI 会话」按钮、「不做」和「以后再做」的内容、「可用」对应 multica 的「在线」、归档后不显示编辑按钮、Skills 写成技能、运行时写成 Provider。其余差异修掉，或在 PR 里说明原因。再检查一遍深色主题。

#### 9.10.12 multica 有、这里不做的

见 design.md「智能体页面」的「不做」和「以后再做」。

#### 9.10.13 评审记录（2026-11-22）

subagent 评审提了 14 条，都已改进本节、design.md 和阶段 19：迁移编号改成下一个空号；记忆文件交给 daemon 解析（加 `document` 和 `WriteMemoryDocument`）；补上对外契约（9.10.7）；补 Provider 的启动命令和主机名的来源；开场建议和描述长度加状态码，界面按状态码出文案；标签图标要加 `resolveIcon`，创建流程每一步有地址，草稿按「状态记忆」保存；和 design.md 冲突的地方逐条改了条款或写明例外；文案统一用「创建」；新词登记到 9.8；验收写明比对范围和预期差异；阶段 19 补了依赖关系、脚手架和生成命令；写清「复制一个」和「添加到多个智能体」的做法；补齐类型和默认排序。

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

### 阶段 7：通信方案迁移（2026-11-18 修订后新增）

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

### 阶段 8：TS 服务约定改造（2026-11-18 新增）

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

### 阶段 9：第三方检查规则（已实施）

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

### 阶段 10：前端分层改造（已实施）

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

### 阶段 11：React 组件规范（已实施）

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

### 阶段 12：daemon 架构迁移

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

### 阶段 13：返回体和业务状态码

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

### 阶段 14：全局词汇表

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

### 阶段 15：agent 对话的 daemon 一侧（第一批）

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

### 阶段 16：session 下沉到 `platform/agentrun`（只迁移，行为不变）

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

### 阶段 17：agentrun 支持智能体的运行配置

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

### 阶段 18：智能体模块（后端）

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

### 阶段 19：智能体的界面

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

- **先读**：`AGENTS.md`；design.md 全文，重点是「智能体页面」「页面模式」「容器与浮层选型」「共享组合」「状态记忆」；本文 7.6–7.12、9.3.26、9.8、9.9（写法参照）、9.10；`docs/reference/multica-agent-ui/` 的截图；multica 的 `packages/views/agents`、`packages/views/skills`、`packages/views/layout`、`packages/views/locales/zh-Hans`（只读，在 `/Users/zhengweibin/Desktop/chovy-multica/.worktrees/batonai-agent-definition-study`，`origin/main` 6503e9f55）。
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
- 验收：在隔离实例里走一遍——创建（含挂技能和草稿恢复）、改资料和执行配置、编辑指令、环境变量、自定义参数、MCP、暂停技能、关掉 Provider 自带的技能、记忆的编辑、冲突、删除、恢复和清空、复制一个、归档和恢复；截图 01–32、43–53 按 9.10.11 逐张比对。

**19.5 技能的页面**

- 技能列表、创建弹窗、详情、文件编辑、添加到智能体、删除。
- 验收：同 19.4，比对截图 33–42。

**整体验收**

- 全部检查命令通过。
- 参考截图逐张比对完：每张都有对应的 BatonAI 截图，差异修掉或在 PR 里写明原因；深色主题检查一遍。
- 最后一个 PR 删除 `docs/reference/multica-agent-ui/`，并改掉 design.md 和本文里指向它的说明和截图编号（例如「智能体列表（01、43–45…）」的括号）。
- PR 描述里有：每条检查命令的结果、比对截图、偏离方案的地方。

## 11. 第一版范围

**包含**

- 上述目录、配置和工具链（含 wire、depguard、Biome、AGENTS.md、索引生成脚本）。
- 完整链路：Electron 启动 → 拉起 daemon → 界面通过 Connect 调用 `DaemonService/GetInfo` 并显示结果。
- daemon 的鉴权和退出逻辑有 Go 单元测试。

**不包含（以后再加）**

- `apps/web`
- daemon 连接 server 的实际逻辑，以及经过 server 的调度（只保留 `server/` 骨架、proto 定义和示例接口，方向见 9.4）
- account 服务和鉴权
- 数据库、自动更新、代码签名、CI、跨平台交叉编译

## 12. 验证结论

阶段 0 的 V1–V5 已全部验证，命令和结果见 [实施与验收记录](bootstrap-validation.md)。

- V1：goforj/wire 支持工作区和 `go tool`，直接泛型构造函数不支持；采用普通包装函数。
- V2/V3：采用预定的架构检查脚本兼容方案，违规导入验证通过。
- V4：TS 7.0.2 对 Electron main / preload / renderer 的三份配置检查通过，无需退回 TS 6。
- V5：200 服务链式注册检查通过，约 0.27–0.77 秒（含 pnpm 启动）。
- V6.1–V6.2：macOS arm64、Electron 45.3.3 临时原型通过。开发页（`http://127.0.0.1` 和 `http://localhost`）和 `app://batonai` 页的 Connect 请求均记录到 `nextHopProtocol = h2`，服务端确认同一批 20 个调用同时在处理。
- V6.3–V6.5：两种页面均能通过锁定的证书建立 HTTPS 和 WebSocket 连接，替换证书后两种连接均被拒绝。指纹匹配的过期证书仍可连接，Electron 返回的指纹与证书 DER 的 `sha256/<base64>` 一致。
- V6.6：保留 Chromium 默认校验后，`expired.badssl.com` 仍以 `ERR_CERT_DATE_INVALID` 拒绝连接。
- V6.7：Electron 内置 Node 使用 BoringSSL，单独传 `ca: certPem` 时，`CA:FALSE` 的自签服务端证书在 `checkServerIdentity` 之前以 `UNABLE_TO_VERIFY_LEAF_SIGNATURE` 被拒绝。原型加 `allowPartialTrustChain: true` 后，仍开启 TLS 校验且只信任握手提供的证书，能连接并通过指纹检查。替换证书的服务端收到 0 个 HTTP 请求，Bearer token 未发出。
- V6.8：当前开发版和临时 ad-hoc 签名副本在隐藏窗口后均收到 `UNErrorDomain` 错误 1（系统未授权通知），未验证通知展示和点击恢复。Electron 42 起 macOS 通知改用 `UNNotification`，需要满足应用签名和系统授权条件。第一版打包目前配置 `identity: null`。[Electron 变更记录](https://www.electronjs.org/docs/latest/breaking-changes#behavior-changed-macos-notifications-now-use-unnotification-api) [Apple 通知错误说明](https://developer.apple.com/documentation/usernotifications/unerror/code/notificationsnotallowed)

阶段 8 的校验结果见阶段 8 验证表。

阶段 7 实际应用验证也已通过。使用 `pnpm dev:daemon` 和 `pnpm dev:attach` 收到渲染 WebSocket 心跳。重启 daemon 时证书复用，同一个窗口从断开状态自动连接到新 PID，退出 Electron 后独立 daemon 仍在运行。macOS arm64 打包版使用包内 daemon，忽略 attach 环境变量，渲染页 `app://batonai` 的 Connect 请求走 `h2`。受管模式关闭窗口后 daemon 继续运行，应用激活时窗口恢复，明确退出后 daemon 在 5 秒内停止。

阶段 10–11 在 macOS arm64 运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`、`pnpm test:scaffold`、`make check` 和 `pnpm build`。测试覆盖启动 job 并行、动态 job 补跑及移除、失败归因、重试重建容器，以及 feature 无界面启动。实际 Electron 生产页面通过 HTTP/2 显示 daemon 信息，样式生效。合入 `design.md` 之后，样式改为 Tailwind 和共享组件，生产构建的 CSS 里包含 feature 视图用到的类名。开发版连接独立 daemon 后，重启 daemon 可看到断开状态和重连后的新 PID。

## 13. 待讨论

1. daemon 和 server 通信的细节（已定 HTTPS + WebSocket，HTTPS 部分用 Connect，见 9.4）：可靠性设计、系统代理等，第一期不实现，实现时再讨论。
2. 账号和登录：由以后单独的 account 服务负责，第一期不做。待定：用户在哪里登录、凭证是否由 daemon 保存、存在系统钥匙串还是文件里。
3. 数据存储：daemon 需要本地存储，使用 SQLite，表结构变更通过迁移完成（2026-11-19 确认，存储设计见 9.3.10）。第一期的会话存储已确认，见 9.3.20（2026-11-19）。任务、主智能体、子智能体的数据随第 4 条再定。server 的数据库第一期不涉及。
4. 核心业务模型：第一期 agent 在 daemon 本地执行（2026-11-19 确认，见 9.3）。助理和智能体的方向见 9.3.25（2026-11-21）；智能体第一批已细化，见 9.3.26（2026-11-22），界面见 9.10（第一批，和智能体对话的界面另外做）；待定：任务、助理的具体划分。
5. 工程配套：CI、版本号管理、自动更新、代码签名。
6. Web 端框架（Vite + React SPA 还是 Next.js 等）。
7. daemon 运行中意外退出时，是否自动重启、最多重启几次（第一版是弹窗后退出 app）。退出码已区分能否重启：`1` 可以重启，`3` 不要重启，原因由 fatal 行给出（9.3.8）。
8. feature 请求跨页面跳转的对外契约。桌面端入口与系统通知通过 `IUiConfigurationService` 管理路由和标签。
9. daemon 分层的细节：已全部确认，见 9.3（2026-11-19）；迁移步骤见第 10 节阶段 12。
10. 面向 agent 的验证能力（已确认的部分见 9.7），以后再定：
    - 上云：连接信息和证据是否一律以接口返回为准，以及远程传输和鉴权。
    - app 边界的请求录制和回放。
11. 会话迁移（从 chovy-multica 完整迁移本地会话）。协议见 9.3.21，存储见 9.3.20，模块的划分、内部设计和行为上的区别见 9.3.22（2026-11-21）。还要讨论：
    - 文件模块的待定（9.3.23）。
    - daemon 一侧的流程已定（9.3.22 的发出路径、各种情况的处理、状态流转、第一批的其他接口）；剩下的见 9.3.22 的待定。
    - 动手前要验证的命令行行为：9.3.16、9.3.19、9.3.20 里标着“未验证”的几处。
    - 对话迁移的实施计划：daemon 一侧见阶段 15；前端和主进程的阶段等前端设计定了再加。前端的逻辑层已定（9.9，2026-11-21），视图层还在讨论。
    - 前端的拆分，以及 chovy-multica 会话界面的组件放在哪里（要让以后的执行模式也能用）。
    - 9.3.21“待定”里的几条，以及 9.3.16（`platform/asyncjobqueue`）、9.3.19、9.3.20、9.3.22 的待定。
    - 主控 / worker：方向见 9.3.25（助理和智能体），对话模块仍只有 9.3.22 的一条约束。
    - session 下沉到 `platform/agentrun`（9.3.24，2026-11-21 确认），实施见阶段 16；智能体模块在它之后。

## 14. 决策记录

| 日期       | 决策                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 主要理由                                                                                                                                                                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-18 | 名字定为 BatonAI                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 指挥棒：一个主智能体指挥其余智能体；避开与 npm `superagent` 重名                                                                                                                                                                                                                                      |
| 2026-11-18 | Electron 构建用 electron-vite 6 + Vite 8（Rolldown），打包用 electron-builder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 调研约 45 个高星 Electron 项目：新项目基本都转向 Vite，多数已升到 Vite 8；Rsbuild、Farm 在 Electron 领域几乎没人用；electron-builder 用得最多                                                                                                                                                         |
| 2026-11-18 | JS 用 pnpm workspace + Turborepo，只管 `apps/`、`packages/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 以后加 Web 端和共享包方便                                                                                                                                                                                                                                                                             |
| 2026-11-18 | daemon 用 Go；server、daemon、shared 是三个独立 Go module，用 go.work 关联，Go 1.27.4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | daemon 和 server 解耦，又能共享代码                                                                                                                                                                                                                                                                   |
| 2026-11-18 | Go 目录不放任何 JS/TS 文件，Go 侧用 Makefile                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 两种语言的工具链互不掺和                                                                                                                                                                                                                                                                              |
| 2026-11-18 | 接口用 Protobuf + Connect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 三端类型一致、Go 之间性能更好、支持双向流、兼容性检查清楚                                                                                                                                                                                                                                             |
| 2026-11-18 | 主进程先拉起 daemon，等就绪再开窗口；daemon 跟着 app 一起退出                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 窗口打开时 daemon 一定可用；生命周期简单                                                                                                                                                                                                                                                              |
| 2026-11-18 | 渲染进程只连 daemon，暂不直连 server                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 先保持单一连接                                                                                                                                                                                                                                                                                        |
| 2026-11-18 | TypeScript 7；Biome + golangci-lint                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 用最新版；Biome 不依赖 TS 内部 API                                                                                                                                                                                                                                                                    |
| 2026-11-18 | Go 依赖注入用 goforj/wire                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | google/wire 已归档；goforj/wire 兼容原版、在维护、支持 go.work                                                                                                                                                                                                                                        |
| 2026-11-18 | TS 依赖注入用 bedrock（复制自 tutti-lab/web-package）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | VS Code 风格，支持父子容器；已实测可在 TS 7、Vite 8、Vitest 5 下工作                                                                                                                                                                                                                                  |
| 2026-11-18 | Go 和 TS 的模块之间都只依赖接口，实现只在组合根组装                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 边界清晰、方便测试和替换；AI 只读契约就能了解模块                                                                                                                                                                                                                                                     |
| 2026-11-18 | 7.4 节列出的 bedrock 改造全部要做；goforj/wire 的泛型支持在搭建时验证                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-18 | 主进程不调用 daemon 的业务接口；渲染进程是唯一的业务客户端                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 主进程只负责拉起 daemon、打开窗口和原生能力，保持简单                                                                                                                                                                                                                                                 |
| 2026-11-18 | daemon 发起的原生能力（通知、角标、托盘）由 daemon 通过 WebSocket 直接请求主进程                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 不依赖窗口和渲染进程，窗口隐藏时也能发通知；主进程用 `ws` 连接、Bearer token 鉴权、证书锁定，只执行 proto 里定义的操作                                                                                                                                                                                |
| 2026-11-18 | 渲染进程与 daemon 之间用 HTTPS，长期证书 + 主进程指纹锁定                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | HTTP/2 让普通调用不受 6 个连接的限制，本机流量加密；只比对指纹，证书过期不影响使用                                                                                                                                                                                                                    |
| 2026-11-18 | Connect 只做获取数据和命令；WebSocket 负责流式内容和主动推送，每个窗口一条                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 浏览器上的 Connect 没有双向流；推送集中在一条连接上，续传和顺序更简单                                                                                                                                                                                                                                 |
| 2026-11-18 | WebSocket 用一次性票据鉴权；Go 端用 gorilla/websocket                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 浏览器 WebSocket 不能带请求头；gorilla 是 Go 生态星数最高的 WebSocket 库                                                                                                                                                                                                                              |
| 2026-11-18 | WebSocket 消息用 proto 定义；心跳、背压、续传按 4.4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Go 和 TS 共享类型                                                                                                                                                                                                                                                                                     |
| 2026-11-18 | daemon ↔ server 的 HTTPS 接口用 Connect（proto 定义）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 三端类型一致、`buf breaking` 自动检查兼容性，和现有 server 骨架一致；以后要对外开放时再加 REST 层或生成 OpenAPI 文档                                                                                                                                                                                  |
| 2026-11-18 | daemon ↔ server 走公网 HTTPS + WebSocket，server 用正规证书；鉴权以后由 account 服务提供；第一期不做经过 server 的调度和可靠性设计，保留 `server/` 目录                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 先把本机链路做扎实，server 侧等账号和业务模型定下来再做                                                                                                                                                                                                                                               |
| 2026-11-18 | 程序入口保持 Electron 主进程；主进程一启动就拉起 daemon，不等 `app.whenReady()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Go 当入口会和 macOS 应用身份、签名、自动更新、单实例等机制冲突且没有收益；提前拉起让 daemon 与 Electron 初始化并行                                                                                                                                                                                    |
| 2026-11-18 | 开发时支持 attach 模式：单独启动 daemon，Electron 直接连接；正式版忽略                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 方便断点调试 daemon，只改 Go 代码时不用重启 Electron                                                                                                                                                                                                                                                  |
| 2026-11-18 | 编码：开发时 JSON，生产二进制                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 开发方便调试，生产更省                                                                                                                                                                                                                                                                                |
| 2026-11-18 | 关闭窗口只隐藏，明确退出才退出 app                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 后台任务继续运行，推送仍然能收到                                                                                                                                                                                                                                                                      |
| 2026-11-18 | `daemon/v1` 不做严格的兼容性检查，只对 `server/v1` 严格检查                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | daemon 和 Electron 在同一个安装包里，版本必然一致                                                                                                                                                                                                                                                     |
| 2026-11-18 | TS 服务一律是 class，`extends Disposable implements IXxxService`；接口和类都以 `Service` 结尾；只有测试的假实现可以用对象字面量                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 写法统一，释放逻辑统一由 `Disposable` 负责；用户确认                                                                                                                                                                                                                                                  |
| 2026-11-18 | 模块顶层只放 `<模块>.interface.ts`（和包的 `index.ts`），实现、model、manager 放 `impl/`；文件名一律中划线，只允许 `.interface`、`.test` 两种点号后缀                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 和 Go 的 `*impl` 规则对应，边界只看目录就能判断；用户确认                                                                                                                                                                                                                                             |
| 2026-11-18 | 服务内部按功能或多实例拆 manager；manager 写 `static deps`，由服务用 `createInstance` 创建并 `_register`，不注册到容器                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 大服务可以拆小，同时保留依赖注入；用户确认                                                                                                                                                                                                                                                            |
| 2026-11-18 | 渲染层状态用 MobX：契约写只读的 `IXxxModel`，`impl/` 里的贫血 class 只有字段和 getter（自动成为 computed），只在本模块的 `runInAction` 里修改；只用于 `packages/core` 和渲染进程                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 状态和展示分离，契约不依赖 MobX；主进程没有界面，继续用 Emitter；用户确认                                                                                                                                                                                                                             |
| 2026-11-18 | 状态放 model，不再提供 `onXxxChanged` 事件；一次性事件继续用 Emitter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 状态只有一份来源；用户确认                                                                                                                                                                                                                                                                            |
| 2026-11-18 | 约定由三层保证：AGENTS.md 规则 + 示例模块 + `pnpm new:service` 脚手架；Biome GritQL 插件查单个文件内的写法，架构脚本查路径和跨文件关系，测试兜底（MobX 警告即失败）；lefthook 在提交前执行                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 规则只维护一份，对所有 AI 工具都有效；报错直接给出修复方法；用户确认                                                                                                                                                                                                                                  |
| 2026-11-18 | bedrock 的依赖声明从参数装饰器改为 `static deps`，注册表带类型                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 参数装饰器发现不了依赖类型写错、缺依赖、重复注册；改造后这些都能在编译时发现，也不再需要旧式装饰器。成熟开源库里，InversifyJS 类型不严格，brandi 父子容器里的单例行为取决于调用顺序，所以保留 bedrock 自己改造                                                                                        |
| 2026-11-18 | 第三方检查规则参考 Uber / Google Go 规范、maratori 的 golangci-lint golden config、typescript-eslint `strict-type-checked`；按对 AI 友好的原则挑选：只有 error、不限报错数量、先自动修复、抑制写明规则和原因                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | AI 会忽略警告；报错被截断会让 AI 反复多跑几轮                                                                                                                                                                                                                                                         |
| 2026-11-18 | TS 只用 Biome（含 nursery 的类型推断规则），暂不加 oxlint 或 typescript-eslint；出现 Promise 规则漏掉的真实 bug 时再引入 oxlint 的类型检查模式                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 一个工具最简单；typescript-eslint 和 TS 7 能否兼容存疑                                                                                                                                                                                                                                                |
| 2026-11-18 | 复杂度阈值偏宽松：`gocognit` 20、`nestif` 5、`funlen` 80 行 / 50 条语句，Biome 认知复杂度 20                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 防止 AI 为了通过检查拆出别扭的代码                                                                                                                                                                                                                                                                    |
| 2026-11-18 | Go 返回别的包（标准库、第三方、契约接口）的错误时，必须用 `%w` 包装并写明正在做的事（`wrapcheck`）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 用户确认方案 A：错误带上下文，规则机械、容易执行；只管本项目的包需要长期维护排除名单                                                                                                                                                                                                                  |
| 2026-11-18 | Go 测试强制 `t.Parallel()`（`paralleltest` + `tparallel`）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 用户确认：尽早暴露并发问题                                                                                                                                                                                                                                                                            |
| 2026-11-18 | `packages/core` 拆成 infra、data-service、features 三层（7.10）；依赖方向 bedrock → infra → data-service → features → apps，ui 只给 features 和 apps 用                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | core 只说明了放什么，没说明不放什么，任何东西都能往里放；拆开后每层只回答一个问题；用户确认                                                                                                                                                                                                           |
| 2026-11-18 | infra 只放与业务无关的基建，不用 MobX 和 React，状态对外用“读值 + 事件”                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 基建不应依赖界面状态方案；用户确认                                                                                                                                                                                                                                                                    |
| 2026-11-18 | data-service 是一个包，每个领域一个 `IXxxDataService`；和外部数据源（RPC、推送、IndexedDB、HTTP）交换业务数据都必须经过它；proto 转换和领域类型放在这里；不持有任何状态；DataService 之间可以互相依赖                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 数据访问能全局复用，测试和自动化时整体替换；以后 Web 端换数据来源只换这一层；没有状态就不会出现两份数据；用户确认（替代此前讨论的“repository 放在 feature 内”）                                                                                                                                       |
| 2026-11-18 | 业务模块每个一个包（`@batonai/feature-<名字>`），包含业务逻辑、MobX model 和视图，不绑定 Web 或桌面端；对外只暴露一个服务（目录名和包名相同）；包里的服务都注册到根容器，不用子容器                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 依赖写在 `package.json` 里，边界最硬；对外一个服务，能力集中、好找；子容器带来的兄弟容器互相看不见等问题暂不需要；用户确认                                                                                                                                                                            |
| 2026-11-18 | feature 的服务之间只依赖对方的对外契约，不能有环；视图不能跨 feature 引用，通用的组件放到 `ui`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 避免模块之间的界面耦合；用户确认                                                                                                                                                                                                                                                                      |
| 2026-11-18 | 一个 service 一个目录，它的 model、manager、mapper 放在里面，manager 按归属放（全仓库适用）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 按归属组织，一个目录就是一个服务的全部；用户确认                                                                                                                                                                                                                                                      |
| 2026-11-18 | 路由、导航和页面布局归 app；Web 端的数据来源暂不决定                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 平台差异留在宿主；用户确认                                                                                                                                                                                                                                                                            |
| 2026-11-18 | 7.10 和阶段 10 的细节：infra 新增 `IDaemonEndpointService`，由桌面端用 bridge 实现，`IDesktopBridgeService` 的契约移回 `apps/desktop`；`daemon-client` 拆成 infra 的 `IDaemonTransportService` 和 data-service 的 `IDaemonInfoDataService`；feature 包有 `.`、`./views`、`./register` 三个入口，后两个只给 apps；视图只用本包的对外服务；`ui` 不用服务和 MobX；daemon-info 改为 `@batonai/feature-daemon-status`，作为 feature 的示例；DataService 的目录以 `-data` 结尾；先做阶段 10 再做阶段 9                                                                                                                                                                                                                                                                                                                         | 平台差异留在宿主；视图边界可以机械检查；沿用现有的命名检查；阶段 9 修违规时不用改两遍；用户确认                                                                                                                                                                                                       |
| 2026-11-18 | 前端总原则：UI 与逻辑分离，逻辑先行。服务的构造函数不发起 IO；视图只读 model、把用户操作交给服务，不用 `useEffect` 启动业务逻辑                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 逻辑不依赖界面，可以不挂载界面完整启动和测试；用户确认                                                                                                                                                                                                                                                |
| 2026-11-18 | 渲染进程的启动用 bedrock 的 `JobScheduler` + infra 的 `ILifecycleService`：基础阶段 `Starting`、`Ready`、`Restored`、`Eventually`，需要时可以新增；跨 feature 的先后只靠阶段                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 启动顺序集中、可度量（每个 job 的耗时）；用户确认                                                                                                                                                                                                                                                     |
| 2026-11-18 | 启动失败显示错误页，重试就是释放容器后重新启动；只有无法恢复的错误让 job 失败                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 服务可能停在一半的状态，整体重启最干净；用户确认                                                                                                                                                                                                                                                      |
| 2026-11-18 | service 的 job 在 `register.ts` 静态登记；manager 在构造函数里 `addJob`，运行中加入的 job 补跑已经过去的阶段；以后大 feature 有子容器时按 service 拆 job                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | manager 的创建时机由服务决定，补跑保证不漏；用户确认                                                                                                                                                                                                                                                  |
| 2026-11-18 | 7.11 的细节：`Starting` 完成后启动状态变为“运行中”，只有 `Starting` 挡住页面显示，之后的加载状态由各 feature 的 model 显示；路由服务定下来之前，系统通知的跳转由 app 自己的 job 在 `Ready` 阶段订阅；开发模式下 `Restored` 完成后打印各 job 的耗时                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 首屏不被后面的阶段拖住；跳转逻辑先离开组件；方便发现拖慢启动的 job；用户确认                                                                                                                                                                                                                          |
| 2026-11-18 | 大 feature 可以由对外服务在内部启动一个子容器，内部服务注册在子容器里；什么时候用不定硬性标准；对外仍然只有一个对外服务规定全部能力；内部服务不能依赖对外服务；子容器的注册表在类型参数里声明需要父容器提供的服务，内部依赖编译时检查，父容器是否提供由组装测试逐个创建子容器的服务和 job 来兜底                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 大模块内部隔离，又不改变“一个对外服务”的边界；不需要根容器的转发机制；用户确认                                                                                                                                                                                                                        |
| 2026-11-18 | 组件里只有界面交互状态；业务状态放在服务的 model 里，业务逻辑放在 service 或 manager 里，组件只调用方法（7.12）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 状态和逻辑只有一份来源，组件只负责展示；用户确认                                                                                                                                                                                                                                                      |
| 2026-11-18 | 业务组件在用到数据的地方 `useService`，父组件只传 id，不透传服务、model 和业务数据                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 父组件不读子组件的字段，变化时只重新渲染读它的组件；用户确认                                                                                                                                                                                                                                          |
| 2026-11-18 | 业务组件不允许定义 React context；ui 组件不用 `useService`，可以自定义只放界面内容的 context                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 业务组件之间共享状态只走服务，规则简单、可以机械检查；用户确认                                                                                                                                                                                                                                        |
| 2026-11-18 | 组件按读的数据拆分，`.tsx` 不超过 200 行；传给自定义组件的函数用 `usePersistCallback`、对象和数组用 `useMemo`，ui 组件用 `memo`；不开 React Compiler                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 减少多余的渲染；React Compiler 和 MobX 原地修改的 model 一起用会显示旧数据；用户确认                                                                                                                                                                                                                  |
| 2026-11-18 | `usePersistCallback` 放在 `packages/ui`，参考 ahooks `useMemoizedFn`，在 `useInsertionEffect` 里更新回调                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 不在渲染过程中写 ref；子组件的 layout effect 里也能拿到最新回调；用户确认放在 ui                                                                                                                                                                                                                      |
| 2026-11-18 | `useEffect` 只用于界面相关的操作，自动运行的行为放进服务                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 组件不承担启动和数据加载；用户确认                                                                                                                                                                                                                                                                    |
| 2026-11-18 | 样式用 CSS Modules，文件名 `<组件文件名>.module.css`；7.12 的规则都做成 lint（阶段 11）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 样式和组件一一对应；规则靠检查而不是靠记忆；用户确认                                                                                                                                                                                                                                                  |
| 2026-11-18 | 回调统一用 `usePersistCallback`，禁止从 react 引入 `useCallback`（TS-CMP-07）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 只有一种写法，不用维护依赖数组；用户确认                                                                                                                                                                                                                                                              |
| 2026-11-18 | 阶段 11 的 11.1–11.4 与阶段 10 并行，11.5、11.6 等阶段 10 合入后再做；组件规范从 7.11 改为 7.12（7.11 是启动流程），组件里启动逻辑的搬迁交给阶段 10.6 的 job                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 两个会话可以同时推进；用户确认先出方案                                                                                                                                                                                                                                                                |
| 2026-11-18 | 样式由 CSS Modules 改为 Tailwind 和 `@batonai/ui` 共享组件，以 `design.md` 为准；TS-CSS-01 改为“feature 不写 CSS 文件、不用 `.module.css`、主题只由 app 入口引入一次”                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `design.md` 和共享组件已在 main 上落地，两套样式规则互相拒绝；用户确认以 Tailwind 为准                                                                                                                                                                                                                |
| 2026-11-18 | `JobScheduler` 按 job 实例登记，job 名只用于失败归因和耗时统计                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 7.11 让 manager 在构造函数里 `addJob`；按名字去重时，同一个 manager 的第二个实例会因重名报错                                                                                                                                                                                                          |
| 2026-11-19 | 第一期只做 daemon，不开发 server。daemon 是本机后端，负责执行 agent 和保存本地数据；对渲染进程来说它就是服务端，按常规服务端架构设计                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | daemon 是第一期的主体，按服务端设计可以直接沿用成熟的服务端做法；用户确认                                                                                                                                                                                                                             |
| 2026-11-19 | daemon 分为四层，目录按层分组：`api`（对接层）→ `app`（控制层，编排领域逻辑）→ `domain`（业务模块层，按领域闭环）→ `infra`（基础设施层）；依赖只能自上而下，见 9.3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 层次体现在路径上，依赖规则可以按路径前缀检查；参考 Grafana 的 infra/services/api 分法和前端 7.10 的分层；用户确认                                                                                                                                                                                     |
| 2026-11-19 | api 一定经过 app，不直接调用 domain；domain 之间、app 模块之间禁止依赖；需要复用的逻辑抽到该层的 `common/<x>/` 子模块                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 编排逻辑只有一个落脚点，规则是纯路径判断，AI 不需要判断“算不算编排”；领域可以独立测试；用户确认                                                                                                                                                                                                       |
| 2026-11-19 | daemon 各层、各模块之间只依赖接口，不依赖实现；模块目录固定为契约文件 + `<模块>impl/` + `<模块>test/`（api 除外）；AGENTS.md 写明找代码先找接口                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 读接口就能了解能力，减少阅读量；实现按固定规律一次找到；用户确认                                                                                                                                                                                                                                      |
| 2026-11-19 | 生命周期契约 `Initializer`、`Runner` 和停止哨兵错误放在 `infra/lifecycle`，只由实现结构体实现，组合根登记；daemon 与主进程的时间契约为 ready ≤ 30 秒、退出 ≤ 10 秒                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 生命周期不能被业务代码触发；两个数字原来分散在两边代码里，改为一处定义；用户确认                                                                                                                                                                                                                      |
| 2026-11-19 | 生命周期改为 Starting → Running → Stopping 三个阶段（`Starter`、`Runner`、`Stopper`，替换上一条的 `Initializer`、`Runner`）；`Stopping` 接收退出原因；daemon 等所有模块的 Stopping 结束后才退出，退出不对外广播事件                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 与 dskit 的服务模型对齐；两阶段只覆盖开始和运行，缺少退出时的收尾；用户确认                                                                                                                                                                                                                           |
| 2026-11-19 | 依赖注入继续用 wire；生命周期不引入框架，自研一个很小的编排器，语义参照 dskit services（失败的模块不 Stopping，已完成的按反序 Stopping，退出顺序与启动相反），`Stopping` 额外带 ctx                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 需求范围小且稳定；ready 握手、跨进程时间契约等框架本来也不覆盖；fx 会替代 wire，dskit 语义有出入且依赖重；用户确认                                                                                                                                                                                    |
| 2026-11-19 | 编排器实现放在 `infra/lifecycle/lifecycleimpl`，由 app 层在启动时执行；Running 在未被取消时返回（包括 nil）算异常                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 启动也是编排，由控制层执行；常驻工作不应该自己停掉；用户确认                                                                                                                                                                                                                                          |
| 2026-11-19 | 退出设总预算，用完后打印未结束的模块并退出；可恢复错误由模块自己兜住，不可恢复错误往上抛并触发退出                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 卡住的模块不能拖到被 SIGKILL、不留日志；错误在能处理它的最小范围处理；用户确认                                                                                                                                                                                                                        |
| 2026-11-19 | daemon 改为五层：`api → app → biz → platform`，`infra` 为纯基础包。domain 改名为 biz（参考 kratos）；原 infra 中持有状态、资源或常驻工作的能力移到新增的 platform 层，只有 platform 有常驻能力                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `service` 在业界有多种含义，biz 只表示业务层；原 infra 混合了纯基础代码和有生命周期的能力，拆开后与前端 bedrock → infra 的结构对应；用户确认                                                                                                                                                          |
| 2026-11-19 | infra 是纯基础包，各层直接引用，不拆契约、不经过 wire；生命周期编排器因此放在 `infra/lifecycle`，不再拆 `lifecycleimpl`。app、biz、platform 的模块都可以定制自己的 `Starter`。新增退出码 `3`：数据损坏，不要重启                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | infra 不持有状态、没有生命周期，用法和标准库一样；主进程需要区分可重启和不可重启的退出；用户确认                                                                                                                                                                                                      |
| 2026-11-19 | app 为控制层：用例入口（多数方法转给一个 biz 模块）、跨 biz 模块的编排和事务、执行启动；controller 的角色由 api 承担。biz 为业务逻辑，自己开启单模块事务，并持有和 platform 的关系：句柄是 ID，结果由 platform 回调 biz 实现的 sink。platform 为对接下游的能力及其他有状态的技术能力                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 一次执行和它产生的数据属于同一个业务模块，由它负责才是闭环；biz 不能起 goroutine，所以结果靠回调送回；用户确认                                                                                                                                                                                        |
| 2026-11-19 | api 合并进 app，daemon 改为四层：`app → biz → platform → infra`。app 包括 `<用例>/` handler（相当于 kratos 的 service）、`server/` 路由注册、`ws/`、`bootstrap/`；业务编排下沉到 biz。HTTP 拆开：路由注册在 app 的启动过程里，监听端口和 `http.Server` 作为 `platform/httpserver`，放在启动清单最后一项                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | app 里大多是透传，单独一层 api 只会让每个接口写两遍；与 kratos 的 service → biz 一致；HTTP 服务循环归 platform 后，“只有 platform 有常驻能力”不用为它开例外；用户确认                                                                                                                                 |
| 2026-11-19 | 采用 DTO / DO / PO 各归一层：proto 只在 app，业务类型在 biz 契约，行结构只在拥有该表的 biz 模块 impl 内；platform 的中性类型在 biz 的 impl 里转换                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 三种数据变化的原因不同，proto 可以随意改，本地数据必须跨版本兼容；转换位置固定；对外暴露的内容可控；用户确认                                                                                                                                                                                          |
| 2026-11-19 | 跨 biz 模块的组合编排放在 app（替换上上条的“业务编排下沉到 biz”）：app 只能用存储的事务边界接口开启跨模块事务；异步结果需要牵动其他模块时，由 biz 定义事件接口、app 实现。ready 在所有 Running 启动后由 `cmd/daemon` 写出，端口由系统分配                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | biz 模块之间互不依赖，组合只能在上一层；app 不写针对业务数据的判断；ready 时已经在提供服务；用户确认                                                                                                                                                                                                  |
| 2026-11-19 | 各模块都可以实现 `Starter` 和 `Stopper`；退出只有全局总预算；platform 只用一次执行的 sink 回送结果，不做能力级别的注册订阅；依赖规则的检查确认要实现；`stream` 改为不透明载荷，native 的类型移出 `stream`；本地存储用 SQLite，表结构变更通过迁移完成                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 保持 Starter/Stopper 对称；按需再加机制，避免为没有的场景设计；platform 不认识业务；用户确认                                                                                                                                                                                                          |
| 2026-11-19 | daemon 不使用“小模块可以不拆”的例外，biz 和 platform 一律拆分，拆不拆只按所在层决定；daemon 不阻塞等待客户端回复，需要用户回应的事建模为持久化的状态，由客户端 RPC 回应，native 指令只发不等                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 例外靠判断，容易偏离约定；需要回应的事本质是一条数据，持久化后不怕窗口关闭、多窗口、重连和重启；用户确认                                                                                                                                                                                              |
| 2026-11-19 | 本地存储：数据访问集中在 `platform/store`（连接、事务、全局迁移、各业务模块的 SQL 和行结构），infra 按领域分子目录（`infra/store/sqlite`、`infra/store/migrate`）；单写连接、多个读连接，事务放在 ctx 里，提交后才通知，事务内不调用外部能力；迁移全局管理，已提交的迁移不能修改并加检查；查询用 sqlc；需要向量检索；数据目录是 daemon 自己的配置，并加文件锁。替换此前“每个 biz 模块管自己的表和查询”的约定                                                                                                                                                                                                                                                                                                                                                                                                             | 迁移和数据访问集中管理更简单；platform 知道数据形态但不知道业务规则；用户确认                                                                                                                                                                                                                         |
| 2026-11-19 | SQLite 驱动用 `mattn/go-sqlite3` + sqlite-vec 的 cgo 绑定，daemon 改为 cgo 构建，各平台本机编译                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 需要向量检索，sqlite-vec 不支持 `modernc.org/sqlite`；cgo 绑定最成熟；用户确认                                                                                                                                                                                                                        |
| 2026-11-19 | biz 通过 `platform/store/<模块>/` 提供的 sqlc 查询接口和行结构读写数据，在 impl 里转换成业务类型；只向前迁移，迁移前先备份；应用降级时拒绝启动                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 保持 platform 不引用 biz；回退脚本很少被测试，在用户数据上执行风险大；用户确认                                                                                                                                                                                                                        |
| 2026-11-19 | 退出码固定为 0、1、2、3，只区分能否重启；退出原因通过 stdout 的 `{"event":"fatal","reason","errmsg"}` 告诉主进程。daemon 的本地文件放在 `~/.baton/`（含可选的全局配置文件 `daemon.json`、`data/`、`tls/`），不由主进程传路径；开发和生产在构建时通过 `buildinfo.Channel` 区分；`BATONAI_HOME` 只供测试和开发覆盖根目录                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 主进程需要按原因给出不同提示，又不想让退出码不断增加；开发版和正式版的数据必须隔离，构建时区分结果确定；用户确认                                                                                                                                                                                      |
| 2026-11-19 | 第一期不做向量索引                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | 开发版根目录为 `~/.baton-dev/`，正式版为 `~/.baton/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | SQLite 驱动改用 `modernc.org/sqlite`（替换此前的 `mattn/go-sqlite3` + cgo）；`tls/` 挪到 `~/.baton/` 下，迁移时去掉 `--tls-dir`；配置分三处：代码默认值、`daemon.json`、命令行参数，用户在界面上改的设置是业务数据，存在 SQLite                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 第一期不做向量索引，不再需要 cgo，构建最简单；用户确认                                                                                                                                                                                                                                                |
| 2026-11-19 | ID 用 UUIDv7，生成器和时钟由 infra 提供并注入；trace 先覆盖 daemon 内部全链路，使用 OpenTelemetry 和 W3C `traceparent`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 按时间有序且无需配置；注入后测试和回放可以固定；OpenTelemetry 是事实标准，以后接 server 无需改动；用户确认                                                                                                                                                                                            |
| 2026-11-19 | 面向 agent 的验证能力以专门的命令行工具 `batonctl` 提供（隔离启动、列出接口、调用、订阅、查日志、只读查库、打包证据），MCP 以后再说                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 只有一个入口，自动读取连接信息，输出稳定的 JSON，任何能执行 shell 的 agent 都能用；用户确认                                                                                                                                                                                                           |
| 2026-11-19 | 验证能力分三层：`batonctl`（客户端）→ batonlab 管理进程（每台机器一个，Connect + Unix socket / 命名管道，租约回收，持有 daemon 的 stdin，以主进程身份记录原生能力指令）→ Go 启动库；全部放在独立的 module `devtools/`，proto 在 `proto/batonai/lab/v1/`。dev 专用能力用构建标签控制                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 与产品主流程无关，独立 module 让编译器保证它只把 daemon 当黑盒；正式版不包含测试代码；用户确认                                                                                                                                                                                                        |
| 2026-11-19 | 工具用专用 Origin 走渲染进程的票据链路订阅推送；daemon 自己写日志文件，主进程不再转存；支持只读查库和证据文件获取；`connection.json` 由管理进程写；正式版识别 `BATONAI_HOME`；支持从快照启动；`dev:daemon`、`dev:attach` 并入，去掉固定 token                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 测试能力与线上链路对齐、daemon 无需新增客户端类型；日志不依赖启动方收集；用户确认                                                                                                                                                                                                                     |
| 2026-11-19 | 实例只用 ID 标识（默认 UUIDv7，可指定，如 `dev`）；保留策略：正常结束删除，非正常退出、fatal、`--keep`、租约到期保留，定期清理超过 24 小时或超出上限的目录，Go 测试失败时保留；上云和请求录制以后再定                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | daemon 退出或被强杀时，它启动的子进程都必须被结束：子进程只经 `infra/process` 启动，独立进程组（Windows 用 Job Object）+ 监控进程托管 + 启动时核对身份清理残留                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | macOS 没有父进程死亡通知，只靠进程组时 daemon 被 SIGKILL 后无人清理；参照 Tailscale；用户确认                                                                                                                                                                                                         |
| 2026-11-19 | infra 定义为技术能力及与外部系统的对接（存储、子进程、操作系统能力、agent provider 等），domain 定义为产品自己的业务规则和数据；只有 infra 有常驻能力，app 被动编排                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | “是否包含业务概念”无法判断 agent provider 这类对接的归属；常驻能力归提供它的模块，app 只做编排；用户确认                                                                                                                                                                                              |
| 2026-11-19 | daemon 的讨论结果整理成目标架构：9.3 按定位、分层、模块规范、各层约定、数据形态、长时间执行、客户端回应、启动与退出、子进程、存储、目录和配置、ID 与 trace、依赖规则、设计参考、现有骨架重新组织；9.7 整理验证能力；第 10 节新增阶段 12（daemon 架构迁移，未实施）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 方案集中、可直接照着实施；用户要求沉淀                                                                                                                                                                                                                                                                |
| 2026-11-19 | 细化方案：9.3.16 补充关键契约和协议草案（lifecycle、store、stream、native、process、httpserver、fatal 的 reason、`daemon.json`、构建、batonlab 接口、batonctl 命令、主进程配套改动）；阶段 12 展开为 11 个步骤，含依赖关系、每步的改动和验收、文件去向、不在本阶段的内容                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 用户要求写迁移计划并细化方案；草案中的签名实现时可调整，职责和依赖方向以文档为准                                                                                                                                                                                                                      |
| 2026-11-19 | 错误传递规范：错误不能被吞掉或模糊化，要么用 `%w` 往上返回，要么明确处理（可恢复时记原因、转成业务状态或退出）；模块定义可识别的错误和 `reason`；`app/common/errmap` 统一映射 Connect 错误码，details 带 `reason` 和 `trace_id`；正式版也返回完整的错误链但不能含密钥；异步错误同样不能丢                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 方便 AI 和人凭一个报错或 trace ID 找到真正的原因；用户要求                                                                                                                                                                                                                                            |
| 2026-11-19 | 确认：不迁移旧数据；stream 载荷用 `any`、由 `app/ws` 按连接协商的编码转换；auth、info、tlscert 改为纯包；fatal `reason` 和退出码的对应；batonctl 的退出码；12.3 允许带理由的临时抑制；12.8 用示例 biz 模块和示例表走通存储链路                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | 方案补充运行时的异常情况和处理（9.3.15），fatal 的 `reason` 增加 `listen_failed`、`home_unavailable`、`backup_failed`、`startup_timeout`、`process_supervisor_unavailable`；阶段 12 增加执行须知、20 个决策点及默认值、各步骤可能遇到的问题                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 方案将由其他模型执行，所有不确定点都要有默认处理或明确的停止条件；用户要求                                                                                                                                                                                                                            |
| 2026-11-19 | 阶段 12 补充：执行前已核实的事实（wire 的 `-tags`、UUIDv7 单调、flock 实现、modernc 读 WAL 和 `VACUUM INTO`、grpcreflect 兼容、lumberjack）；新增决策点 D21–D28（配置优先级、缺省 channel、`BATONAI_HOME` 取值、启动清单顺序、监控进程启动时机、租约计时、渲染进程展示错误、检查范围）；补充全程性问题和运行时情况                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 减少执行时的不确定性；能核实的先核实                                                                                                                                                                                                                                                                  |
| 2026-11-19 | 第一期只支持 macOS，不写 Windows 相关代码；trace 只在 daemon 内部流通，渲染进程不消费，接口层为每个请求和连接记录访问日志；daemon 托管子进程的进程改称“看护进程”，与 devtools 的 batonlab 区分                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 用户确认；两个“监控/管理进程”名字相近容易混淆                                                                                                                                                                                                                                                         |
| 2026-11-19 | 看护进程启动失败时 daemon 拒绝启动；12.9 完整实现看护进程（不只做骨架），第一期没有 agent 执行时也随 daemon 启动                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 子进程会被结束是硬性保证，不能降级；用户确认                                                                                                                                                                                                                                                          |
| 2026-11-19 | 阶段 12 的决策点按表中默认值确定（包括退出预算 8 秒、租约 2 小时、保留上限 24 小时 / 20 个 / 5 GB），以后需要时再调整                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | Stopper 与 Starter 一样，各模块都可以实现（重申）；platform 回送结果用“发起调用时传入 sink”的方式，sink 按执行区分、不是全局唯一，platform 不用包级变量保存；进程内禁止全局唯一的可变状态，用 `gochecknoglobals` 检查                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 支持多次执行并行、多个 daemon 实例并行；用户确认                                                                                                                                                                                                                                                      |
| 2026-11-19 | 阶段 12 实施时发现方案需要调整，按实现记录：sqlc 生成的 `DBTX` 要求 `PrepareContext`；`idgen.New` 返回 error；`httpserver.Server` 增加 `Certificate()`；lab.proto 的响应类型按 buf `STANDARD` 规则命名；`tool://batonlab` 是合法的 `--allowed-origin` 取值（只有 batonlab 传入时生效）；示例 biz 模块的存储测试放在 `cmd/daemon`（GO-IMPORT 不允许 `exampleimpl` 的测试引用 `storeimpl`）；`make new-module` 把新模块登记为生命周期单元（wire 拒绝没有被使用的 provider）；12.3 不需要临时抑制（GO-LAYER 只检查 import）；12.2 为 D29 加过一处临时的 `gochecknoglobals` 抑制，12.3 删除；`gen-index` 只收录有契约的 biz、platform 模块；Channel 由 make 目标写入，turbo 的 `env` 不加 channel，release 构建输出到 `bin/daemon-release`                                                                                   | 实现时验证的结果                                                                                                                                                                                                                                                                                      |
| 2026-11-19 | 阶段 12 评审后的修正：errmap 是唯一的映射表（不再由调用方传入），SQLite 写繁忙的哨兵 `sqlite.ErrBusy` 放在 `infra/store/sqlite`（app 只能引用存储的事务边界契约），映射为 `Unavailable`；`Clock` 补齐 `NewTimer`、`AfterFunc` 和可控时钟，编排器和看护进程的计时经注入的时钟；补 `storetest`、`processtest` 和 idgen 的固定序列；panic 值不再丢失；看护进程忽略 SIGPIPE（否则 daemon 被强杀后它向断开的管道回写退出结果时会被结束，来不及对忽略 SIGTERM 的进程组发 SIGKILL）并写自己的日志；日志 `maxFiles` 含当前文件；主进程按 fatal 的 `reason` 提示并给出日志目录；AGENTS.md 恢复方案中的 daemon 规则和通用 Go 规则；`TestDaemonLifecycle` 先执行一次 `--version` 预热（macOS 首次执行新链接的二进制时会扫描，高负载下占满启动预算）                                                                                 | PR #24 对照方案评审                                                                                                                                                                                                                                                                                   |
| 2026-11-19 | 用户确认保留的 lint 抑制：`infra/trace` 的 `slog.Handler.Handle`（gocritic，标准库签名按值传递 `slog.Record`）；`devtools` 启动库、batonctl 拉起 batonlab、batonlab 读取快照文件三处 gosec（执行或读取调用方指定的文件）；`.golangci.yml` 对 `server/cmd/server/main.go` 的 errcheck 排除（`check-blank` 是全局设置，D28 要求 server 保持原规则）                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | 用户确认删除方案外的内容：`logs --since`、`renew --lease`（`renew` 按创建时的租约续期）、环境变量 `BATONAI_DAEMON_LOG_LEVEL`（D21 的“环境变量”一档目前没有配置项）、dev 构建的 `app/scenario` 启动单元、“传 `--home` 即为常驻实例”（改为只有 `--id dev`）；`os/exec` 的限制改回 forbidigo。用户确认保留：`X-Trace-Id` 响应头、batonlab 的 `/health`、`/restart` 和 `batonctl lab restart`、`lab_interrupted`                                                                                                                                                                                                                                                                                                                                                                                                             | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | 阶段 12 中沿用的实现决定（方案未规定）：GO-DEVTOOLS；GO-DIR-01 同时拒绝四层以外的目录；GO-MODEL-01 同时禁止 `database/sql`；看护进程在进程组组长退出后直接对剩余成员发 SIGKILL；第二个退出信号时写 fatal `runtime_unrecoverable`、退出码 1（D20）；`app/ws` 的 topic 载荷只接受 nil 或 `[]byte`；12.9 的验收用测试夹具进程代替真实 daemon（第一期 daemon 没有启动子进程的接口）；12.2–12.11 按用户要求合在一个 PR，每步一个提交                                                                                                                                                                                                                                                                                                                                                                                          | 实现决定，评审时记录                                                                                                                                                                                                                                                                                  |
| 2026-11-19 | side 对话：Claude Code 和 Codex 都用 fork 实现并持久保存；Codex 对齐 Codex app（`thread/fork` + `attachToSource` + `excludeTurns`，不传 `lastTurnId`，规则追加到 `developerInstructions`），不用 `thread/sample`；主会话运行中开 side 时由 daemon 说明主会话仍在运行；side 和 fork 出的会话绑定来源会话 ID 并传到上层；platform 只管对接 CLI 和数据库读写，side 的业务判断放在 biz（见 9.3.19）                                                                                                                                                                                                                                                                                                                                                                                                                          | 实测两边 fork 都能在主会话运行中拿到上下文；`thread/sample` 不能保存、不能用工具；对齐 Codex app 的成熟做法，接受 Codex 运行中 fork 时 side 第一轮缓存命中低；用户确认                                                                                                                                |
| 2026-11-19 | side 对话的待确认项：主会话删除时 side 跟着删除、fork 出的会话保留；选中文字是第一条消息的附件，底层不单独处理；创建期间不暂停主会话，接受 fork 前后轮次状态的偏差；side 用主会话的权限模式；用真实 provider 验证时不隔离它的数据目录（9.3.19）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 用户确认；暂停主会话会让 Claude Code 的主会话多等一次进程启动，偏差只影响 side 的一段说明                                                                                                                                                                                                             |
| 2026-11-19 | side 对话：side 不能被 fork；删除 side 时不调用 Codex 的归档接口，原生会话留给 provider（9.3.19）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-19 | side 对话：Claude Code 的 side 创建时不启动进程，由 biz 预先生成原生会话 ID，在第一轮用 `--fork-session --session-id` 完成 fork；`platform/agent` 区分 `immediate` 和 `on_first_input` 两种 fork 方式（9.3.19）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 实测 Claude Code 2.1.319 要等第一条消息才创建 fork 出的会话；预设 ID 让没有第一条消息的 `/side` 也能立即可用                                                                                                                                                                                          |
| 2026-11-19 | 会话存储（9.3.20）：表的划分参考 chovy-multica，保留 `event` 表，增量拉取以会话内的 `seq` 为游标；流式片段在 `platform/agent` 里按 50 毫秒或 32 KB 合并后回调，biz 每次回调写一个事务；待确认记录放在会话模块；fork 只能到状态为 `completed` 的轮次，Claude Code 用 `--resume-session-at` 截断；会话列表第一期只有标题和归档                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 流式中断时不丢已输出的内容；只有 platform 能持有常驻的定时器；用户确认                                                                                                                                                                                                                                |
| 2026-11-19 | 待确认记录在 daemon 重启后仍可回答：记录保持 `pending` 并标记 `detached`，回答后 biz 恢复原生会话开新一轮，把回答作为输入；只有最后一轮的记录能继续（9.3.7、9.3.20）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 用户要求重启后能继续回答；进程退出后原生请求无法再收到回答，只能开新一轮继续                                                                                                                                                                                                                          |
| 2026-11-19 | 子进程的输入输出用 SCM_RIGHTS 传给看护进程：daemon 创建管道，把子进程那一端随启动命令交给看护进程；命令通道改为 socketpair；`process.Start` 返回带 stdin、stdout、stderr 的 `Handle`（9.3.9、9.3.16）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 看护进程仍是父进程，9.3.9 的清理保证和现有测试不变；数据不经过看护进程；“daemon 自己启动再登记”有启动空窗，“看护进程转发”多一次拷贝；用户确认                                                                                                                                                         |
| 2026-11-19 | `platform/agent` 契约（9.3.16）：对外不区分 provider，内部每个 provider 一个 adapter（策略模式），adapter 接口是 agentimpl 的内部接口；固定的值定义常量（权限档位 `default`、`auto`、`full_access`，事件类型、失败原因等），能从 provider 拿到的值用方法（`Models`、`Probe`）；`Fork` 单独一个方法，`Steer` 单独一个方法，回调只有 `OnEvent`；原生会话和轮次用不透明的 `NativeRef`、`TurnRef`，表里存 `native_ref`、`native_turn_ref`，取代上面“区分 `immediate` 和 `on_first_input`”和 `pending_fork_*` 字段的做法                                                                                                                                                                                                                                                                                                      | provider 的差异收在 adapter 里，biz 只有一套流程；用户确认                                                                                                                                                                                                                                            |
| 2026-11-19 | 权限的默认值（9.3.16）：新会话默认 `default`，调用方可以传入其他档位，daemon 不存全局默认值；`default` 不传权限参数，沿用 provider 自己的配置，需要确定的权限由上层显式传入；授权请求不设超时；允许默认只管这一次                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 用户确认；外部预期总是显式传入需要的档位                                                                                                                                                                                                                                                              |
| 2026-11-19 | agent 的运行方式（9.3.16）：Claude 每个会话一个常驻进程，Codex 全局一个 app-server，数量和回收照 chovy-multica 的默认值；编解码放在各自的 adapter；可执行文件先读 `daemon.json` 的 `agents`，再查 PATH 和登录 shell；提问用两家的原生提问（Claude 加 `--permission-prompt-tool stdio`，Codex 打开 `default_mode_request_user_input`），和授权一样走 `request.created`、不设超时，第一期不做 MCP 服务，MCP elicitation 拒绝；脚本化 adapter 的场景文件格式                                                                                                                                                                                                                                                                                                                                                                | 用户确认；原生提问不受工具调用超时限制，两家都实测通过；先前定的 MCP 工具方案撤回                                                                                                                                                                                                                     |
| 2026-11-20 | 命令默认不做幂等：不带客户端请求 ID、不存回执，需求明确要求时才为那个命令单独设计（4.3，AGENTS.md）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |                                                                                                                                                                                                                                                                                                       |
| 2026-11-20 | 命令分短操作和长任务：短操作同步返回结果，长任务创建资源后用 Connect 查询；WebSocket 只做主动推送，补读走 Connect（4.3）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                       |
| 2026-11-20 | stream：`Event` 的 `payload` 改为带 `type` 的 JSON 文本，由前端业务层分流，`app/ws` 统一序列化；业务层按需订阅 topic，daemon 回 `Subscribed` 确认后再取状态（4.4、9.3.16）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |                                                                                                                                                                                                                                                                                                       |
| 2026-11-20 | 会话从 chovy-multica 完整迁移，先迁移再改造，只接入上层业务；协议见 9.3.21：语义沿用 `/local/v2`，查询和命令走 Connect，推送两个 topic（`conversations`、`conversation/<id>`），文件内容走普通路由并用 file key；事件载荷等形状不固定的内容用 JSON 透传，只有外壳进 proto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |                                                                                                                                                                                                                                                                                                       |
| 2026-11-20 | 会话协议的细节（9.3.21）：提交消息合并为一个 `Submit`，入队策略沿用 chovy-multica；涉及 agent 模块的方法归 `AgentService`；选目录由主进程弹框、渲染进程把路径传给 daemon，不做签名                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |                                                                                                                                                                                                                                                                                                       |
| 2026-11-20 | 返回体（3.1）：daemon 和 server 的所有 Connect 方法返回 `{code, msg, trace_id, data}`；`code` 是业务状态码，`0` 表示成功；进入业务处理的请求一律返回 HTTP 200，没进入业务处理的失败由 HTTP 状态码或 Connect 错误表达；`data` 是每个方法自己的 `XxxData`，没有内容或失败时为 `null`，`Get` 的 `data` 里以资源命名多包一层；状态值用字符串；`LabService` 不套                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 用户要求统一 daemon、server、WebSocket 的返回结构；返回体必须包含 `code`、`msg`、`data` 和 `trace_id`                                                                                                                                                                                                 |
| 2026-11-20 | 业务状态码（3.2）：六位整数，归属一位、模块两位、序号三位，模块前缀在 `shared/errs` 登记；码和 `reason` 一一对应，定义在模块的契约里，取代 2026-11-19 的“`errmap` 是唯一的映射表”；不分类别；生成码表和 TS 常量；返回体不带错误详情，`reason`、模块、位置、现场数据写进日志，用 `trace_id` 排查；WebSocket 错误帧和资源上的运行失败都是 `{code, msg}`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 业务状态码由我们自己定义，按模块分段、可扩展；前端只判断是否非 `0`，错误信息主要用于排查；用户确认                                                                                                                                                                                                    |
| 2026-11-20 | 细化返回体和业务状态码（3.3、阶段 13）：没进入业务处理的失败一律没有返回体，握手被拒同样处理；响应 JSON 用 proto 字段名并输出零值（`connect.WithCodec` 覆盖自带的 JSON 编码器）；handler 经 `app/common/reply` 生成返回体，原始 error 经 ctx 里的记录交给拦截器写日志；`shared/errs` 不保存登记表，唯一性和前缀由 `make codes-check` 检查；登记通用段八个码、`200001`、`299001`；码表生成到 `docs/status-codes.md` 和 infra 的 `status-codes.interface.ts`；前端在 Connect 客户端外面拆包；`StreamError` 四类都用 `100002`；`batonctl` 自己的错误不带 `code`；server 的 `trace_id` 由拦截器生成                                                                                                                                                                                                                          | 方案将由其他模型执行，容易有歧义的地方都要写明做法或默认值；默认做法实现时可调整，3.1、3.2 的规则不变                                                                                                                                                                                                 |
| 2026-11-20 | 全局词汇表（9.8）：通用规则（`type`、`kind`、`status`、`reason`、`id` 和 `ref`、事件名是“对象.过去式”、取值和 JSON 的键一律小写下划线，现有的驼峰键一起改）；统一的词见 9.8 的词表，如 `interaction`、`message.created`、`assistant_text`、`item_id`、`parent_item_id`、`provider`、`native_ref`、`cwd`、`msg`、`seq`；轮次被停下是 `interrupted`，其余是 `cancelled`；Claude 的编辑工具记成 `file_change`；条目的结构由 `platform/agent` 定义、biz 原样转发；后台任务和子 agent 放第二批，`item.updated` 放第一批；词以常量为准，说明写在模块自己的文档里，通用规则写进 AGENTS.md                                                                                                                                                                                                                                       | 从 platform 整体梳理，全局只用一套词；两边用词不同时逐个拿出来定；用户确认                                                                                                                                                                                                                            |
| 2026-11-20 | 完成阶段 13。Go handler 用只返回响应的 `reply.Of`，server 在 Connect 调用上下文中设置 trace 响应头。码表常量放在 `status-codes.interface.ts` 并使用 camelCase。前端在 fetch 边界映射网络异常，在状态卡片提供「复制诊断信息」。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 返回值签名便于设置票据响应头。文件命名和属性大小写遵循现有架构检查与 Biome 规则。D5 实测 fetch 异常为 `Unknown` + `TypeError`。复制诊断按 `design.md` 保持错误正文易读。                                                                                                                              |
| 2026-11-20 | 细化全局词汇表的实施（阶段 14）：分六步，先改 `platform/agent` 的名字，再按 9.8 的字段表定义条目，然后是 daemon、devtools、前端和主进程的改名，最后写模块文档；默认做法：条目是一个带 `json` 标签的平铺结构加校验函数，工具失败的文字先放 `output`，第二批的类型只加常量，`connection.json` 连同类型、环境变量、proto 字段一起改名为 `endpoint`，TS 对象的字段名不改，fatal 的 `reason` 用检查脚本保证三处一致                                                                                                                                                                                                                                                                                                                                                                                                           | 方案将由其他模型执行，容易有歧义的地方都要写明做法或默认值；默认做法实现时可调整，9.8 的词和规则不变                                                                                                                                                                                                  |
| 2026-11-20 | 阶段 14 落地全局词汇表。真实 adapter 的 `item_id`、`interaction_id` 使用 BatonAI 生成的标识，原生引用留在 adapter 内关联。子进程身份文件的 `started_at` 使用 UTC 并保留微秒精度。WebSocket JSON 使用 proto 字段名。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 保持 9.8 的标识来源和时间字段约定。用户确认前两项。                                                                                                                                                                                                                                                   |
| 2026-11-21 | 会话的业务模块叫 `biz/agentconversation`（原 `biz/conversation`）：app 包、proto service（`AgentConversationService`）、存储子目录、前端包跟着改；对象、字段、topic、事件名仍叫 conversation（9.3.22）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 它服务的是 agent 的对话模式；以后的“智能体执行”和主控 / worker 不依赖它；用户确认                                                                                                                                                                                                                     |
| 2026-11-21 | 主控 / worker 暂不设计，只记一条约束：对话模块不假设驱动它的是界面上的用户，输入只走契约，只和人有关的东西写成属性和独立步骤（9.3.22）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-21 | 新增 `platform/asyncjobqueue`（9.3.16）：`Enqueue(key, fn)`，同一个 key 按顺序、不同 key 并发，全局上限暂定 8；只在内存，不重试；第一批只用来把消息发给 agent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | biz 有些工作不能在请求和 sink 回调里做，又不能自己起 goroutine；名字是用户定的，`task` 和词汇表冲突                                                                                                                                                                                                   |
| 2026-11-21 | 发出消息的路径（9.3.22）：`Submit` 在事务里受理、入队后立即返回（`starting` 或 `queued`），提交后放一个发出任务，由它 `Start`、`Send`；一轮结束后的出队走同一条路径                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `Send` 可能要等几秒；回调里不能等同一个 session 的调用                                                                                                                                                                                                                                                |
| 2026-11-21 | `biz/agentconversation` 的内部设计（9.3.22）：四个入口（请求、回调、任务、启动）共用一套写入步骤；实现不保存内存状态，不自己加锁，对外的调用都在事务提交之后                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | SQLite 只有一个写连接，事务天然排队；不照搬 chovy-multica 在内存里保存状态并加锁的做法                                                                                                                                                                                                                |
| 2026-11-21 | 对话存 `session_id` 和 `native_ref`；session 第一次发消息时才 `Start`；daemon 启动时清空 `session_id`，下次发消息用 `native_ref` 重新 `Start`（9.3.22）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 重启后 platform 里的 session 全部消失                                                                                                                                                                                                                                                                 |
| 2026-11-21 | 和 chovy-multica 行为不同的地方（9.3.22）：第一批做授权；用两家自带的提问；side、预热、模型生成标题放第二批；它自己的 MCP 工具不迁移；重启后待回答的交互保留为待回答                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 用户逐条确认                                                                                                                                                                                                                                                                                          |
| 2026-11-21 | `agent.Manager` 改叫 `agent.Service`（9.8、9.3.16），代码改动待实施                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `Manager` 容易被读成模块之外多出来的一层；用户决定                                                                                                                                                                                                                                                    |
| 2026-11-21 | 9.3.19、9.3.20 按后来的决定对齐：去掉请求 ID 幂等；排队消息改为一张 `submission` 表，队列的属性记在会话行上；失败原因用 `*_error_code` 加 `*_error_msg`；`message` 只存文字消息；`event` 和事件外壳对齐；`pending_request` 改叫 `interaction`；会话加置顶、摘要、`list_seq`、`session_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 4.3、3.2、9.3.21、9.8；存储的主体不变                                                                                                                                                                                                                                                                 |
| 2026-11-21 | 附件和上传先不动：上传和文件存储将改由一个通用的基础模块提供，业务模块消费它，设计讨论中                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 用户确认                                                                                                                                                                                                                                                                                              |
| 2026-11-21 | 文件模块（9.3.23）：`platform/filestore` 负责存入、读取和引用登记，自己管 `file`、`file_ref` 两张表；`app/file` → `biz/file` → `platform/filestore`，不为文件放开 app 直接调 platform；GO-MODEL-02 放开一处，platform 模块的实现可以引用和自己同名的存储目录                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 用户决定：上传和文件存储是基础模块，其他业务消费它；依赖方向按规则走                                                                                                                                                                                                                                  |
| 2026-11-21 | 文件的三种来源（9.3.23）：没有本地路径的内容走上传；有本地路径的图片由 daemon 从磁盘复制；有本地路径的其他文件和文件夹只记路径，不复制、没有大小上限                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 用户确认；daemon 和界面在同一台机器上，大文件不必上传一遍                                                                                                                                                                                                                                             |
| 2026-11-21 | 粘贴的文字达到 32 KiB 时自动变成文本文件走上传，第一批就做；上传和复制的上限 25 MB；`attachment_id` 改叫 `file_id`；引用登记从第一批就做，清理放后面（9.3.23）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 用户确认；大段文字的做法照 T3 Code                                                                                                                                                                                                                                                                    |
| 2026-11-21 | 发出消息的路径改为“决定发出时就建轮次”（9.3.22，取代同日较早的一条）：`Submit` 能立即发出时在同一个事务里建轮次、写用户消息，提交标成 `attached`；提交后的发出任务只负责 `Start`、`Send`，失败时把这一轮标成失败，消息不退回队列。提交的状态只剩 `queued`、`attached`、`removed`，不保留 `starting` 和 `recovery_required`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 用户确认；轮次在 `Send` 之前就存在，不依赖 `Send` 返回和回调的先后，重启时不需要“可能已发出”的状态                                                                                                                                                                                                    |
| 2026-11-21 | 各种情况的处理（9.3.22）：一轮正常结束后接着发队列里的下一条；一轮失败或被中断后不接着发，队列暂停并带上原因；agent 进程意外退出不清 `session_id`；daemon 启动时清空所有 `session_id`、运行中的轮次标成 `interrupted`、待回答的交互保留、还有消息的队列暂停                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 用户逐条确认                                                                                                                                                                                                                                                                                          |
| 2026-11-21 | 第一批增加 `Steer`、`UpdateQueue` 的恢复和移除、`DeleteConversation`（9.3.21、9.3.22）；界面上轮次运行中发送走 steer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 用户确认；没有“恢复”的话，因错误或重启暂停的队列再也发不出去                                                                                                                                                                                                                                          |
| 2026-11-21 | `AgentService` 走 `app/agent` → `biz/agent` → `platform/agent`，新增 `biz/agent`（前缀 `205`）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 用户确认：依赖方向和其他模块一样                                                                                                                                                                                                                                                                      |
| 2026-11-21 | `platform/agent`（9.3.16）：轮次成对（`Send` 返回 `nil` 就一定有一个 `turn.started` 和一个 `turn.completed`，已合入 `main`，PR #38）；全局并发上限 20 → 30；每次 `Send` 带模型、推理强度、服务档位；服务档位第一批就做                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 用户确认；两家命令行都支持在两轮之间切换，只是原来的契约没有开出来                                                                                                                                                                                                                                    |
| 2026-11-21 | 按默认处理的小项：列表序号用一张只有一行的计数表；对话的运行状态不单独存；`store_generation` 不保留；焦点通知随预热放第二批；导入放第三批                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 用户没有异议                                                                                                                                                                                                                                                                                          |
| 2026-11-21 | 两个 subagent 评审了 9.3.16、9.3.19–9.3.23 的逻辑和架构，按结果改了：`session.failed` 不再改轮次；发出任务对外调用前后重读库，每次 `Send` 前对一次权限档位；回调出错、session 不在时把轮次收尾；开一轮时取消 detached 的交互；队列空了清掉暂停；只有没开始的对话能改目录；`Put`、`Import` 不进调用方的事务；`message_file` 加类型和大小；补全要改的代码（推送、文件路由、读事务、`platform/agent` 的几处）                                                                                                                                                                                                                                                                                                                                                                                                               | 评审对照 `platform/agent` 的代码和检查脚本逐条核实过；需要用户定的留在各节待定                                                                                                                                                                                                                        |
| 2026-11-21 | 评审留下的几件事定了：中断请求记在轮次上，没有轮次可中断时由排在发出任务后面的收尾任务处理（9.3.22“中断”）；对话有 session 时改权限档位先送到 agent、成功后再写库；“agent 引用的本地图片”的读取路由不放第一批；`platform/agent` 新增 `ErrNoRunningTurn`、`ErrTurnLimit`；新增阶段 15（agent 对话的 daemon 一侧）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 用户说“review 完后帮我修正方案”，按评审时给出的建议定；biz 引用存储目录的规则收不收紧没有定，保持现状                                                                                                                                                                                                 |
| 2026-11-21 | agent 对话前端的逻辑层（9.9）：照 chovy-multica 的 `conversation-client` 按本项目分层重写；model 保持贫血，事件在 manager 里归约；MobX 改为性能优先，允许 overrides（7.6、7.7）；推送的全局连接归 `IDaemonStreamService`，业务方只管自己的 topic，`Subscribed` 作为单次订阅的 `ready`，重连不再要业务方补读（9.3.21 第 4 步）；关掉的标签保留 20 个对话；第一条消息发出时才创建对话；发送失败保留失败的消息并能重新发送，发出失败的轮次也能重新发送；草稿重启后不保留                                                                                                                                                                                                                                                                                                                                                    | 用户逐条确认；视图层另行讨论                                                                                                                                                                                                                                                                          |
| 2026-11-21 | 全局限定：尽量少做数据转换。只在跨层防腐的边界转换（daemon 的 adapter 和 app 层，前端的 data-service），只转隔离需要的最小量，字段名和结构跟协议一致；data-service 以上不再转换，不建 view model 层，派生值用 getter 或纯函数并引用原对象（7.1）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 用户要求；转换越多，要维护的结构、出错和变慢的地方越多                                                                                                                                                                                                                                                |
| 2026-11-21 | agent 对话的数据投影（9.9）：事件写进 model 后不再转换，`TurnModel` 的 computed getter 用纯函数算出行，行里只放 id；保留 chovy-multica 的不出行、推理归属、工具分组、最终回答、折叠、处理中这几条规则，去掉它的 12 个阶段和 6 种中间结构；provider 的特殊情况放在 `platform/agent` 的 adapter；“本轮修改的文件”汇总先不做                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 用户逐条确认；符合 7.1“尽量少做数据转换”                                                                                                                                                                                                                                                              |
| 2026-11-21 | 细化 agent 对话前端的逻辑层和数据（9.9）：目录、线上 JSON 和领域类型、各事件 `payload`、data-service 的方法、model 的写法、列表和对话的同步流程、写入节拍、输入框和发送、新建对话、其他命令、对外契约、infra 和宿主的改动、测试。用户确认：daemon、proto 用下划线，前端用驼峰，只在 data-service 改；`payload` 按 9.9.3；设置记在输入框对应的内部服务 `IComposerService` 里；样例放 `samples/agent-conversation/`；infra 新增 `IHostFileService`                                                                                                                                                                                                                                                                                                                                                                         | 用户要求先定前端逻辑层和数据再细化方案，界面组件以后再谈                                                                                                                                                                                                                                              |
| 2026-11-21 | 两个 subagent 评审 9.9（架构、逻辑），核实后改进：`Message` 加 `role`、`paths`；资源类事件带完整资源；交互事件标 `final`、批量取消逐条写事件、每一轮带交互的当前记录；列表按行比较 `list_seq`；刷新函数不拖住推送；去掉 30 毫秒写入节拍；设置的 `dirty` 收到相同的设置才清；轮次只来自事件；对话的持有者是标签页的服务；文件地址和上传放进 `daemon-transport`，file key 由渲染进程自己算；补上 `IComposerService` 的契约（9.9.18）                                                                                                                                                                                                                                                                                                                                                                                       | 用户要求评审并改进；每条都对照文档和代码核实过                                                                                                                                                                                                                                                        |
| 2026-11-21 | session 下沉到 platform（9.3.24）：`platform/agent` 改名 `platform/agentrun`（暂定）并接管 session、轮次、消息、事件、交互的存储和流程；`biz/agentconversation` 只留对话管理、队列、标题、列表和推送，实现 `Observer`；platform 的表叫 `session`，运行句柄改叫 `handle`，`side_instructions` 改成通用的 `instructions`；对话用自己的 ID 加 `session_id` 列，跨模块不建外键；轮次相关的四个错误码移到 `202`；`Observer` 按种类登记、在 agentrun 的事务里回调，作为 9.3.4、9.3.6 的例外；先做阶段 16（只迁移），再做智能体                                                                                                                                                                                                                                                                                                 | 一次智能体任务就是 session 上的一轮，下沉后智能体不用再写一套轮次、事件和交互；跑和记在一个模块里，轮次只有一个写入方；用户逐条确认了表的划分、ID、外键、错误码和顺序                                                                                                                                 |
| 2026-11-21 | 9.3.24 的启动恢复改成由使用方驱动：agentrun 提供加入事务的 `Recover` 和 `ListRecoverable`，biz 的 Starter 对每个对话在一个事务里先 `Recover` 再暂停队列；agentrun 的 Starter 不写库、不回调。重启恢复不再是 9.3.6 的例外                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 实施阶段 16 时 Codex 发现原写法拆成两个事务，会推进两次 `list_seq` 并多推一条队列没暂停的摘要，和阶段 15 不一致；目标是行为不变                                                                                                                                                                       |
| 2026-11-21 | 阶段 16 将读写和建表一次切换。迁移 `0004` 重建对话及 session 的表。启动恢复只在结束运行轮次或暂停非空队列时推进列表游标。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 产品尚无用户，用户确认无需升级旧数据。启动恢复维持单次业务提交。                                                                                                                                                                                                                                      |
| 2026-11-21 | 记下以后的设想（9.3.25）：用户只对接助理，助理是编排者，带一个由智能体组成的团队；对话框模式是默认助理。助理派活后结束本轮，智能体完成后回调通知；智能体的授权和提问交给助理；用户能在智能体原来的 session 里续聊，和派活互斥；助理验收产出。先打基础（agentrun 扩展、智能体、任务树）再叠助理                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 降低用户对智能体的理解成本，让活干得更好；用户要求先打好基础能力再叠加功能                                                                                                                                                                                                                            |
| 2026-11-22 | 智能体第一批（9.3.26）：智能体是用户建的实体，不预置；定义、技能、记忆对齐 multica，去掉云端和多人字段，推理强度用 `reasoning_effort`，头像一列 `avatar`；新的 `biz/agent` 管智能体、技能、记忆的规则和智能体的对话，现在的 `biz/agent` 连同 proto、app、前端的 provider 目录改名 provider；文件和密钥放在 `platform/agentmemory`、`platform/credential`，技能随 `Launch` 由 agentrun 落盘；和智能体聊天不经过 `biz/agentconversation`；agentrun 加 session 的 `home`、每次发送带上的 `Launch`（指纹变了就恢复启动）、不存的 `Context`，`Send` 在运行中拒绝；每个智能体按 provider 有自己的 HOME，本机配置按白名单继承，全局技能也继承，重名时智能体的优先；带 HOME 的 Codex 对话各用一个 app-server；记忆存成文件，智能体通过 stdio 的 MCP 子命令读写，鉴权用 HMAC 令牌，快照在一个对话里固定；界面、项目、委派以后再定 | 用户逐条确认；自定义 HOME、按路径禁用 Codex 技能、stdio MCP 免确认、Codex 的 `env_vars` 都在本机实测过；智能体的对话放在自己的模块里，普通对话保持纯粹；子代理两轮评审后补了运行中拒绝、按对话的 Codex 进程、技能的原子落盘和指纹、子命令连回 daemon 的方式、文件归 platform、provider 目录的整体改名 |
| 2026-11-22 | 智能体恢复启动后的指令（9.3.26）：支持的 Claude Code 用 `--system-prompt-snapshot off` 重新生成提示，旧版沿用原有行为并记日志；Codex 在恢复或 fork 后需要更新指令时通过 `thread/inject_items` 追加 developer 消息，成功后在 `native_ref` 记录指令摘要。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 真实 CLI 验证了 Claude 的快照复用和 Codex 历史里的旧指令。重启或 fork 后能使用新指令、保留历史，只改技能再次恢复时 Codex 不重复追加。                                                                                                                                                                 |
| 2026-11-22 | 智能体的界面（9.10、design.md「智能体页面」）：按 chovy-multica 1:1 复刻版式、交互和文案结构，代码按本项目分层重写；和 design.md 冲突的条款改 design.md；Provider 在界面上直接写 Provider；技能在图标栏单独一个入口；和对话有关的部分随对话界面再做；开场建议改成 `{label, prompt}`；参考截图先放进仓库，验收后删除；记忆文件由 daemon 解析                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 用户要求界面和 multica 一致；截图是比对验收的标准；业务规则只在 daemon                                                                                                                                                                                                                                |
