# IM 机器人接入（一期飞书）Daemon 后端架构设计方案

> 日期：2026-11-26
> 状态：设计定稿（一期范围与 6 表结构已确认，待实施 Step 1 → Step 3）
> 范围：Daemon 底层凭据加密扩展（`infra/credential`）、IM 传输与扫码注册底座（`infra/im` + 飞书适配器 / `scripted`）、业务模块（`modules/im`）、SQLite 表设计（`0027_im.sql`）、`modules/agent` 最小事件钩子与 Proto 协议（不含前端实现）
> 参考基线：`docs/architecture.md` §3.2 / §9.3 / §9.8、`docs/daemon-microservices/README.md`、以及 `chovy-multica` 通用渠道引擎（`server/internal/integrations/channel` & `lark`）

---

## 1. 背景、定位与一期边界

BatonAI 需要将本地运行的智能体能力接入外部 IM 系统的机器人（未来支持飞书、Slack、Weixin 等），让用户可以在手机或外部 IM 客户端里直接与本机智能体对话、发送图片/文件并完成权限审批交互。

因为 daemon 运行在用户本机 macOS（仅监听 `127.0.0.1`），**默认没有公网地址**，整体采用 **“主动出站长连接 + 本地游标追平 + 按轮次投递隔离”** 架构。一期聚焦把**飞书机器人 + 绑定智能体（`modules/agent`）**完整打透：

| 维度                 | 一期方案（飞书）                                                                                                                                                                                                                                     | 预留扩展（二期及以后）                                    |
| :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| **接入平台**         | 飞书 / 国际版 Lark（`feishu`）+ 仅 dev 构建的 `scripted` 模拟适配器                                                                                                                                                                                  | Slack（Socket Mode）、Weixin Bot（扫码 + 长轮询）         |
| **接入方式**         | **双模式并存**：① **飞书扫码一键创建 `PersonalAgent`**（RFC 8628 Device Flow，免开发者后台配置，自动识别国内版/国际版）；② **手动填写企业自建应用 `App ID` + `App Secret`**；两种方式落库形态完全一致                                                | 各平台按需提供扫码或 OAuth / Token 配置                   |
| **底层连接方式**     | 飞书官方 Go SDK `github.com/larksuite/oapi-sdk-go/v3`：下行长连接（`larkws.Client`）+ 上行 OpenAPI（`lark.Client`）+ 轻量级 RFC 8628 `PersonalAgent` 注册客户端；**无需公网域名，无需安装飞书桌面端或 `lark cli`**                                   | 各平台独立实现 `infra/im/imimpl/adapter/<platform>`       |
| **绑定业务对象**     | 绑定到 **`modules/agent`**（一个智能体同平台最多启用一个 IM Bot，直接继承智能体的人设、技能、记忆、`permission_mode`、Provider 与模型配置）                                                                                                          | 后续按需扩展支持 `modules/agentconversation`              |
| **上下文隔离与路由** | 借鉴 `chovy-multica` `larkSessionRouting`：单聊（`p2p`）与普通群聊（`group`）按 `chat_id` 复用会话；群内飞书话题（有 `thread_id`）按 `chat_id:thread_id` 隔离独立会话；支持 `/new` 切换新会话                                                        | 按平台特性扩展（如 Slack `channel:thread_ts`）            |
| **准入与安全**       | **不做白名单/配对码限制**：任何人单聊、任何群里触发（默认仅 `@本机器人`）都可直接对话；工具执行安全边界由绑定智能体自身的 `permission_mode` 守门；卡片按钮回调校验 `chat_id` 匹配防跨群伪造                                                          | 如后续有企业/团队诉求再按需增加访问策略                   |
| **忙碌时新消息**     | `modules/im` 维护按绑定隔离的持久化 FIFO 入站待发队列（`im_pending_message`），当前轮结束后自动依次发送；支持 `/stop` 中断当前轮                                                                                                                     | 可选短时间防抖合并或 `Steer` 插话                         |
| **回复与交互形态**   | 按 `turn_id` 独立跟踪投递（`im_turn_delivery`），飞书 Schema 2.0 Markdown 卡片（必设 `update_multi: true`）+ 节流 `PATCH` 更新，群聊支持回复原话题与原生 `<at id=ou_x></at>`；`interaction.requested` 渲染交互按钮卡片并支持飞书与桌面端双向终态同步 | 升级飞书 CardKit 流式卡片 API；无按钮平台降级文本编号回复 |

---

## 2. 词汇表、错误码与实时推送约定（对齐 `docs/architecture.md` §9.8 / §3.2）

### 2.1 核心词与状态枚举

- **避重说明**：`provider` 已专指 Claude / Codex / Antigravity，`channel` 在 Slack 中特指频道，均不复用。
- **对象名**：
  - `im_bot`：一个 IM 机器人接入实例配置（绑定一个 `agent_id`）。
  - `im_binding`：外部聊天窗口/群/话题与 BatonAI 内部 `agent_session` 的路由映射及出站事件游标。
  - `im_inbound_dedup`：入站外部消息的两阶段认领幂等去重表。
  - `im_pending_message`：目标会话忙碌时的入站 FIFO 待发队列表（外部 IM → 智能体）。
  - `im_turn_delivery`：按 `turn_id` 隔离的 IM 触发来源（消息/话题/发起人）与出站回复卡片状态表。
  - `im_interaction_msg`：审批/提问交互与飞书按钮卡片消息 ID 的映射表（用于跨端双向终态同步）。
- **状态与分类枚举**（一律小写下划线）：
  - `platform`：`feishu`、`scripted`（后续扩展 `slack`、`weixin`）。
  - `feishu_region`：`feishu`（国内 `open.feishu.cn` / `accounts.feishu.cn`）、`lark`（国际 `open.larksuite.com` / `accounts.larksuite.com`）。
  - `im_bot.runtime_status`（运行态，仅内存投影并通过 WS 推送，不落库）：`stopped`、`connecting`、`connected`、`reconnecting`、`failed`。
  - `im_registration.status`（扫码注册会话运行态，仅内存维护，不落库）：`pending`、`completed`、`expired`、`denied`、`failed`。
  - `chat_type`：`p2p`、`group`（对齐飞书原生字段与 `chovy-multica`）。
  - `group_trigger_mode`：`mention_only`、`all`。
  - `im_turn_delivery.phase`：`pending`、`streaming`、`settled`。

### 2.2 业务状态码前缀注册（`shared/errs/prefixes.json`）

当前已用到 `211`（`modules/github/contract`），新增两个连续前缀：

| 前缀      | 归属目录                              | 规划状态码                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| :-------- | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`212`** | `daemon/internal/infra/im`            | `212001 im_platform_unsupported`<br>`212002 im_bot_not_running`<br>`212003 im_credentials_invalid`（AppID/AppSecret 鉴权失败或应用未启用机器人）<br>`212004 im_connection_failed`<br>`212005 im_rate_limited`（第三方平台限流 429）<br>`212006 im_send_failed`<br>`212007 im_media_download_failed`<br>`212008 im_media_upload_failed`<br>`212009 im_message_too_large`<br>`212010 im_registration_upstream_failed`（扫码注册上游接口错误）                                                                   |
| **`213`** | `daemon/internal/modules/im/contract` | `213001 im_bot_not_found`<br>`213002 im_bot_agent_conflict`（同一智能体同一平台已存在启用的 Bot）<br>`213003 im_bot_app_conflict`（同一平台同一 `app_id` 已被其他启用的 Bot 占用）<br>`213004 im_invalid_bot_config`（凭据缺失、区域非法或 `default_cwd` 非有效目录）<br>`213005 im_binding_not_found`<br>`213006 im_agent_unavailable`（绑定的智能体不存在或已归档）<br>`213007 im_registration_not_found`<br>`213008 im_registration_in_progress`<br>`213009 im_queue_full`<br>`213010 im_action_forbidden` |

### 2.3 实时推送主题与事件名（`infra/stream`）

所有 IM 管理端实时变更统一走单一主题 `im`：

| Topic | Push Type               | 载荷说明                                                                                  |
| :---- | :---------------------- | :---------------------------------------------------------------------------------------- |
| `im`  | `im_bot.updated`        | 脱敏后的 `IMBot` 配置摘要变更（创建、修改、扫码完成建 Bot、启停、回填 `bot_external_id`） |
| `im`  | `im_bot.deleted`        | `{bot_id}`                                                                                |
| `im`  | `im_bot.status_updated` | `{bot_id, status, last_error, connected_at, updated_at}`（长连接运行态实时投影）          |
| `im`  | `im_binding.updated`    | `{bot_id, binding}`（新建/归档会话绑定）                                                  |

---

## 3. 底层数据库表设计（SQLite DDL）

遵循 `GO-SQL-OWNER`（所有 `im_*` 表严格归属 `modules/im`，仅在 `daemon/internal/modules/im/internal/data/persistence/queries.sql` 中读写）和 `GO-MIGRATE`（集中放 `daemon/internal/infra/store/migrations/`、跨模块不建外键）。

当前最新迁移为 `0026_issue.sql`，新增 `0027_im.sql`（**6 张表**，时间字段均为毫秒级 Unix 时间戳）：

```sql
-- 0027_im.sql (owner: modules/im)

-- 1. 机器人配置表（对应 chovy-multica 的 channel_installation）
CREATE TABLE im_bot (
  id                 TEXT PRIMARY KEY,
  -- 绑定的智能体 ID（对应 modules/agent 的 agent.id，无跨模块外键；permission_mode 直接继承智能体）
  agent_id           TEXT NOT NULL,
  platform           TEXT NOT NULL CHECK (platform IN ('feishu', 'scripted')),
  name               TEXT NOT NULL,
  enabled            INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  -- 同一平台用于冲突检测的公开标识（飞书为 app_id；未填写时为空）
  app_key            TEXT NOT NULL DEFAULT '',
  -- 连通性校验后缓存的机器人外部身份（飞书为 bot_open_id，用于群聊判断 @本机器人）
  bot_external_id    TEXT NOT NULL DEFAULT '',
  -- AES-256-GCM 密文（infra/credential.Seal 产出，JSON 明文含 app_id/app_secret/region；前端脱敏摘要读取时动态生成）
  credentials_enc    BLOB NOT NULL,
  default_cwd        TEXT NOT NULL DEFAULT '',
  group_trigger_mode TEXT NOT NULL DEFAULT 'mention_only'
    CHECK (group_trigger_mode IN ('mention_only', 'all')),
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
CREATE UNIQUE INDEX im_bot_enabled_agent_platform
  ON im_bot (agent_id, platform)
  WHERE enabled = 1;
CREATE UNIQUE INDEX im_bot_enabled_app_key
  ON im_bot (platform, app_key)
  WHERE enabled = 1 AND app_key <> '';
CREATE INDEX im_bot_agent ON im_bot (agent_id);

-- 2. 外部聊天/群/话题 ↔ BatonAI 会话绑定与出站游标表（融合 chovy-multica channel_chat_session_binding + larkSessionRouting）
CREATE TABLE im_binding (
  id            TEXT PRIMARY KEY,
  bot_id        TEXT NOT NULL REFERENCES im_bot(id) ON DELETE CASCADE,
  chat_type     TEXT NOT NULL CHECK (chat_type IN ('p2p', 'group')),
  -- 会话隔离键：单聊和普通群聊 = chat_id；群内飞书话题 = chat_id || ':' || thread_id
  binding_key   TEXT NOT NULL,
  -- 真实外部聊天/群 ID（出站发消息直接使用）
  chat_id       TEXT NOT NULL,
  -- 对应的 BatonAI 内部会话 ID（modules/agent 的 agent_session.id，无跨模块外键，删 Bot 不删历史会话）
  session_id    TEXT NOT NULL,
  -- 已成功投递到 IM 的最新 session event seq（断网/重启游标追平核心字段）
  delivered_seq INTEGER NOT NULL DEFAULT 0,
  -- NULL 表示当前活跃绑定；/new 或桌面端重置时写入归档时间，再新建下一代绑定
  archived_at   INTEGER,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE UNIQUE INDEX im_binding_active_route
  ON im_binding (bot_id, binding_key)
  WHERE archived_at IS NULL;
CREATE UNIQUE INDEX im_binding_session ON im_binding (session_id);

-- 3. 入站消息两阶段幂等去重表（吸收 chovy-multica channel_inbound_message_dedup）
CREATE TABLE im_inbound_dedup (
  bot_id              TEXT NOT NULL REFERENCES im_bot(id) ON DELETE CASCADE,
  -- 按平台消息 ID 去重（比 event_id 更稳，同一消息重推不同 event 也不重复处理）
  external_message_id TEXT NOT NULL,
  -- 两阶段认领令牌：防止并发双跑，且支持处理中途崩溃超时后被接管重试
  claim_token         TEXT NOT NULL,
  received_at         INTEGER NOT NULL,
  -- NULL 表示处理中；非 NULL 表示已与业务落库同事务原子标记完成
  processed_at        INTEGER,
  PRIMARY KEY (bot_id, external_message_id)
);
CREATE INDEX im_inbound_dedup_received ON im_inbound_dedup (received_at);

-- 4. 会话忙碌时的入站 FIFO 待发队列表（外部 IM → 智能体方向）
CREATE TABLE im_pending_message (
  id           TEXT PRIMARY KEY,
  binding_id   TEXT NOT NULL REFERENCES im_binding(id) ON DELETE CASCADE,
  -- 序列化后的 {text, files, sender_external_id, reply_to_message_id, thread_id}
  payload_json TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);
CREATE INDEX im_pending_message_binding ON im_pending_message (binding_id, created_at, id);

-- 5. 按轮次的 IM 触发来源与出站卡片状态表（融合 chovy-multica channel_task_delivery + channel_reply_delivery）
CREATE TABLE im_turn_delivery (
  -- 对应 agentrun.turn.id（无跨模块外键）；存在记录 = IM 触发的轮次，桌面端追问无记录不会误回刷飞书群
  turn_id            TEXT PRIMARY KEY,
  binding_id         TEXT NOT NULL REFERENCES im_binding(id) ON DELETE CASCADE,
  -- 触发本轮的原飞书 message_id（群聊回复定位 / 挂表情目标）
  trigger_message_id TEXT NOT NULL DEFAULT '',
  -- 触发本轮的飞书 thread_id（非空时回复进对应话题）
  trigger_thread_id  TEXT NOT NULL DEFAULT '',
  -- 触发本轮的发送者 open_id（群聊出站渲染原生 <at id=ou_x></at>）
  trigger_sender_id  TEXT NOT NULL DEFAULT '',
  -- 本轮正在节流 PATCH 的飞书回复卡片 message_id（按轮次隔离，杜绝多轮串卡片）
  reply_message_ref  TEXT NOT NULL DEFAULT '',
  -- pending → streaming → settled（settled 后终态锁定，不再发送或覆盖编辑）
  phase              TEXT NOT NULL DEFAULT 'pending'
    CHECK (phase IN ('pending', 'streaming', 'settled')),
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
CREATE INDEX im_turn_delivery_binding ON im_turn_delivery (binding_id, created_at);

-- 6. 审批/提问交互卡片映射表（支持飞书与桌面端双向终态同步）
CREATE TABLE im_interaction_msg (
  interaction_id       TEXT PRIMARY KEY,
  binding_id           TEXT NOT NULL REFERENCES im_binding(id) ON DELETE CASCADE,
  external_message_ref TEXT NOT NULL,
  -- NULL 表示按钮活跃；非 NULL 表示已随 interaction.resolved 移除按钮并定稿
  resolved_at          INTEGER,
  created_at           INTEGER NOT NULL
);
CREATE INDEX im_interaction_msg_binding
  ON im_interaction_msg (binding_id)
  WHERE resolved_at IS NULL;
```

---

## 4. 基础设施层设计（`infra/credential` 与 `infra/im`）

### 4.1 `infra/credential` 补齐本地静态加密能力

当前 [credential.go](file:///Users/zhengweibin/Desktop/new-multica/.claude/worktrees/im-integration/daemon/internal/infra/credential/credential.go) 仅有 `Sign` / `Verify`（基于 `dataDir/credential.key` `0600` 的 HMAC-SHA256）。在保持现有签名行为零破坏的前提下，新增对称认证加密契约（AES-256-GCM）：

```go
type Sealer interface {
    // 使用独立派生密钥（HKDF-SHA256）对明文做 AES-256-GCM 加密，返回 version || nonce || ciphertext || tag。
    Seal(purpose string, plaintext []byte) ([]byte, error)
    // 验签并解密；purpose 必须与 Seal 时一致（作为 AAD 绑定，防跨用途密文替换）。
    Open(purpose string, ciphertext []byte) ([]byte, error)
}
```

- **密钥隔离**：使用 `HKDF-SHA256(ikm=credential.key, info="batonai-credential-seal-v1")` 派生加密子密钥，与 HMAC 签名密钥域分离；`purpose`（如 `"im_bot:" + botID`）作为 GCM Additional Authenticated Data（AAD），防止一条 Bot 记录的密文被复制到另一条记录。
- **凭据脱敏规则**：Connect RPC 永远不返回明文 secret；前端所需的脱敏摘要（如 `{"region":"feishu","app_id":"cli_a1***9f","has_secret":true}`）在读取时动态生成；更新 Bot 配置时若客户端未传新 `app_secret`，`modules/im` 沿用已有密文。日志严禁打印任何凭据或解密后的配置结构体。

### 4.2 `infra/im` 传输底座契约（状态码前缀 `212`）

`daemon/internal/infra/im/` 保持完全中性，零业务概念（不知道 `agent`、`session`、`binding`）。严格遵循 `docs/architecture.md` **§9.3.6（sink 按执行区分，不是全局唯一的）** 与 **§9.3.8（只有 `infra` 允许 `Runner`）**：

```go
package im

type Platform string

const (
    PlatformFeishu   Platform = "feishu"
    PlatformScripted Platform = "scripted"
)

type RuntimeStatus string

const (
    StatusStopped      RuntimeStatus = "stopped"
    StatusConnecting   RuntimeStatus = "connecting"
    StatusConnected    RuntimeStatus = "connected"
    StatusReconnecting RuntimeStatus = "reconnecting"
    StatusFailed       RuntimeStatus = "failed"
)

type ChatType string

const (
    ChatTypeP2P   ChatType = "p2p"
    ChatTypeGroup ChatType = "group"
)

type Capabilities struct {
    SupportsQRRegister  bool  // 是否支持扫码一键创建 Bot（飞书 PersonalAgent 为 true）
    SupportsThread      bool
    SupportsEdit        bool
    SupportsInteractive bool
    SupportsReaction    bool
    MaxMessageChars     int   // 飞书卡片 Markdown 单段安全阈值（如 8000 字符）
    EditMinIntervalMS   int64 // 飞书卡片更新节流间隔（默认 1000ms）
}

// BotSink 由调用方在 StartBot / ReloadBot 时按 botID 单独传入（§9.3.6）。
// 回调在 infra 协程上同步调用；调用方必须快速完成（Claim 去重 + 入 asyncjobqueue），不得阻塞超过飞书 3s ACK 预算。
type BotSink interface {
    OnStatus(ctx context.Context, status BotStatus)
    OnInboundMessage(ctx context.Context, msg InboundMessage) error
    OnInboundAction(ctx context.Context, action InboundAction) (ActionAck, error)
}

// RegistrationSink 由调用方在 BeginRegistration 时按 registrationID 单独传入，接收扫码终态（成功拿到凭据或失败/过期）。
type RegistrationSink interface {
    OnCompleted(ctx context.Context, res RegistrationResult)
    OnFailed(ctx context.Context, reason string, err error)
}

// Runtime 由 imimpl.Manager 实现。所有出站与探测方法必须断言 !store.InWriteTx(ctx)。
type Runtime interface {
    Platforms() []PlatformInfo
    Capabilities(platform Platform) (Capabilities, bool)

    // 扫码一键创建 Bot（飞书 PersonalAgent RFC 8628 Device Flow）。
    // 后台轮询协程由 Manager 统一托管，支持取消与 daemon 优雅退出清理。
    BeginRegistration(ctx context.Context, req BeginRegistrationRequest, sink RegistrationSink) (RegistrationTicket, error)
    CancelRegistration(registrationID string)

    // 注册/热启停单个 Bot 连接。若在 lifecycle.Running 启动前调用，仅登记目标态，待 Running 后异步建连。
    StartBot(ctx context.Context, cfg BotConfig, sink BotSink) error
    ReloadBot(ctx context.Context, cfg BotConfig, sink BotSink) error
    StopBot(ctx context.Context, botID string) error
    TestBot(ctx context.Context, cfg BotConfig) (ProbeResult, error)
    Status(botID string) BotStatus

    // 出站通信能力（由 modules/im 经 asyncjobqueue 异步调用）
    SendMessage(ctx context.Context, botID string, msg OutboundMessage) (MessageReceipt, error)
    EditMessage(ctx context.Context, botID string, edit OutboundEdit) error
    AddReaction(ctx context.Context, botID string, messageRef, emoji string) error
    DownloadMedia(ctx context.Context, botID string, media MediaRef) (MediaStream, error)
    UploadMedia(ctx context.Context, botID string, req UploadMediaRequest) (string, error)
}
```

关键数据类型说明：

- `BotConfig`：`BotID`、`Platform`、`CredentialsJSON`（已解密，仅内存持有）、`BotExternalID`（可选缓存）。
- `InboundMessage`：`ExternalEventID`、`ExternalMessageID`、`ChatType`（`p2p` / `group`）、`ChatID`、`ThreadID`（飞书话题 ID，普通消息为空）、`RootMessageID`、`ParentMessageID`、`SenderID`、`SenderName`、`Text`（展平后的纯文本）、`MentionedBot`、`Media []MediaRef`、`ReceivedAt`。
- `InboundAction`：`ExternalEventID`、`InteractionID`、`ActionValue`（如 `allow` / `deny` / 选项索引）、`ChatID`、`MessageRef`、`SenderID`、`SenderName`。
- `ActionAck`：给飞书 `card.action.trigger` 在 3 秒内即时返回的卡片回执（Toast 提示 + 更新后的卡片视图模型）。
- `OutboundMessage` / `OutboundEdit`：支持 `MarkdownCard`（流式正文卡片）、`InteractionCard`（带按钮的审批/提问卡片）、`PlainText`（系统提示）、`ReplyToMessageRef`、`InThread`（是否回复到话题内）、`MentionSenderID`（群聊回复时在正文中构造原生 `<at id=...>`）。

### 4.3 `imimpl/manager.go` 生命周期与防竞态设计

`imimpl.Manager` 实现 `lifecycle.Runner` + `lifecycle.Stopper`（**不实现阻塞网络 IO 的 `Starter`**）：

1. **零阻塞启动**：
   - 在 `Starting` 阶段，`modules/im` 的 `Starter` 从 SQLite 读取所有 `enabled = 1` 的 Bot，逐个调用 `runtime.StartBot(ctx, cfg, sink)`。
   - 此时 `Manager` 尚未进入 `Running`，仅将 `(cfg, sink)` 登记到内存表 `desired[botID]`，**立即返回 nil**，不发起任何外网连接，确保即使断网或飞书故障也绝不阻塞 daemon ready 预算。
   - 待 `httpserver` 就绪后，`lifecycle` 启动 `imimpl.Manager.Running(runCtx)`，`Manager` 用 `safego` 并发拉起所有 `desired` 中的 Bot 连接，并阻塞等待 `runCtx.Done()`。
2. **热重载串行化（防飞书同 `AppID` 抢消息）**：
   - 飞书对同一 `AppID` 的多条长连接采用集群负载分发而非广播。
   - `Manager` 为每个 `botID` 维护独立锁与 `cancel + done` 通道。调用 `ReloadBot` 或 `StopBot` 时，**先 `cancel()` 旧连接并等待其退出（带超时保护），确认旧 WS 已关闭后，再启动新连接**。
3. **扫码注册协程托管**：
   - `BeginRegistration` 创建的轮询协程受独立 `cancel` 和 `Manager` 的 `runCtx` 共同约束，过期（默认 10 分钟或上游 `expires_in`）、完成、取消或 daemon 退出时立即回收。
4. **优雅退出**：
   - `lifecycle.Run` 逆序停止时，`infra/im` 作为启动清单末尾的 `Runner` 最先收到停止信号：取消所有 Bot 连接与扫码轮询协程、停止接收新入站事件，并在停止预算内等待已发出的短出站请求结束，随后释放所有 `BotSink` / `RegistrationSink` 引用。

### 4.4 飞书适配器：`imimpl/adapter/feishu/`

引入飞书官方 Go SDK **`github.com/larksuite/oapi-sdk-go/v3`**（严格封装在 `daemon/internal/infra/im/imimpl/adapter/feishu/` 内，零 SDK 类型外泄），并配套轻量级 `registration.go` 实现扫码一键创建：

1. **双模式接入**：
   - **模式 A：扫码一键创建 `PersonalAgent`（参考 `chovy-multica` `registration.go`）**：
     - 实现 RFC 8628 Device Flow：`POST https://accounts.feishu.cn/oauth/v1/app/registration`（国际版 `https://accounts.larksuite.com`），`action=begin` 时携带 `archetype=PersonalAgent`、`auth_method=client_secret`、`request_user_info=open_id`，返回 `device_code`、`verification_uri_complete`（二维码内容）、`interval` 与 `expires_in`；
     - 后台按 `interval`（默认 5s，遇 `slow_down` 递增 +5s）执行 `action=poll`；若响应携带 `user_info.tenant_brand = "lark"` 或 `"feishu"` 与初始域名相反，自动切换对端域名继续轮询；
     - 授权成功后拿到 `client_id`（`app_id`）、`client_secret`（`app_secret`）与最终 `region`，再调 `GET /open-apis/bot/v3/info` 拿到 `bot_open_id` 与默认机器人名称，通过 `RegistrationSink.OnCompleted` 交由 `modules/im` 统一加密落库 `im_bot`。
   - **模式 B：手动填写企业自建应用 `App ID` + `App Secret`**：
     - 创建前调用 `TestBot`（底层走 `GET /open-apis/bot/v3/info`）验证凭据并探测 `bot_open_id` 与机器人名称；确认后直接加密落库 `im_bot`。
2. **双通道组装（长连接 + OpenAPI）**：
   - **上行 OpenAPI**：`lark.NewClient(appID, appSecret, lark.WithOpenBaseUrl(baseURL))`，由 SDK 自动维护 `tenant_access_token` 缓存与续期。
   - **下行长连接**：`larkws.NewClient(appID, appSecret, larkws.WithEventHandler(dispatcher), larkws.WithDomain(domain), larkws.WithLogger(statusLogger))`，在 `safego` 托管的协程中运行 `wsClient.Start(botCtx)`。
   - **区域切换**：支持 `region = "feishu"`（`lark.FeishuBaseUrl`）与 `region = "lark"`（`lark.LarkBaseUrl`）。
3. **启动前预检（Fail-Fast）与休眠恢复**：
   - 拉起 WS 之前先调 `GET /open-apis/bot/v3/info`：凭据无效或未启用机器人 → 上报 `StatusFailed(ErrCredentialsInvalid)` 并停止无意义重试；成功 → 拿到最新 `bot_open_id` 回传给 `modules/im` 缓存落库。
   - 注入自定义 `Logger` 适配层监听 SDK 建连/重连事件，映射为 `StatusConnecting` / `StatusConnected` / `StatusReconnecting` / `StatusFailed` 实时调用 `sink.OnStatus`。
   - 针对 macOS 合盖休眠唤醒导致 TCP 半开的问题：外层起轻量级单调时钟与墙钟跳变检测 + 定期轻探活，检测到休眠唤醒后主动重建 `wsClient`。
4. **入站事件处理（满足 3 秒硬性 ACK 约束）**：
   - **`OnP2MessageReceiveV1`**：
     - 过滤 `sender_type == "app"` 或发送者等于 `bot_open_id` 的消息，杜绝自触发死循环；
     - 保留飞书原生 `chat_type`（`p2p` / `group`）、`chat_id`、`message_id`、`thread_id`、`parent_id`、`root_id`；
     - 解析 `message_type`：
       - `text`：反序列化 `{"text": "..."}`，根据 `mentions` 数组精确判断 `MentionedBot`（对比 `mention.Id.OpenId == botOpenID`），剥离正文中的 `@_user_N` 占位符；
       - `post`：递归提取富文本段落文字与内嵌 `image_key`；
       - `image` / `file`：提取 `image_key` / `file_key` + `file_name` 封装为 `MediaRef`（不阻塞 WS 回调下载，交给 `modules/im` 异步下载）；
     - 调用 `sink.OnInboundMessage(ctx, msg)`：只做两阶段去重 Claim + `asyncjobqueue` 入队，几十毫秒内返回 `nil` 让 SDK 立刻回 `code=200` ACK。
   - **`OnP2CardActionTrigger`**：
     - 解析按钮携带的 `value`（`interaction_id`、`decision` / `answer`）、`open_chat_id` 与触发者 `open_id`；
     - 调用 `sink.OnInboundAction(ctx, action)`：同步校验 `chat_id` 匹配与交互仍处于 `pending`，异步入队执行 `AnswerInteraction`，并在 3 秒内直接返回 `callback.CardActionTriggerResponse`（带 Toast 与“处理中/已提交”卡片态）。
5. **出站卡片、原生 `@` 与媒体**：
   - **Markdown 卡片（Schema 2.0）**：构建带 `markdown` 组件的飞书 Interactive Card（支持代码块、表格、列表与状态脚注），**必须声明 `config.update_multi = true`**（否则飞书侧对后续 `PATCH` 静默忽略）。运行中按 `EditMinIntervalMS`（1000ms）节流调用 `PATCH /open-apis/im/v1/messages/:message_id` 就地刷新；单张卡片超出 `MaxMessageChars`（8000 字符）时将当前卡片定稿，新发续写卡片并更新 `im_turn_delivery.reply_message_ref`。
   - **群聊回复与原生 `@`**：群聊回复时，若 `trigger_thread_id != ""` 或需要引用原消息，走飞书回复接口（`reply_in_thread = trigger_thread_id != ""`），并在卡片 Markdown 开头使用入站保存的 `trigger_sender_id` 拼接飞书原生 `<at id=ou_x></at> `（文本消息用 `<at user_id="ou_x"></at> `）。
   - **审批/提问卡片**：将 `interaction.requested` 渲染为带操作摘要（工具名、命令/文件预览）和按钮（批准 / 拒绝 或 提问选项按钮）的交互卡片（同样带 `update_multi: true`）；`interaction.resolved` 时 `PATCH` 该卡片移除全部按钮并展示终态（如“已通过 · 来自桌面端” / “已拒绝 · 来自飞书”）。
   - **即时反馈与媒体**：入站受理后异步调用 `POST /open-apis/im/v1/messages/:message_id/reactions` 挂表情；附件走 `GET /open-apis/im/v1/messages/:message_id/resources/:file_key?type=image|file` 写入 `infra/filestore` 并受大小上限保护。

### 4.5 离线测试适配器：`imimpl/adapter/scripted/`

参考 `agentrunimpl/scripted`，加 `//go:build dev` 构建标签，仅供自动化集成测试和 `batonlab` 使用：

- 支持模拟扫码 `PersonalAgent` 注册（成功 / 超时 / 拒绝 / 切换区域）、飞书私聊、普通群 `@bot`、群话题隔离、重复消息投递、崩溃后超时重领、图片附件、卡片按钮回调、限流 429、断线重连和凭据错误；
- 全链路集成测试无需任何真实飞书账号和外网即可在 CI 稳定运行。

---

## 5. 业务模块 `modules/im` 分层与核心流程

### 5.1 模块边界、DAG 依赖与下游最小改动

```text
daemon/internal/modules/im/
├── contract/                  # 对外契约：BotService、RegistrationService、BindingService、213 错误码、WS 常量
├── module.go                  # 自组装：New(Deps) 返回 contract、ConnectRoutes、Lifecycle Starter
└── internal/
    ├── service/               # Connect RPC Handler：IMService（DTO 转换、参数校验、reply.Of 封包）
    ├── biz/                   # 纯内存业务对象 + 同名 *_test.go（零 SQL、零 proto、零跨模块 contract import）
    │   ├── bot/               # Bot CRUD、扫码注册编排、同智能体/同 AppID 唯一校验、凭据加解密脱敏、运行态投影
    │   └── bridge/            # 两阶段去重、群触发过滤、larkSessionRouting、内置指令、FIFO 待发队列、按轮出站追平、审批卡片同步
    └── data/
        ├── persistence/       # queries.sql + sqlc 生成代码 + Repo 实现（仅访问 im_* 表）
        ├── transport/         # 适配 infra/im（实现 biz 定义的 IMTransport 接口）
        ├── downstream/        # ACL：单向依赖 modules/agent/contract（满足 GO-LAYER-04）
        └── storage/           # 适配 infra/filestore（媒体下载落地与引用管理）
```

**DAG 方向**：`modules/im` → `modules/agent/contract`（单向，无环）。

**`modules/agent` 只需补 1 处最小改动**：

- 在 `modules/agent/contract/session.go` 增加只读后置事件监听注册能力（或在 `agent.Module` 暴露 `OnSessionEvents(func(ctx context.Context, key contract.SessionKey, lastSeq int64))`）。
- 在 [events.go](file:///Users/zhengweibin/Desktop/new-multica/.claude/worktrees/im-integration/daemon/internal/modules/agent/internal/biz/session/events.go#L77-L82) 现有的 `AfterCommit` 回调里（已通过 `store.WithoutTx` 脱离写事务），除推送 `stream.Hub` 外，同步通知已注册的监听器 `(key, lastSeq)`。监听器内只做极轻量的 `asyncjobqueue.Enqueue`，绝不做网络或数据库阻塞操作。

### 5.2 `biz/bot`（机器人配置、扫码注册与凭据管理）

- **手动创建 / 更新（自建应用）**：
  1. 校验 `agent_id` 对应的智能体存在且未归档（经 `downstream` 调 `agent.DefinitionService.GetAgent`）；
  2. 校验 `default_cwd`（若非空）为合法本机目录且不在 daemon 私有数据目录内；
  3. 启用时校验同 `(agent_id, platform)` 无其他启用 Bot（违背返回 `213002 im_bot_agent_conflict`）且同 `(platform, app_key)` 无其他启用 Bot（违背返回 `213003 im_bot_app_conflict`）；
  4. 凭据经 `credential.Seal("im_bot:"+botID, rawJSON)` 加密写入 `credentials_enc`（前端所需的脱敏摘要读取时动态生成）；更新时若新请求未填 `app_secret`，解密旧密文合并后重加密；
  5. 事务提交后经 `AfterCommit`（`store.WithoutTx`）发布 `im_bot.updated` 并调用 `transport.StartBot` / `ReloadBot` / `StopBot`。
- **扫码一键接入（飞书 `PersonalAgent`）**：
  1. `BeginBotRegistration` 先校验 `agent_id` 存在未归档、确认该 `(agent_id, platform)` 可创建/覆盖，并在内存中记录待完成的注册会话（`status = pending`），调用 `transport.BeginRegistration` 返回二维码 URL；
  2. 用户在飞书扫码完成授权后，`RegistrationSink.OnCompleted` 异步入队到 `biz/bot`：自动将 `app_id` / `app_secret` / `region` 加密落库到 `im_bot`（默认 `enabled = 1`），记录 `bot_external_id`，推送 `im_bot.updated` 并调用 `transport.StartBot` 立即建立长连接；
  3. 前端可通过 `GetBotRegistration` 轮询或直接监听 `im_bot.updated` 收到完成状态。
- **删除**：先 `StopBot` 断开长连接，再删库记录（外键级联清理 `im_binding`、`im_inbound_dedup`、`im_pending_message`、`im_turn_delivery`、`im_interaction_msg`），**不删除**已产生的 `modules/agent` 历史会话（用户仍可在桌面端查看历史对话）。
- **运行态投影**：`BotSink.OnStatus` 更新内存状态表并发布 `im_bot.status_updated`；若回调携带新探测到的 `bot_external_id` 且与库内不同，异步入队回写 `im_bot`。

### 5.3 `biz/bridge`（核心对话桥接与一致性）

#### ① 入站链路（两阶段幂等 + 3 秒内 ACK + 串行执行）

```text
飞书 WS 帧 (OnP2MessageReceiveV1)
  │
  ├─ 1. 阶段 1 Claim（写事务，im_inbound_dedup）：
  │     • INSERT (bot_id, external_message_id, claim_token=UUID, received_at=now, processed_at=NULL)
  │     • 已存在且 processed_at IS NOT NULL → 重复消息，直接返回 nil (ACK)
  │     • 已存在且 processed_at IS NULL：
  │         - 未超过认领超时（30s）→ 另一协程处理中，直接返回 nil
  │         - 已超时（原处理者崩溃）→ CAS 抢占更新 claim_token 与 received_at，接管继续
  │
  ├─ 2. 投递到 infra/asyncjobqueue，key = "im-in:" + botID + ":" + bindingKey
  │     └─ 立即返回 nil，SDK 在 <50ms 内回飞书 ACK 200
  │
  └─ 3. asyncjobqueue 异步串行消费：
        ├─ 群触发过滤：chat_type == 'group' && group_trigger_mode == 'mention_only' && !MentionedBot
        │    └─ 静默丢弃，Mark(processed_at=now) 后结束
        ├─ 校验绑定智能体仍未归档（已归档则回复明确提示并 Mark）
        ├─ 若带图片/文件：调 DownloadMedia 经 infra/filestore.Put 落地并 Retain
        ├─ 解析内置斜杠指令（基于未拼接上下文的原始 CommandText）：
        │    • /new    → 归档当前活跃 im_binding（archived_at=now），回复“已开启新会话”并 Mark
        │    • /stop   → 调 agent.SessionService.Interrupt 中断当前轮，清空该绑定的 im_pending_message 并 Mark
        │    • /status → 回复当前绑定智能体、会话 ID、运行状态与排队数并 Mark
        ├─ 计算会话隔离键 binding_key（larkSessionRouting）：
        │    • 单聊 (p2p) 或普通群聊 (group 且 thread_id == "")：binding_key = chat_id
        │    • 群内飞书话题 (group 且 thread_id != "")       ：binding_key = chat_id + ":" + thread_id
        ├─ 查找或懒创建活跃 im_binding：
        │    • 无活跃 binding → 调 agent.SessionService.CreateSession(agentID, bot.default_cwd)
        │      （直接继承智能体自身的 permission_mode），落库 im_binding
        ├─ 挂入站表情 Reaction（异步 best-effort，失败仅记日志）
        ├─ 驱动智能体执行（若群聊可为文本附轻量发送者标识）：
        │    • 调用 agent.SessionService.Send(key, input)
        │      - 成功拿到 turn_id → 同事务写入 im_turn_delivery(turn_id, binding_id, trigger_*) + Mark(im_inbound_dedup)
        │      - 返回 ErrSessionBusy → 同事务写入 im_pending_message（上限 20 条，超限回复排队已满）+ Mark(im_inbound_dedup)
        └─ 若遇瞬时故障导致未落定：执行 Release（DELETE im_inbound_dedup WHERE claim_token=?），允许飞书重推立即重试
```

#### ② 出站追平链路（游标驱动 + 按轮次隔离 + 零事务内网络 IO）

不依赖易失的 `infra/stream` 内存广播，而是用 **SQLite 持久化事件表 + `im_binding.delivered_seq` 游标 + `im_turn_delivery`** 保证断网重连和 daemon 重启后零丢消息、多轮不串卡片、桌面端追问不误刷飞书群：

```text
agentrun 落库新事件 → modules/agent 提交后 AfterCommit(agentID, sessionID, lastSeq)
  │
  └─ modules/im 监听器：
        ├─ 轻量查内存/缓存判断是否 IM 绑定会话（非 IM 会话直接忽略，零开销）
        └─ Enqueue asyncjobqueue，key = "im-out:" + bindingID
              │
              └─ DrainBinding(bindingID):
                    1. 循环调 agent.SessionService.ListEvents(key, afterSeq=delivered_seq, limit=100)
                    2. 按事件所属 turn_id 查 im_turn_delivery：
                       • 若该 turn_id 在 im_turn_delivery 中不存在（说明是用户在桌面端直接追问的轮次）：
                         - 跳过飞书出站发送，直接推进 delivered_seq（防桌面端私下对话泄漏到飞书群）
                       • 若已存在且 phase == 'settled'：
                         - 终态锁定，跳过发送并推进 delivered_seq
                    3. 对活跃的 IM 轮次按事件类型分类消费：
                       • item.started / item.delta / item.completed（assistant 文本、工具进度摘要）：
                         - 聚合更新当前轮内存渲染缓冲
                         - 若 im_turn_delivery.reply_message_ref 为空 → 调 SendMessage 发首张 Markdown 卡片
                           （带 update_multi: true；群聊按 trigger_message_id / trigger_thread_id 定位并附原生 <at id=...>），
                           写库更新 reply_message_ref 与 phase='streaming'
                         - 否则若距上次 PATCH ≥ EditMinIntervalMS → 调 EditMessage 更新卡片
                         - 超出 MaxMessageChars 时将当前卡片定稿，新发续写卡片并更新 reply_message_ref
                       • interaction.requested（审批 / 提问）：
                         - 查 im_interaction_msg 防重，调 SendMessage 发送交互按钮卡片（带 update_multi: true），写入 im_interaction_msg
                       • interaction.resolved（无论来自飞书或桌面端）：
                         - 查 im_interaction_msg（resolved_at IS NULL），调 EditMessage 更新对应卡片为终态并移除按钮，写入 resolved_at
                       • turn.completed（含正常完成 / 失败 / 中断）：
                         - 立即强制刷新一次当前回复卡片终态（不受节流间隔限制），若失败/中断附带可读错误说明
                         - 将 im_turn_delivery.phase 置为 'settled'
                         - 检查 im_pending_message：若存在下一条排队消息，弹出并调用 agent.SessionService.Send 开启下一轮，
                           成功后为其写入新的 im_turn_delivery 行
                    4. 仅在对应飞书出站 API 调用成功后，写事务推进 im_binding.delivered_seq
                    5. 若遇临时网络错误或飞书 429 限流：不推进 delivered_seq，按退避计划重新入队重试（有上限并记录告警）
```

#### ③ 重启恢复（`modules/im` `Starter`）

daemon 重启时，启动顺序保证 `modules/agent` 的 `RecoverAll` 先于 `modules/im` 执行（已中断的旧轮次会先生成 `turn.completed(interrupted)` 事件）：

1. 清理超过 7 天的 `im_inbound_dedup` 记录，并释放残留的未完成旧认领（`processed_at IS NULL`）；
2. 扫描所有活跃 `im_binding`，若对应 `agent_session.last_seq > binding.delivered_seq`，入队一次 `DrainBinding`（待 `infra/im` 连上后自动把中断提示或未发完的回复补送到飞书，并基于 `im_turn_delivery.reply_message_ref` 将未完成卡片定稿）；
3. 扫描所有 `enabled = 1` 的 `im_bot`，解密凭据并调用 `infra/im.StartBot` 登记（进入 `Running` 后异步建立飞书长连接）。

---

## 6. Proto 协议与组合根总装

### 6.1 `proto/batonai/daemon/v1/im.proto`（草案）

所有业务 RPC 遵循 `docs/architecture.md` §3.1 统一返回体 `{code, msg, trace_id, data}`，仅暴露一个服务 `batonai.daemon.v1.IMService`：

- **平台目录**：
  - `ListPlatforms()` → 返回支持的平台列表与 `Capabilities`（一期返回 `feishu`，dev 构建含 `scripted`）
- **扫码一键接入（飞书 `PersonalAgent`）**：
  - `BeginBotRegistration(platform, agent_id, name, region?, default_cwd?, group_trigger_mode?)` → 返回 `registration_id`、`verification_uri`（二维码目标地址）、`expires_at`、`poll_interval_seconds`
  - `GetBotRegistration(registration_id)` → 返回 `status`（`pending` / `completed` / `expired` / `denied` / `failed`）、已建成的 `bot`（成功时）、`error_reason`
  - `CancelBotRegistration(registration_id)`
- **Bot 管理（覆盖扫码建成与自建应用手动录入）**：
  - `ListBots()` / `GetBot(bot_id)`（含实时 `runtime_status`、`last_error` 与动态脱敏的凭据摘要）
  - `CreateBot(name, platform, agent_id, credentials, default_cwd, group_trigger_mode, enabled)`
  - `UpdateBot(bot_id, ...)`（`app_secret` 留空保持原值）
  - `DeleteBot(bot_id)`
  - `SetBotEnabled(bot_id, enabled)`
  - `TestBot(platform, credentials, bot_id?)`（创建前凭据预检，或复用已有 `bot_id` 的密文探测，返回 `bot_external_id` 与 `bot_display_name`）
- **会话绑定管理**：
  - `ListBindings(bot_id, include_archived)`
  - `ResetBinding(bot_id, binding_id)`（归档该绑定，下次外部来消息时自动新建会话）

### 6.2 组合根顺序（`daemon/cmd/daemon/composition.go`）

`provideUnits` 启停顺序（退出按逆序）：

1. `store` → `process` → `stream` → `agentrun` → `infra/asyncjobqueue`
2. `agentConvMod.Unit` → `infra/agentmemory` → `infra/credential` → `agentMod.Unit` → `issueMod.RecoverUnit`
3. **`imMod.Unit`**（`Starter`：注册 `agent` 事件监听、清理旧去重记录、登记已启用 Bot 与追平任务，零网络阻塞）
4. `httpserver`
5. `issueMod.DispatchUnit`
6. **`infra/im`**（`Runner` + `Stopper`：`httpserver` 就绪后异步拉起全部飞书长连接；daemon 退出时最先断开外部入站并停止扫码轮询）

---

## 7. 飞书接入方式与用户引导

运行时**无需飞书桌面端或 `lark cli`，无需公网域名**，支持两种接入路径：

### 路径 A：扫码一键创建（推荐，零后台配置）

1. 在 BatonAI 智能体设置中点击「绑定飞书」→ 选择扫码接入；
2. 弹出二维码后用飞书 App 扫码确认创建个人机器人（`PersonalAgent`）；
3. 授权完成后 BatonAI 自动获取凭据、落库并建立长连接，立刻即可在飞书单聊或拉群 `@机器人` 使用（支持飞书国内版与国际版 Lark 自动切换）。

### 路径 B：手动填写企业自建应用

适合已有企业自建应用或需自定义企业级权限的场景：

1. 在飞书开放平台创建企业自建应用，开启「机器人」能力；
2. 开通建议权限：
   - `im:message` / `im:message.p2p_msg:readonly` / `im:message.group_at_msg:readonly`（接收单聊与群聊 `@bot` 消息）
   - `im:message:send_as_bot`（以机器人身份发送/回复/更新卡片）
   - `im:message.reactions:write_only`（消息挂表情回应）
   - `im:resource`（下载用户发送的图片与文件，及上传出站文件）
3. **事件与回调订阅顺序（重要）**：
   - 飞书控制台保存「使用长连接接收事件」时会校验当前是否已有在线长连接；
   - 因此引导用户：**① 先在 BatonAI 填入 `App ID` + `App Secret` 并启用 Bot（状态变为 `connected`）→ ② 再回到飞书开放平台选择「使用长连接接收事件」，添加事件 `im.message.receive_v1` 与回调 `card.action.trigger` → ③ 发布应用版本**。

---

## 8. 分阶段实施与验证计划

| 阶段                                 | 交付内容                                                                                                                                                                                                                                 | 验收标准                                                                                                                                                                                                    |
| :----------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Step 1：底座与安全**               | `infra/credential` 增加 `Seal`/`Open` 与单测；新增 `0027_im.sql`；`prefixes.json` 注册 `212`/`213`；实现 `infra/im` 契约、`imimpl.Manager`、`adapter/scripted` 与 mock                                                                   | `go test` 覆盖加密防篡改/AAD 绑定、Manager 零阻塞启动、热重载防竞态与扫码协程取消清理；`make lint`（含 `goarch` 与 `codes-check`）通过                                                                      |
| **Step 2：业务闭环（`modules/im`）** | `modules/agent` 补 post-commit `OnSessionEvents` 钩子；实现 `modules/im`（`bot` / `bridge` / `persistence` / Connect RPC / `im.proto`）；接入 `cmd/daemon`                                                                               | `biz/` 纯内存单测全覆盖；daemon 集成测试基于 `scripted` 跑通扫码注册、手动创建、私聊、普通群复用与群话题隔离、两阶段去重与崩溃接管、忙碌排队、桌面端追问不误刷飞书、断网/重启游标追平、审批卡片双向终态同步 |
| **Step 3：飞书真实接入**             | 引入 `github.com/larksuite/oapi-sdk-go/v3`，实现 `adapter/feishu`（`PersonalAgent` RFC 8628 扫码注册、长连接 WS、OpenAPI、`bot/v3/info` 预检、`update_multi: true` Markdown 卡片节流更新、群聊原生 `<at>`、审批按钮回调、图片/文件收发） | 单元测试覆盖事件/富文本/提及解析、区域自动切换与卡片构建；连接真实飞书端到端验证扫码与自建应用双接入、私聊、群聊与话题、图片附件、`/new`/`/stop` 与审批按钮                                                 |

---

## 9. 后续演进（不在一期）

- **更多平台**：在 `infra/im/imimpl/adapter/` 下新增 `slack`（Socket Mode）与 `weixin`（扫码 + 长轮询），复用 `modules/im` 全部业务链路。
- **更多目标域**：后续按需扩展支持绑定到 `modules/agentconversation`（通用主对话）。
- **流式与防抖体验升级**：将飞书 Markdown 卡片 `PATCH` 升级为飞书 CardKit 原生流式打字机卡片，并按需引入短时间入站防抖合并（参考 `chovy-multica` `pendingBatcher`）。
