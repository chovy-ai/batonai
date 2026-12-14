# 会话表结构调整方案

> 日期：2026-12-14
> 状态：方案已确认（2026-12-14），未实施
> 范围：daemon 会话模块（`agentconversation`、`delegation`）的表、契约、proto 和前端接口；消息附件改为 server `resource` 模块的云端资源
> 依据：2026-12-14 对 `0100_baseline.sql` 的逐表评审

## 1. 已定的决定

| 编号 | 决定                                                                                                                                                                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1   | 表结构不放业务逻辑：不写业务取值的 `CHECK`，部分索引的 `WHERE` 不写业务取值，不用触发器。业务约束在代码里、写事务内保证（已写进 `AGENTS.md` 和 `architecture.md` 9.3.10）           |
| S2   | `session_item` 是一轮的产物，改名 `turn_item`；`session_id` 列和 `(session_id, item_id)` 主键保留，用来查找。`item` 这个词不变                                                      |
| S3   | `message_file` 改为 `message_attachment`，每条附件指向 server `resource` 模块的 `resource_id`                                                                                       |
| S4   | 本机上传的文件也先传到云端；不再有“引用工作区文件”的路径引用，`message.paths` 去掉                                                                                                  |
| S5   | 资源的 `namespace` 按大模块分，会话附件用 `agent`                                                                                                                                   |
| S6   | 本机 daemon 发附件也要登录、联网                                                                                                                                                    |
| S7   | 资源的读权限先不做，等接入用户登录后再做                                                                                                                                            |
| S8   | `service_tier` 改名 `speed`；`turn.client_request_id` 改名 `compaction_request_id`；`session_submission.item` 改名 `input`；`conversation_provider_permission` 改为 `session_` 前缀 |
| S9   | `session` 上加 `completed_turn_id`，不再为了查它而一直保留那条结束事件                                                                                                              |
| S10  | 保持不变：`turn` 的 `error_*`、`interrupt_*` 四列；`turn.cost_usd`；`kind`（给对象分类）和 `type`（事件、推送）的分工                                                               |

## 2. 后续确认的问题（2026-12-14 均按建议）

| 编号 | 问题                                                                                                                  | 决定                                                                      |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Q1   | 新起基线、清库，还是在 `0102` 里重建表                                                                                | **新起基线 `0200`**，见 §3                                                |
| Q2   | `message_attachment` 要不要存 `mime_type`、`size` 的快照                                                              | 存。时间线显示附件卡片时不用逐条去问 server                               |
| Q3   | `delegation_create` 的 `paths` 参数                                                                                   | 去掉，需要时把路径写进任务正文；子会话和主会话共用工作区                  |
| Q4   | proto 改名会让 `pnpm breaking:proto` 报错                                                                             | 产品还没发版，这一次允许不兼容的改动，在 PR 里说明；不加长期豁免          |
| Q5   | daemon 和前端连 server 的地址从哪来                                                                                   | 写在 `daemon.json` 和前端构建配置里，开发环境默认连 dev 网关              |
| Q6   | agent 产出的图片（`turn_item` 的 `image`）也要上云吗？现在存在 daemon 本地的文件存储里（`ingest.go` 的 `storeImage`） | 这次不动。daemon 跑在沙箱里时客户端怎么读到它们，留到云端会话方案里一起定 |

## 3. 迁移方式（Q1）

`0100` 是 2026-12-13 才建的基线，仓库里还没有发过版（没有 tag）。已提交的迁移文件不能改，可选的做法有两种：

- **`0102` 原地重建表**：SQLite 删不掉 `CHECK`，只能建新表、搬数据、删旧表。但迁移是在事务里跑的，外键一直开着；`DROP TABLE session` 会触发 `ON DELETE CASCADE`，把子表的数据一起删掉。要避开这个问题，就得改迁移执行器，让它在事务外关闭外键，这会给以后的每一次迁移留下隐患。
- **新起基线 `0200`（推荐）**：照 B12 的做法，`embed.go` 改成只嵌入 `02*.sql`。库停在 `0100`–`0101` 的会被当成退役的历史，清库后重建。这只需要写一份完整的 `0200_baseline.sql`，现成的退役清理机制（`storeimpl.wipeRetiredData`）不用改。代价是开发者本机的会话和智能体定义会被清掉，和 12-13 那次一样。

## 4. 表的改动

基线 `0200` 照抄 `0100` 和 `0101`，再做下面这些改动。所有表都去掉针对业务取值的 `CHECK`，状态、种类等列只保留 `TEXT NOT NULL`。

| 表                                         | 改动                                                                                                                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session`                                  | `service_tier` 改名为 `speed`；加 `completed_turn_id TEXT`                                                                                                                      |
| `native_session`                           | 去掉 `status`、`reason` 的 `CHECK`                                                                                                                                              |
| `turn`                                     | `client_request_id` 改名为 `compaction_request_id`，`turn_request` 索引跟着改；去掉 `status` 的 `CHECK`；`turn_running` 唯一索引改成普通索引 `turn_status (session_id, status)` |
| `session_item`                             | 改名为 `turn_item`，两个索引改名为 `turn_item_turn`、`turn_item_seq`                                                                                                            |
| `message`                                  | 去掉 `paths`                                                                                                                                                                    |
| `message_file`                             | 换成 `message_attachment`，见下方                                                                                                                                               |
| `interaction`                              | 去掉 `kind`、`status` 的 `CHECK`                                                                                                                                                |
| `session_submission`                       | `item` 改名为 `input`；去掉 `status` 的 `CHECK`；`session_submission_waiting` 改成普通索引 `(status, created_at)`                                                               |
| `session_background_task`                  | 去掉 `status` 的 `CHECK`                                                                                                                                                        |
| `conversation_provider_permission`         | 改名为 `session_provider_permission`，去掉 `CHECK`                                                                                                                              |
| `delegation_round`                         | 去掉 `origin` 的 `CHECK`                                                                                                                                                        |
| `delegation_question`                      | 去掉 `route`、`answered_by` 的 `CHECK`；`delegation_question_holder` 改成普通索引 `(holder_session_id, answered_by)`，`route` 的判断放进查询                                    |
| `delegation_grant`、`delegation_grant_use` | 去掉 `action` 的 `CHECK`                                                                                                                                                        |

```sql
CREATE TABLE message_attachment (
  message_id  TEXT NOT NULL REFERENCES message(id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL,     -- server resource 模块的资源 ID；跨服务，不加外键
  name        TEXT NOT NULL,     -- 这次附上时的文件名；资源按 sha256 去重，名字可能和资源上记的不同
  mime_type   TEXT NOT NULL,     -- 附上时的快照（Q2）
  size        INTEGER NOT NULL,  -- 附上时的快照（Q2）
  position    INTEGER NOT NULL,
  PRIMARY KEY (message_id, resource_id)
);
```

只判断是否为空的部分索引（`WHERE parent_session_id IS NULL`、`WHERE client_request_id IS NOT NULL` 等）不涉及业务取值，保留。

## 5. 代码的改动

### 5.1 daemon：表改名和约束移进代码

- `queries.sql` 和 sqlc 生成代码跟着改名。涉及 `agentconversation`、`delegation` 两个模块，以及 `infra/agentrun` 里的 `ServiceTier`。
- **“同一个会话最多一轮在跑”**：开新一轮之前，在同一个写事务里先查 `status = 'running'` 的轮次，查到就返回内部错误（队列本来就保证不会走到这一步，走到说明有缺陷）。daemon 只有一个写连接，不会有并发插入。
- **取值校验**：写入状态、种类、权限模式、委派来源等列时，在 `biz` 里按所属模块的常量校验。不在常量里的值返回内部错误，不写库。
- **`completed_turn_id`**：一轮成功结束时，和 `completion_seq` 一起写入。`CompletionTurnID` 改成直接读这一列。`PurgeEvents` 和 `FirstRetainedSeq` 去掉“保留结束事件”的特例。`MarkCompletionRead` 收到的位置正好是会话自己的 `(completed_turn_id, completion_seq)` 时直接认可，不再读那条可能已清理的事件；更早的位置仍要读事件核对。

### 5.2 附件改为云端资源

**流程**：

1. 前端调 server 的 `CreateUpload`（`namespace = agent`），把文件传到 COS，再调 `CompleteUpload` 拿到 `resource`。同一份文件会秒传。
2. 发消息时，`Submit` 和 `Steer` 的输入只带 `attachments: [{resource_id, name, mime_type, size}]`。
3. daemon 发出这一轮时、打开 provider 会话之前（在写事务外），调 `BatchGetResources` 拿到下载地址，把文件下载到 `~/.baton/data/attachments/<resource_id>`，核对大小和 SHA-256；已经下载过的直接用。再把本地路径交给 provider（`agentrun.Input.Attachments`）。steer 同样先下载再发。
4. 下载失败时，沿用发送失败的处理：这一轮以 `201018 attachment_unavailable` 失败，队列暂停，用户恢复队列后继续。轮次在提交时已经开出，改成“不开这一轮”要动提交的事务，实现时选了现有路径（2026-12-14）。

**新增**：

- **daemon `infra/cloudresource`**：连 server 的资源客户端，只有 `Fetch(ctx, resourceIDs) ([]string, error)` 一个能力（按顺序返回本地路径），负责取地址、下载、校验 sha256 和缓存。server 地址从 `daemon.json` 的 `cloud.server_url` 读（Q5），默认是当前部署的 Lighthouse 地址 `http://101.33.221.22`；显式配成空字符串时带附件的消息发送失败。
- **前端资源上传**：`infra/cloud-transport`（调 server 公开接口、PUT 预签名地址）和 `data-service/resource-data`（算 SHA-256、秒传、直传或分片续传、完成上传、批量换下载地址）。输入框的 `attachments` 状态改为存 `resource_id`；已发消息的图片预览用签名下载地址。server 地址在构建时由环境变量 `BATONAI_SERVER_URL` 给出，不设时用和 daemon 相同的默认地址，设成空字符串表示不连云端；有地址时放开 renderer CSP 的 server 和 `*.myqcloud.com`。gateway 和 COS 桶要给 `app://batonai` 配 CORS。打包后的 renderer 来源 `app://batonai` 注册为安全来源，访问 http 的 server 会被当成混合内容，正式使用前 server 要换成 https 域名。草稿结构变了但存储键不升级，读到旧结构的草稿直接丢弃。

**去掉**：

- `message.paths`，proto 的 `PathRef`，前端的 `paths` 状态和“拖入只记路径”的处理。
- 会话不再往 daemon 本地文件存储里存用户上传的文件。本地文件存储本身保留：智能体头像，以及 agent 产出的图片等，还在用它。
- `delegation_create` 的 `paths` 参数（Q3）。

### 5.3 proto 和前端

| proto                                                               | 改动                                                                   |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `Message`                                                           | `files`、`paths` 合成 `repeated Attachment attachments`                |
| `SubmitRequest`、`SteerRequest`、`UpdateQueueRequest`、`Submission` | `item` 改名为 `input`（JSON 里的 `files`、`paths` 合成 `attachments`） |
| 会话设置                                                            | `service_tier` 改名为 `speed`                                          |
| `CompactConversationRequest`                                        | `client_request_id` 不改：它是请求的 ID，只有库里的列名改              |

前端跟着改 `data-service` 里的类型和 `agent-conversation-schema`，以及 `samples/agent-conversation/` 的样例。前端会话界面正在按 t3 移植，这一部分以移植后的新接口为准，不再改旧界面。

## 6. 文档

- `architecture.md` §9.8 词汇表：会话底层的表名改为 `turn_item`、`session_provider_permission`；加上 `attachment`（消息带的云端资源）和 `speed`；`paths` 标为已去掉。
- `architecture.md` §9.3.23 文件模块：写明文件存储层叫 file，会话里“消息带的东西”叫 attachment，并指向云端资源。
- `business-layer-design.md` §12：已经和实际的基线对不上（还写着 `conversation`、`delegation_task`），改成指向 `0200_baseline.sql`，不再在文档里另抄一份建表语句。
- `domains/resource-design.md`：`namespace` 的例子里加上 `agent`，并注明会话附件用它。

## 7. 分步

| 步  | 内容                                                                                                | 依赖                                  |
| --- | --------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1   | 规范（S1）和本方案。§6 的文档修改跟着第 2、3 步的代码一起改，免得文档先于代码                       | 无                                    |
| 2   | daemon：基线 `0200`、改名、约束移进代码、`completed_turn_id`                                        | 1                                     |
| 3   | 附件改为云端资源：daemon `infra/cloudresource`、proto、前端上传、去掉 `paths` 和委派的 `paths` 参数 | 2；server `resource` 模块已部署到 dev |
| 4   | 前端接口跟上 t3 移植后的新界面                                                                      | 3；t3 移植第二阶段                    |

第 2、3 步合成一个 PR，这样 `message_attachment` 一次就建成最终的样子。

## 8. 风险

- **清库**：开发者本机的会话、智能体定义、上传的文件都会被清掉。PR 和版本说明里要写清楚。
- **资源没有读权限**（S7）：拿到 `resource_id` 的人都能换到下载地址。接入用户登录之前，不要在公开环境里用私有桶存真实的用户文件。
- **没联网就不能发附件**（S6）：前端在上传失败时要明确提示，不能静默丢掉附件。
- **server 的 `resource` 表也要照 S1 改**：正在另一个 worktree（`codex/resource-no-enum-check`）里改。规范最好先合，或者和它一起合。
