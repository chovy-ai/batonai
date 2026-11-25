# 子文档 04：简单业务模块迁移方案（`example`、`provider`、`file`）

> 对应总方案 Phase 2。目标：将 3 个体量小、无复杂状态机的业务模块率先迁入 `daemon/internal/modules/`，验证 `contract/` + `module.go` + `internal/{service,biz,data}` 全链路、多目录 `sqlc`、Raw HTTP + Connect 双协议挂载以及 `deadcode.yaml` 豁免配置。

---

## 1. 通用取舍原则（简单域反过度设计）

遵循统一的代码地图（`contract/` + `module.go` + `internal/{service,biz,data}`），但简单域内部**保持薄而直给**，不强行拆出一堆无意义的中间转换结构体：

- `contract/` 暴露对外接口、公开类型与错误码；
- `internal/biz/<name>/` 仅放置 1 个清晰的业务对象（含自身所需的最小 Repo / Port 接口 + 纯内存单测）；
- `internal/data/` 实现该接口（对接 SQLite 或底层 `infra/`）；
- `internal/service/` 面向对象封装接入层（`*Service`），直接持有 `*biz.Xxx`。

---

## 2. `modules/example`（新架构参考样板）

`example` 不挂载生产路由，定位为**后续新增业务模块的唯一代码样板**（涵盖：本地写事务 + `AfterCommit` 推送 + 跨模块事务契约演示）。

### 文件迁移映射

| 原路径                                               | 新路径                                                                        | 职责                                                                                                      |
| :--------------------------------------------------- | :---------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `internal/biz/example/example.go`                    | `internal/modules/example/contract/example.go`                                | 暴露 `Service` 接口、`Record`、`ErrNotFound`（`299001`）与 mockgen 指令（输出到 `contract/exampletest/`） |
| `internal/app/example/example.go`                    | `internal/modules/example/internal/service/example_service.go`                | 演示接入层 `ExampleService` 如何调用 `biz`                                                                |
| `internal/biz/example/exampleimpl/service.go`        | 拆分至 `internal/biz/example/record.go` + `internal/data/persistence/repo.go` | `biz` 仅依赖 `RecordRepo`、`Transaction`、`Notifier` 接口，可写纯内存 `record_test.go`                    |
| `internal/platform/store/example/{queries.sql,*.go}` | `internal/modules/example/internal/data/persistence/`                         | 专属表 `example_records`；更新 `daemon/sqlc.yaml`                                                         |
| _(新增)_                                             | `internal/modules/example/module.go`                                          | 展示标准 `Deps`、`Module`、`New(Deps)` 自组装写法                                                         |

### 配套配置更新

- `shared/errs/prefixes.json`：`"299": ["daemon/internal/modules/example/contract"]`
- `deadcode.yaml`：`exempt.example` 更新为 `["daemon/internal/modules/example"]`

---

## 3. `modules/provider`（只读目录查询模块）

### 文件迁移映射

| 原路径                                              | 新路径                                                                         | 职责                                                                                                     |
| :-------------------------------------------------- | :----------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `internal/biz/provider/provider.go` + `provider.md` | `internal/modules/provider/contract/provider.go` + `provider.md`               | 暴露 `Service`、`Runtime`、`Provider`、`ErrUnsupportedProvider`（`205001`）                              |
| `internal/app/provider/handler.go`                  | `internal/modules/provider/internal/service/provider_service.go`               | `ProviderService` 实现 `daemonv1connect.ProviderServiceHandler`，使用 `shared/rpc/reply`                 |
| `internal/biz/provider/providerimpl/service.go`     | 拆分至 `internal/biz/provider/catalog.go` + `internal/data/runtime/catalog.go` | `Catalog` 业务对象定义 `RuntimeProbe` 接口并处理未知 provider 校验；`data` 适配 `infra/agentrun.Service` |
| _(新增)_                                            | `internal/modules/provider/module.go`                                          | `New(Deps)` 返回 `*Module{Service, ConnectRoutes}`                                                       |

### Shared Kernel 务实约定

`contract/provider.go` 继续通过类型别名复用 `infra/agentrun` 的纯值类型（`Provider`、`Model`、`RuntimeReason`），避免在接入层和底座间重复拷贝嵌套模型结构；`internal/biz/provider/` 只 import `contract`（不直接 import `infra/agentrun`），依然保持 `biz` 对 `infra` 的零耦合。

### 配套配置更新

- `shared/errs/prefixes.json`：`"205": ["daemon/internal/modules/provider/contract"]`

---

## 4. `modules/file`（Connect + Raw HTTP 双协议模块）

`file` 是当前唯一同时提供 Connect RPC（`ImportFile`）与 Raw HTTP（`POST /files`、`GET /files/{id}` 含 Range 读取）的模块，适合用来打通 `Module.HTTPRoutes` 标准挂载形态。

### 文件迁移映射

| 原路径                                  | 新路径                                                                            | 职责                                                                                                                                              |
| :-------------------------------------- | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| `internal/biz/file/file.go` + `file.md` | `internal/modules/file/contract/file.go` + `file.md`                              | 暴露 `Service`、`Ref`、`UploadInput`、`Content`、`MaxBytes`、`ErrImageRequired`/`ErrInvalidUpload`/`ErrTooLarge`/`ErrNotFound`（`203001~203004`） |
| `internal/app/file/handler.go`          | `internal/modules/file/internal/service/file_service.go`                          | `FileService` 同时实现 Connect `ImportFile` 与 HTTP `Upload` / `Read` 方法；使用 `shared/rpc/reply`                                               |
| `internal/biz/file/fileimpl/service.go` | 拆分至 `internal/biz/file/file_manager.go` + `internal/data/storage/filestore.go` | `FileManager` 定义 `BlobStore` 接口承载大小限制与图片 MIME 校验；`data/storage` 适配 `infra/filestore.Service`                                    |
| _(新增)_                                | `internal/modules/file/module.go`                                                 | 暴露 `ConnectRoutes`（`FileServiceHandler`）与 `HTTPRoutes`（`POST /files`、`GET /files/{id}` `FileKey: true`）                                   |

### 路由装配形态（`module.go`）

```go
func New(deps Deps) *Module {
    blobs := storage.New(deps.Files)
    mgr := bizfile.NewFileManager(blobs)
    svc := service.NewFileService(mgr, deps.Logger)
    return &Module{
        Service:       mgr,
        ConnectRoutes: []route.Connect{svc.Route},
        HTTPRoutes: []route.HTTP{
            {Pattern: "POST /files", Handler: svc.Upload},
            {Pattern: "GET /files/{id}", Handler: svc.Read, FileKey: true},
        },
    }
}
```

### 配套配置更新

- `shared/errs/prefixes.json`：`"203": ["daemon/internal/modules/file/contract"]`

---

## 5. 阶段验证清单

- [ ] `modules/example`、`modules/provider`、`modules/file` 均具备 `internal/biz/*/*_test.go` 纯内存单测；
- [ ] `daemon/cmd/daemon/filestore_test.go`、`storage_test.go` 全绿；
- [ ] `make sqlc-check`、`make wire-check`、`make codes-check`、`make goarch-check` 全绿。
