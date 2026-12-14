# BatonAI

Electron 主进程启动本地 Go daemon。渲染进程通过 HTTPS Connect 获取数据，通过 WebSocket 接收推送。独立 Go server 保留示例接口。

## 启动

需要 Go **1.27.4**、Node **22.12+**、pnpm **10.34.9**。首版桌面打包面向 macOS arm64。

```sh
pnpm install
pnpm dev
```

窗口显示 daemon 的版本、进程号和启动时间。首次运行会下载 Go 依赖和 Electron（dev 入口会先完成 Electron 官方二进制初始化）；生成代码已经提交，无需先安装全局代码生成工具。

## UI 基础

改动 UI 或 Storybook 前查阅 [BatonAI UI 设计规范](docs/design.md)，用文档中的布局、组件状态和验收规则指导实现。

`frontend/packages/ui` 提供 `@batonai/ui/components`、`@batonai/ui/icons` 和 `@batonai/ui/styles.css`。基础组件采用 shadcn/ui 的模式并在仓库内维护，通用图标来自 Lucide。亮暗主题在共享样式中定义同一组语义变量。Vite 负责生成 Tailwind CSS，桌面端按系统明暗设置选择主题。

设计 token 使用 `--baton-*` 命名，集中在 [tokens.css](frontend/packages/ui/src/tokens.css)。[styles.css](frontend/packages/ui/src/styles.css) 的 `@theme` 将这些值映射到 `bg-primary` 等组件使用的工具类。

在仓库根目录运行 `pnpm storybook`，打开 <http://127.0.0.1:6006> 浏览基础组件、主题变量和图标。用顶部工具栏切换亮暗主题。`pnpm build:storybook` 将静态预览输出到 `frontend/packages/ui/out/storybook/`。

新页面放在 `frontend/apps/desktop/src/renderer`。页面从共享入口导入已使用的基础组件，涉及 daemon 的请求和状态留在桌面端。可以参考 `daemon-status.tsx` 的加载、成功和连接失败状态。

## 验证与打包

```sh
make check                 # Wire 一致性、模块边界、Go lint、race 测试
pnpm lint
pnpm typecheck
pnpm test
pnpm test:boundaries        # 故意违规的 Go / TS import 必须被拒绝
pnpm gen:proto
pnpm breaking:proto        # 云端 server 的公开 proto 与 HEAD 比较（PROTO_BASE 可换基准）
pnpm build
pnpm --filter @batonai/desktop dist
```

安装包输出到 `frontend/apps/desktop/release/`。首版安装包未签名，没有配置自动更新。协议检查可通过 `PROTO_BASE=<git-ref> pnpm breaking:proto` 指定比较基线。

修改接口后运行 `pnpm gen:proto`；修改 Go 组装后运行 `make wire`；修改契约接口后运行 `make mock`；新增模块后运行 `make gen-index`。

## 独立运行 server / daemon

```sh
make run-server
```

server 默认监听 `:8080`，第一版不提供账号或数据库能力。

在两个终端中分别运行以下命令，可以独立重启 daemon。daemon 默认使用可用端口，Vite 默认使用 `5173`。

```sh
# 终端 1
pnpm dev:daemon

# 终端 2
pnpm dev:attach
```

默认使用 `~/.baton-dev/tls` 保存开发证书。Go 代码改动后，在终端 1 重启 daemon，Electron 会自动重连。退出 attach 模式的 Electron 后，终端 1 的 daemon 会继续运行。

`pnpm dev:attach` 默认读取 batonctl 的 `dev` 实例。可把 `BATONAI_DAEMON_ENDPOINT` 指向另一个 owner-only 的 `endpoint.json`，例如隔离实例的 `<home>/run/endpoint.json`。文件格式使用 schema 2。daemon 的运行日志位于其 home 的 `logs/daemon.jsonl`，stdout 只输出握手。

## 代码入口

- [文档索引](docs/README.md)：现行权威规范、领域设计与历史归档导航。
- [产品形态说明](docs/product-shape.md)：单入口助理、worker 层级、调用模型与会话管理的产品约束。
- [云端服务端设计](docs/server-design.md)：Hertz gateway、Kitex 服务、Postgres 与 `GO-SRV-*` 架构边界。
- [业务层设计](docs/business-layer-design.md)：daemon 业务层从零重做的模块划分：会话、智能体定义、记忆、调用树。
- [架构方案](docs/architecture.md)：能力边界、协议、模块与依赖注入约定。
- [历史计划与验收记录](docs/archive/README.md)：阶段性搭建计划、迁移与验收归档。
- [模块导航](AGENTS.md)：先读契约，再按需进入各子目录 `AGENTS.md` 与实现。
- Go：`daemon/`、`server/`、`sandboxes/`、`shared/`；前端：`frontend/apps/`、`frontend/packages/`；协议唯一来源：`proto/`；部署：`deploy/`；工程工具：`tools/`。

第一版不包含 Web 应用、daemon 到 server 的实际连接、数据库、账号、自动更新或 CI。
