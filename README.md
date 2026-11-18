# BatonAI

Electron 主进程启动本地 Go daemon。渲染进程通过 HTTPS Connect 获取数据，通过 WebSocket 接收推送。独立 Go server 保留示例接口。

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
pnpm breaking:proto        # 默认与 HEAD 中的 server/v1 proto 比较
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

在两个终端中分别运行以下命令，可以独立重启 daemon。启动时会用到 daemon 端口 `7777` 和 Vite 端口 `5173`。

```sh
# 终端 1
pnpm dev:daemon

# 终端 2
pnpm dev:attach
```

默认使用 `~/.batonai-dev/tls` 保存开发证书。Go 代码改动后，在终端 1 重启 daemon，Electron 会自动重连。退出 attach 模式的 Electron 后，终端 1 的 daemon 会继续运行。

在调试器里手动启动时，通过 `BATONAI_DAEMON_TOKEN` 设置与 attach 端相同的 token，传入 `--listen 127.0.0.1:7777 --allowed-origin http://127.0.0.1:5173 --tls-dir <证书目录> --exit-on-stdin-eof=false`。日志写到 stderr，stdout 只输出 ready JSON。由 Electron 管理的 daemon 日志位于 Electron 应用日志目录下的 `daemon.log`。

## 代码入口

- [架构方案](docs/architecture.md)：能力边界、协议、模块与依赖注入约定。
- [实施与验收记录](docs/bootstrap-validation.md)：实际工具验证、迁移映射、测试结果与限制。
- [模块导航](AGENTS.md)：先读契约，再按需读实现。
- Go：`daemon/`、`server/`、`shared/`；前端：`apps/desktop/`、`packages/`；协议唯一来源：`proto/`。

第一版不包含 Web 应用、daemon 到 server 的实际连接、数据库、账号、自动更新或 CI。
