# BatonAI Server 基础资源管理模块设计（resource）

> 日期：2026-12-14
> 状态：设计已确认，待实施
> 范围：`server` 侧通用底层资源管理能力，覆盖普通文件与各类 Media 资源（图片、音视频、文档等）的上传（单次直传 + 分片断点续传）、确认、查询、私有/公开双桶访问与软删除；以及配套的 `infra/store`（PostgreSQL）与 `infra/blob`（腾讯云 COS）基础设施
> 遵循：[server 设计](../server-design.md)（S15–S22、§6.2、§6.5、§12、§13、`GO-SRV-01`–`GO-SRV-13`）；[架构文档 §9.8 全局词汇表](../architecture.md#98-全局词汇表2026-11-20-确认)

---

## 1. 定位与已确认决定

`resource` 是 `server` 的通用底层基础模块，只负责**“一份资源如何存、如何断点续传、如何校验落盘、如何按私有/公开访问、如何清理”**，不耦合任何上层业务逻辑（不感知会话、智能体、设备或具体业务对象归属）。

| 编号 | 决定                       | 说明                                                                                                                                                                               |
| ---- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1   | 单纯基础模块，零业务耦合   | 通过无硬编码枚举的 `namespace`（如 `workspace`、`agent`）区分调用方来源和 COS 前缀；不建具体业务 `owner_id` 字段。`namespace` 按大的模块分：会话消息的附件用 `agent`（2026-12-14） |
| R2   | 单资源表 + 单上传会话表    | `resource.resource` 只存 100% 已在 COS 校验落盘的正式资源；`resource.upload` 专管上传过程态（不拆 `blob` 表，不建 `upload_part` 表）                                               |
| R3   | 无 `kind` 枚举列           | 保留通用协议必用列 `mime_type`，不同文件类型的区分与扩展属性（宽高、时长、页数等）统一放 `meta JSONB`                                                                              |
| R4   | 单云不考虑混合存储         | 底层只接腾讯云 COS（经 `infra/blob` 抽象隔离），表里不存 `storage` 和 `bucket` 列                                                                                                  |
| R5   | 私有桶 + 公开桶一起建设    | 按 `visibility`（`private` / `public`）物理隔离到腾讯云私有桶与公有读桶，`visibility` 本身唯一决定路由，不增加多余表列                                                             |
| R6   | 支持单次直传与分片断点续传 | 小文件单次 `PUT` 直传，大文件走腾讯云 COS 原生 Multipart Upload；以 COS `ListParts` 为已传分片唯一事实源，客户端断网/重启可无损续传                                                |
| R7   | 大文件流量不经 gateway     | 客户端上传/下载全部直连腾讯云 COS（预签名 URL 或公开域名），契合 `server-design.md §5.2`                                                                                           |

---

## 2. 目录结构与边界（遵守 `GO-SRV-01`–`GO-SRV-13`）

```text
proto/batonai/resource/v1/
└── resource_service.proto            # 公开接口（google.api.http）

server/
├── sqlc.yaml                         # PostgreSQL 查询代码生成配置
├── cmd/
│   ├── migrate/                      # goose 迁移执行入口（部署前单独运行）
│   ├── core/                         # 组装 store、blob、modules/resource、handler/resource
│   └── gateway/                      # route.go 挂生成的 ResourceServiceEndpoints
└── internal/
    ├── infra/
    │   ├── store/                    # PG 连接池（pgxpool）+ 单仓储事务包装（store.go + storeimpl/）
    │   └── blob/                     # 对象存储契约 + 腾讯云 COS 双桶实现（blob.go + blobimpl/）
    └── core/
        ├── migrations/               # 0001_resource.sql + embed.go（GO-SRV-13）
        ├── handler/resource/         # Kitex Handler（proto ↔ contract 转换，只依赖 resource/contract）
        ├── consumer/resource/        # 后台定时清理：过期 upload、已软删且无引用的 COS 对象
        └── modules/resource/
            ├── contract/             # 领域类型、Service 接口、301 段业务状态码
            ├── module.go             # New(Deps) + wire ProviderSet
            └── internal/
                ├── biz/
                │   ├── upload/       # 上传状态机（创建、秒传、自动续传、签分片、校验完成、取消）
                │   └── resource/     # 资源查询、访问链接签发、内部直写 Put、软删
                └── data/
                    └── persistence/  # sqlc 生成代码 + queries.sql + 仓储实现（单方法内控事务）
```

---

## 3. 基础设施层

### 3.1 `server/internal/infra/store`（PostgreSQL）

- 驱动：`github.com/jackc/pgx/v5/pgxpool`。
- 对外契约暴露只读连接池访问与单方法事务辅助 `InTx(ctx, func(ctx, pgx.Tx) error) error`。
- 事务边界遵守 S16 / `GO-SRV-08`：仅 `modules/*/internal/data`、`module.go`、`cmd/` 可 import `infra/store`；`biz` 层不感知事务；事务内严禁调用腾讯云 COS（`infra/blob`）等外部 IO。
- 迁移使用 `pressly/goose/v3`，由独立二进制 `server/cmd/migrate` 在部署阶段执行，不在 `core` 启动时自动执行（S27）。

### 3.2 `server/internal/infra/blob`（腾讯云 COS 私有 + 公开双桶）

底层采用腾讯云官方 Go SDK `github.com/tencentyun/cos-go-sdk-v5`。按 `Visibility`（`private` / `public`）在 `blobimpl` 内部路由到对应的 COS Client：

- **私有桶（`private`）**：腾讯云 COS 权限设为「私有读写」；上传签 `PresignPut` / `PresignUploadPart`，读取签短时效 `PresignGet`（带 `response-content-disposition` 还原原始文件名）。
- **公开桶（`public`）**：腾讯云 COS 权限设为「公有读私有写」；上传同样必须经过服务端签发 `PresignPut` / `PresignUploadPart`（禁止匿名写），读取直接拼接 `PublicURL`（支持自定义 CDN 域名）。

环境变量配置：

| 变量                  | 必填 | 说明                                                                          |
| --------------------- | ---- | ----------------------------------------------------------------------------- |
| `COS_REGION`          | 是   | 地域，如 `ap-guangzhou`                                                       |
| `COS_SECRET_ID`       | 是   | 最小权限 CAM 子账号 SecretId（仅授权两桶对象读写/分片权限）                   |
| `COS_SECRET_KEY`      | 是   | 对应 SecretKey                                                                |
| `COS_PRIVATE_BUCKET`  | 是   | 私有桶名（含 AppID，如 `batonai-private-125xxxxxxx`）                         |
| `COS_PUBLIC_BUCKET`   | 是   | 公开桶名（含 AppID，如 `batonai-public-125xxxxxxx`）                          |
| `COS_PUBLIC_BASE_URL` | 否   | 公开桶访问前缀（如 `https://cdn.example.com`）；留空默认使用 COS 标准公网域名 |

`infra/blob` 契约接口：

```go
type Visibility string

const (
	VisibilityPrivate Visibility = "private"
	VisibilityPublic  Visibility = "public"
)

type PresignedRequest struct {
	URL       string
	Headers   map[string]string
	ExpiresAt time.Time
}

type ObjectMeta struct {
	Size        int64
	ContentType string
	ETag        string
}

type PartInfo struct {
	PartNumber int
	ETag       string
	Size       int64
}

type Service interface {
	// 单次直传与直接写入
	PresignPut(ctx context.Context, vis Visibility, key, contentType string, size int64, ttl time.Duration) (PresignedRequest, error)
	Put(ctx context.Context, vis Visibility, key, contentType string, size int64, body io.Reader) error

	// 分片断点续传（腾讯云 COS Multipart Upload）
	InitiateMultipart(ctx context.Context, vis Visibility, key, contentType string) (uploadRef string, err error)
	PresignUploadPart(ctx context.Context, vis Visibility, key, uploadRef string, partNumber int, size int64, ttl time.Duration) (PresignedRequest, error)
	ListParts(ctx context.Context, vis Visibility, key, uploadRef string) ([]PartInfo, error) // 内部处理 >1000 片翻页
	CompleteMultipart(ctx context.Context, vis Visibility, key, uploadRef string, parts []PartInfo) error
	AbortMultipart(ctx context.Context, vis Visibility, key, uploadRef string) error

	// 校验、访问与删除
	Head(ctx context.Context, vis Visibility, key string) (ObjectMeta, error)
	PresignGet(ctx context.Context, key, filename string, ttl time.Duration) (PresignedRequest, error) // 私有桶
	PublicURL(key string) string                                                                      // 公开桶
	Delete(ctx context.Context, vis Visibility, key string) error
}
```

---

## 4. 数据表设计（`server/internal/core/migrations/0001_resource.sql`）

```sql
-- +goose Up
CREATE SCHEMA IF NOT EXISTS resource;

-- 1. 正式资源表：只存 100% 已在 COS 校验落盘的可用资源
CREATE TABLE resource.resource (
  id          TEXT PRIMARY KEY,               -- 全局唯一 ID（UUIDv7）
  namespace   TEXT NOT NULL,                  -- 调用方分区，如 'workspace' / 'agent'，不写死枚举
  name        TEXT NOT NULL,                  -- 原始文件名
  mime_type   TEXT NOT NULL,                  -- 标准 MIME 类型（签发 COS Content-Type）
  size        BIGINT NOT NULL CHECK (size >= 0),
  sha256      TEXT NOT NULL,                  -- 64 位小写 hex 内容摘要
  object_key  TEXT NOT NULL,                  -- {namespace}/{sha256[0:2]}/{sha256}
  visibility  TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public')),
  meta        JSONB,                          -- 不同文件类型的扩展元信息（宽高、时长、页数等）；普通文件为 NULL
  deleted_at  TIMESTAMPTZ,                    -- 软删时间（NULL=正常）
  created_at  TIMESTAMPTZ NOT NULL
);

-- 同分区、同可见性下的内容秒传索引（私有桶与公开桶隔离，绝不跨桶秒传）
CREATE INDEX resource_dedup
  ON resource.resource (namespace, visibility, sha256)
  WHERE deleted_at IS NULL;

-- 2. 上传会话表：专管上传过程态（单次 PUT + 分片断点续传）
CREATE TABLE resource.upload (
  id            TEXT PRIMARY KEY,             -- 上传会话 ID（upload_id，UUIDv7）
  resource_id   TEXT NOT NULL UNIQUE,         -- 预分配的目标 resource_id（按 ID 幂等）
  namespace     TEXT NOT NULL,
  name          TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  size          BIGINT NOT NULL CHECK (size > 0),
  sha256        TEXT NOT NULL,
  object_key    TEXT NOT NULL,
  visibility    TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public')),
  meta          JSONB,
  status        TEXT NOT NULL
    CHECK (status IN ('pending', 'completed', 'aborted')),
  multipart_ref TEXT,                         -- NULL=单次 PUT；非空=COS UploadId
  part_size     BIGINT,                       -- NULL=单次 PUT；非空=分片字节数（1MB~5GB）
  expires_at    TIMESTAMPTZ NOT NULL,         -- 单次 PUT 默认 15m；分片续传默认 24h
  created_at    TIMESTAMPTZ NOT NULL,
  CHECK ((multipart_ref IS NULL) = (part_size IS NULL)),
  CHECK (part_size IS NULL OR part_size >= 1048576)
);

-- 客户端崩溃丢了 upload_id 时，可按 (namespace, visibility, sha256) 自动找回未过期上传会话续传
CREATE INDEX upload_resume
  ON resource.upload (namespace, visibility, sha256, expires_at DESC)
  WHERE status = 'pending';

-- 过期未完成上传清理索引
CREATE INDEX upload_pending_expires
  ON resource.upload (expires_at)
  WHERE status = 'pending';

-- +goose Down
DROP TABLE IF EXISTS resource.upload;
DROP TABLE IF EXISTS resource.resource;
DROP SCHEMA IF EXISTS resource;
```

### 字段与索引要点

- **秒传与续传严格按 `(namespace, visibility, sha256)` 隔离**：避免同一内容在私有桶已存在时，被错误秒传给公开桶请求（反之亦然），同时保证按 `namespace` 清理 COS 前缀时不误伤其他模块。
- **零 `upload_part` 表**：分片进度由腾讯云 COS `ListParts` 直接提供，数据库只记录 `multipart_ref` 和 `part_size`，即可完整推导出 `total_parts = ceil(size / part_size)` 以及每一片的字节偏移与期望长度。
- **`meta JSONB` 约定**：不设硬编码 schema，常见媒体建议沿用 §9.8 命名风格（如图片 `{"width":1920,"height":1080}`，音频 `{"duration_ms":12500}`，视频 `{"width":1920,"height":1080,"duration_ms":45000}`）。

---

## 5. 上传与断点续传流程

### 5.1 单次直传 vs 分片断点续传的分流规则

| 条件                                 | 上传模式                                 | 会话 TTL (`expires_at`) | 单次签名 URL TTL         |
| ------------------------------------ | ---------------------------------------- | ----------------------- | ------------------------ |
| `size <= 5MB`（且未显式指定分片）    | 单次 `PUT`（`multipart_ref = NULL`）     | `15m`                   | `15m`                    |
| `size > 5MB`（或客户端显式要求分片） | COS Multipart（`multipart_ref != NULL`） | `24h`                   | 每片 `15m`（过期可重签） |

- 默认分片大小 `part_size = 5MB`（`5 * 1024 * 1024`）。
- 遵循腾讯云 COS 硬性限制：除最后一片外，每片大小 `1MB ~ 5GB`，总片数 `<= 10000`。若按默认 `5MB` 计算总片数超过 `10000`，服务端自动向上调整 `part_size`（按 `1MB` 向上取整）使总片数合法。
- 允许配置全局单文件上限（默认如 `5GB`，单次 `PUT` 阈值默认 `5MB`）。

### 5.2 完整时序

```text
客户端                             gateway -> core/resource                    腾讯云 COS
  │                                           │                                    │
  │ 1. POST /v1/uploads                       │ ① 校验参数（namespace/sha256/size） │
  │    {namespace, resource_id?, name,        │ ② 查 resource(namespace,vis,sha256)│
  │     mime_type, size, sha256, visibility,  │    · 命中(秒传) → 单事务落 upload   │
  │     meta?, part_size?}                    │      (completed) + resource        │
  │ ─────────────────────────────────────────►│      返回 instant=true + resource  │
  │                                           │ ③ 查已有 resource_id 或未过期       │
  │                                           │    pending upload(namespace,vis,   │
  │                                           │    sha256) → 命中则直接续用原会话！ │
  │                                           │ ④ 新建：                            │
  │                                           │    · 小文件：落 upload + 签 PUT URL │
  │                                           │    · 大文件：调 COS InitiateMultipart│
  │ ◄─────────────────────────────────────────│      落 upload(multipart_ref, 24h) │
  │    {upload, instant, resource?,           │                                    │
  │     put_url?, put_headers?, put_expires?} │                                    │
  │                                           │                                    │
  │ ── [分支 A：小文件单次 PUT] ────────────────────────────────────────────────── │
  │ 2a. HTTP PUT put_url ─────────────────────────────────────────────────────────►│
  │ 3a. POST /v1/uploads/{upload_id}/complete │ 调 COS Head 验存在且 size 一致      │
  │ ─────────────────────────────────────────►│ 单事务：upload→completed + resource│
  │                                           │                                    │
  │ ── [分支 B：大文件分片 + 断点续传] ─────────────────────────────────────────── │
  │ 2b. (续传恢复时) GET /v1/uploads/{id}      │ 调 COS ListParts                   │
  │ ─────────────────────────────────────────►│ 返回 uploaded_parts: [1, 2, ...]   │
  │ 3b. POST /v1/uploads/{id}/parts           │ 校验 pending & 未过期               │
  │     {part_numbers: [3, 4, 5]}             │ 逐片签 COS UploadPart PUT URL(15m) │
  │ ─────────────────────────────────────────►│ (锁定 uploadId+partNumber+Length)  │
  │ 4b. 客户端并发 HTTP PUT part_url ──────────────────────────────────────────────►│
  │ 5b. POST /v1/uploads/{id}/complete        │ ① 调 COS ListParts 拿权威 ETag 列表│
  │     {meta?} (可选补充最终解析出的 meta)    │ ② 校验 1..total_parts 齐全且总大小  │
  │ ─────────────────────────────────────────►│    精确等于 upload.size            │
  │                                           │ ③ 调 COS CompleteMultipartUpload   │
  │                                           │ ④ 单事务：upload→completed +       │
  │ ◄─────────────────────────────────────────│    INSERT resource.resource        │
  │     {resource}                            │                                    │
```

### 5.3 关键边界与幂等保证

1. **事务内不做外部 IO**：`InitiateMultipart`、`Head`、`ListParts`、`CompleteMultipart` 全部在 PG 事务外执行；仅最终的状态流转与写表放入 `persistence` 单仓储事务。
2. **`CompleteUpload` 重试幂等**：若上次已完成（`status == 'completed'`），直接查回对应 `resource` 返回，不重复调 COS。
3. **跨进程崩溃自动续传**：客户端就算崩溃后忘了 `upload_id`，只要用相同的 `(namespace, visibility, sha256, size)` 重新调 `POST /v1/uploads`，服务端会命中 `upload_resume` 索引返回原 `upload_id`（并在需要时顺带返回 `ListParts` 或由客户端调 `GetUpload` 查缺失片），直接从断点继续。
4. **安全删除 COS 对象（后台清理）**：
   - `DeleteResource` 仅将 `resource.deleted_at = now()`，不立即物理删 COS 对象；
   - 后台清理任务删除某个 `object_key` 前，必须确认同 `(visibility, object_key)` 下已**不存在任何 `deleted_at IS NULL` 的 `resource` 记录，也不存在未过期的 `pending` upload**；
   - 过期 `pending` upload：先对分片会话调 `AbortMultipart` 释放 COS 碎片，再置 `aborted`（或归档清理）。

---

## 6. 接口契约（`proto/batonai/resource/v1/resource_service.proto`）

公开接口遵循 `server-design.md §12`（`google.api.http`，小写中划线路径，下划线 JSON 字段名，不用 `:action`）：

| RPC                 | HTTP 路由                               | 核心用途                                                                                          |
| ------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `CreateUpload`      | `POST /v1/uploads`                      | 创建上传会话（支持秒传、同 `resource_id` 幂等、同摘要自动续传；自动决定单次 PUT 或分片模式）      |
| `GetUpload`         | `GET /v1/uploads/{upload_id}`           | 查询上传会话详情；分片模式下同步返回 COS 中已成功上传的 `uploaded_parts`（`part_number`、`size`） |
| `SignUploadParts`   | `POST /v1/uploads/{upload_id}/parts`    | 为指定的 `part_numbers[]`（单次上限如 100 片）批量签发短时效分片 `PUT` 预签名 URL                 |
| `CompleteUpload`    | `POST /v1/uploads/{upload_id}/complete` | 校验 COS 对象/合并分片，原子生成正式 `resource`                                                   |
| `AbortUpload`       | `POST /v1/uploads/{upload_id}/abort`    | 取消上传会话，分片模式下清理 COS 碎片                                                             |
| `GetResource`       | `GET /v1/resources/{resource_id}`       | 读取资源元信息 + 访问链接（私有桶签临时 URL，公开桶返回公网/CDN URL）                             |
| `BatchGetResources` | `POST /v1/resources/batch-get`          | 批量查询资源元信息 + 访问链接（单次上限如 100 条）                                                |
| `DeleteResource`    | `DELETE /v1/resources/{resource_id}`    | 软删除资源（幂等）                                                                                |

仅对 `core` 内部其他模块暴露的 `contract.Service` 方法（不走 HTTP）：

- `Put(ctx context.Context, in PutInput) (Resource, error)`：服务端模块直接写入字节流，跳过 `upload` 会话表，直接算 `sha256` → 命中秒传或 `blob.Put` 进 COS → 写入 `resource.resource`。

---

## 7. 业务状态码（`shared/errs/prefixes.json` 登记 `301`）

登记 `"301": ["server/internal/core/modules/resource/contract"]`：

| Code     | Reason                      | 含义                                                                              |
| -------- | --------------------------- | --------------------------------------------------------------------------------- |
| `301001` | `resource_not_found`        | 资源不存在或已软删                                                                |
| `301002` | `upload_not_found`          | 上传会话不存在                                                                    |
| `301003` | `upload_expired`            | 上传会话已过 `expires_at`                                                         |
| `301004` | `upload_aborted`            | 上传会话已取消                                                                    |
| `301005` | `upload_object_missing`     | `CompleteUpload` 时 COS 中找不到对应对象                                          |
| `301006` | `upload_size_mismatch`      | COS 对象或分片合并总大小与声明的 `size` 不符                                      |
| `301007` | `upload_parts_incomplete`   | 分片未传齐或存在非法分片号                                                        |
| `301008` | `upload_not_multipart`      | 对单次 `PUT` 会话调用了分片签名接口                                               |
| `301009` | `resource_invalid_argument` | 参数不合法（`namespace`/`sha256`/`mime_type`/`size`/`part_size`/`visibility` 等） |

---

## 8. 实施分期

1. **阶段 1（底座 + 迁移工具链）**：
   - 搭建 `server/internal/infra/store`（`pgxpool`）与 `server/cmd/migrate`（`goose`）、`server/sqlc.yaml`、`Makefile` 补齐 server 侧 `sqlc`；
   - 搭建 `server/internal/infra/blob`（契约 + 腾讯云 COS 私有/公开双桶实现，含单传与完整 Multipart 能力）。
2. **阶段 2（Proto + `modules/resource` 核心实现）**：
   - 新增 `proto/batonai/resource/v1/resource_service.proto`，运行 `make gen` 生成 Kitex 与 gateway 转发代码；
   - 登记 `301` 错误码段并跑 `make gen-codes`；
   - 实现 `modules/resource`（`biz/upload`、`biz/resource`、`data/persistence` + 纯内存单测）与 `handler/resource`；
   - 在 `cmd/core` wire 组装并注册 `ResourceService`，在 `gateway/route` 挂载路由。
3. **阶段 3（清理消费者与部署集成）**：
   - 补齐 `consumer/resource`（定时清理过期 `pending` upload 碎片与已软删无引用 COS 对象）；
   - 更新 `deploy/lighthouse/` 与 `deploy/k8s/` 的 PG / COS 环境变量与 migrate 步骤，完成端到端上传（小文件直传、秒传、大文件分片断网续传、私有签名下载、公开直链访问）验收。
