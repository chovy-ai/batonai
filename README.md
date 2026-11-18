# BatonAI

Electron + Go 的项目骨架：桌面主进程启动本地 daemon，渲染进程通过 Protobuf / Connect 直接调用 daemon；独立 Go server 提供示例接口。

## 启动

需要 Go **1.27.4**、Node **22.12+**、pnpm **10.34.9**。首版桌面打包面向 macOS arm64。

```sh
pnpm install
pnpm dev
```

窗口显示 daemon 的版本、进程号和启动时间。首次运行会下载 Go 依赖和 Electron（dev 入口会先完成 Electron 官方二进制初始化）；生成代码已经提交，无需先安装全局代码生成工具。

## 验证与打包

```sh
make check                 # Wire 一致性、模块边界、Go lint、race 测试
pnpm lint
pnpm typecheck
pnpm test
pnpm test:boundaries        # 故意违规的 Go / TS import 必须被拒绝
pnpm gen:proto
pnpm breaking:proto        # 默认与 HEAD 中的 proto 比较
pnpm build
pnpm --filter @batonai/desktop dist
```

安装包输出到 `apps/desktop/release/`。首版安装包未签名，没有配置自动更新。协议检查可通过 `PROTO_BASE=<git-ref> pnpm breaking:proto` 指定比较基线。

修改接口后运行 `pnpm gen:proto`；修改 Go 组装后运行 `make wire`；修改契约接口后运行 `make mock`；新增模块后运行 `make gen-index`。

## 独立运行 server / daemon

```sh
make run-server
```

server 默认监听 `:8080`，第一版不提供账号或数据库能力。

单独调试 daemon 时，通过环境变量 `BATONAI_DAEMON_TOKEN` 提供临时凭证，使用 `bin/daemon --exit-on-stdin-eof=false` 保持运行；只允许监听 `127.0.0.1`。默认开启 stdin EOF 退出，适合由桌面进程管理。日志输出到 stderr，stdout 只输出 ready JSON。桌面端的 daemon 日志位于 Electron 的应用日志目录下 `daemon.log`。

## 代码入口

- [架构方案](docs/architecture.md)：能力边界、协议、模块与依赖注入约定。
- [实施与验收记录](docs/bootstrap-validation.md)：实际工具验证、迁移映射、测试结果与限制。
- [模块导航](AGENTS.md)：先读契约，再按需读实现。
- Go：`daemon/`、`server/`、`shared/`；前端：`apps/desktop/`、`packages/`；协议唯一来源：`proto/`。

第一版不包含 Web 应用、daemon 到 server 的实际连接、数据库、账号、自动更新或 CI。
