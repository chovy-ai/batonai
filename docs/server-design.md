# BatonAI server 设计

> 日期：2026-12-13
> 状态：方向和技术栈已确认，尚未实现。标“建议”的条目是推荐的做法，实现前还要确认；第 15 节列出还没定的事
> 范围：server 的定位、和 sandbox 的分工、技术栈与分层、gateway、后端服务、数据和事务、框架接入、身份与错误、服务发现与负载均衡、编排、代码组织和检查规则、部署；附录记录了开源项目的编排做法
> 替代：[架构文档](architecture.md) §9.4“server 的设计（第一版）”
> 相关：[架构文档](architecture.md) §9.11（沙箱一端的方案，已确认并实施阶段 1–4）。两份方案 2026-12-13 已对齐，结果见 1.1
> 参考：dokod（`tutti-lab/cloud`，同类的云端 sandbox agent 产品）的 `AGENTS.md`、`.agents/skills/backend-*`、`docs/sandbox/README.md`；[产品形态](product-shape.md)；[架构文档](architecture.md) §9.3（daemon 的设计）

---

## 1. 定位

agent 改为在云端 sandbox 里执行。server 是**唯一可信的数据源**，也是**决策中心**；sandbox 只负责执行。server 取代 daemon，成为业务后端。

三条基本规则：

1. **server 做所有决定**：鉴权、准入、排队、顺序、派活、唤醒上级、提问往上转交、审批交给谁、要不要唤醒 sandbox。这些决定都依据 server 自己保存的数据。
2. **sandbox 只执行、只上报事实**：收到命令后要么执行，要么带原因码拒绝。它不做业务判断。它在本地 SQLite 里存收到的命令，只为送达和按序执行；开一轮之前要向 server claim，命令以 server 的命令表为准（2026-12-14 修订，[云端 agent 设计](domains/cloud-agent-design.md) C21–C25）。
3. **sandbox 只为两种事调用 server**：原生 agent 调了工具（派活、读记忆、提问），或者上报（自己的状态、执行内容）。执行一条命令需要的东西（提示词、记忆快照、凭据、技能）由 server 在下发前准备好，随命令带下去。这是产品规则，由各个接口的授权保证；server 不为沙箱开专门的通道（S24）。

server 和 sandbox 之间的契约、会话模型怎么从 daemon 迁过来，另行设计（第 15 节）。

### 1.1 和沙箱方案（架构文档 §9.11）的关系（2026-12-13 已对齐）

沙箱一端的方案在 [架构文档](architecture.md) §9.11，已经确认，并实施了阶段 1–4。它把“server 一侧”留给本文。

**原本就一致的地方**：

- 指令只从 server 发往沙箱，沙箱只上报；什么时候叫醒、什么时候休眠由 server 决定（本文第 1 节的三条规则）。2026-12-14 修订：命令由 server 推送、沙箱兜底轮询拉取，开一轮前沙箱向 server claim（云端 agent 设计 C22、C23）。
- server 按 `sandbox_id` 和厂商给的 URL 找到一个特定的沙箱，不走服务发现（第 10 节）。
- 返回体都是 `{code, msg, trace_id, data}`，`trace_id` 在 server、沙箱、daemon 之间透传。
- 词汇：本文沿用 §9.11 已确认的 `sandbox` / `sandbox_id`、`kind`、`idle`、`drain`、`shutdown`、`control_key`；Principal 里沙箱这种调用方也叫 `sandbox`（9.1）。

**对齐的结果**（S24–S26）。总的原则是 **server 不为沙箱做特殊处理**：沙箱管理是 `core` 里一个普通的模块 `sandbox`，沙箱进程对 server 来说是又一种客户端，和桌面端、web、CLI 一样调用公开接口。

| 问题               | 结论                                                                                                                                                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 业务数据和决策在哪 | server 是唯一可信的数据源。云端的 daemon 只当执行器：收到命令就执行，不保存业务数据，也不做业务决定。daemon 的会话、委派、智能体、记忆这些业务逐步迁到 server（S26）                                                                                                                                                         |
| 沙箱调 server      | 沙箱调用的接口归各自的模块，在模块自己的 proto 上用 `google.api.http` 声明，gateway 照常生成转发代码。例如注册和上报状态归 `sandbox` 模块，执行内容归负责对话和轮次的模块。沙箱用生成的 Go 客户端调 REST 接口；执行事件走沙箱主动连上 gateway 的 WebSocket，这条上行流同样归 `conversation` 模块声明（S25，2026-12-14 补充） |
| server 调沙箱      | 沙箱实现的 `SandboxService`（查状态、`drain`、`shutdown`）和执行器协议，对 `sandbox` 模块来说是一个外部接口，和调 GitHub API 一样包在它的 `data` 适配器里。Connect 只出现在这个适配器内部（S25）                                                                                                                             |
| 执行内容和推送     | 沙箱把执行事件按会话的上报序号经 WebSocket 上报给 server，server 去重、保存，再推给客户端；server 不用 WSS 连进沙箱。客户端的推送只连 gateway，分提示和增量两种（5.1，2026-12-14 修订）                                                                                                                                      |
| 沙箱的凭据         | 沙箱令牌由 `sandbox` 模块签发，gateway 用和用户令牌同一套机制校验，得到 `kind=sandbox`、带 `sandbox_id` 的 Principal。每个接口接受哪些调用方，由拥有接口的模块判断：沙箱只能管它自己这个沙箱的事（§9.11.10）。`control_key` 由 `sandbox` 模块加密保存，只在它的适配器里使用                                                  |

server 和沙箱之间的具体协议、§9.11 怎么随之调整，2026-12-14 已定，见 [云端 agent 设计](domains/cloud-agent-design.md)。

**为此补上的通用能力**（不是给沙箱的特例，任何模块、任何客户端都会用到）：

1. **多种令牌的认证**：gateway 用一套机制校验各模块签发的签名令牌，`principal.kind` 由签发方决定（5.1、9.1）。
2. **生成 Go 客户端**：生成器除了 gateway 的转发代码和前端的 TS 调用代码，再产出 Go 客户端，沙箱、CLI、devtools 都能用（5.5）。
3. **按调用方的种类授权**：沿用 S23，在拥有接口的模块里判断，不需要新机制。

## 2. 已确认的决定

| 编号 | 决定                                                                                                                                                                                                                                                                                                   | 日期       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| S1   | server 是唯一可信的数据源和决策中心；sandbox 只执行命令、上报事实                                                                                                                                                                                                                                      | 2026-12-12 |
| S2   | 后端会拆成多个独立部署的服务                                                                                                                                                                                                                                                                           | 2026-12-13 |
| S3   | 服务之间的调用用 Kitex                                                                                                                                                                                                                                                                                 | 2026-12-13 |
| S4   | 对外入口是 nginx 这一层加 Hertz gateway：技术栈为 nginx + Hertz + Kitex                                                                                                                                                                                                                                | 2026-12-13 |
| S5   | IDL 统一用 proto；Kitex 走 gRPC 协议                                                                                                                                                                                                                                                                   | 2026-12-13 |
| S6   | gateway 只做认证（确定你是谁）；资源级的授权（能不能访问这份数据）在拥有这份数据的服务里做                                                                                                                                                                                                             | 2026-12-13 |
| S7   | 负载均衡在 Kitex 的调用方做；实例列表来自 k8s 的 headless Service，不引入注册中心                                                                                                                                                                                                                      | 2026-12-13 |
| S8   | 一个操作要几个服务配合时，编排放在拥有这个操作的服务里，不放在 gateway，也不单独建编排服务                                                                                                                                                                                                             | 2026-12-13 |
| S9   | 第一期是单体：Hertz gateway 加一个后端服务，后端服务内部按模块划分，需要时再拆                                                                                                                                                                                                                         | 2026-12-13 |
| S10  | 单仓库、单 Go module：所有后端服务都在 `server/` 这一个 module 里，每个服务一个 `cmd/<服务>`。曾先选“每个服务一个 module”，因为多 module 收益不大，改回单 module                                                                                                                                       | 2026-12-13 |
| S11  | 不提供本机开发环境（没有 docker compose）；`deploy/` 只放 k8s 部署                                                                                                                                                                                                                                     | 2026-12-13 |
| S12  | 开发和自测的方式（替代 daemon 的 `batonctl`）暂不考虑                                                                                                                                                                                                                                                  | 2026-12-13 |
| S13  | 页面需要几个领域的数据时，按“这个组合是谁的业务概念”决定由谁组装，不一律交给后端服务（5.3）                                                                                                                                                                                                            | 2026-12-13 |
| S14  | 框架接入集中在 `server/internal/framework`（`principal`、`hertzsuite`、`kitexsuite`），所有后端进程共用，不放任何业务（第 8 节）                                                                                                                                                                       | 2026-12-13 |
| S15  | 数据库用 PostgreSQL                                                                                                                                                                                                                                                                                    | 2026-12-13 |
| S16  | 事务只在 `data` 层的仓储方法里，只包同一个模块的写入；跨模块的写入按顺序各自提交，不由调用方传入事务（6.5）                                                                                                                                                                                            | 2026-12-13 |
| S17  | 账号自建，不接第三方的身份服务                                                                                                                                                                                                                                                                         | 2026-12-13 |
| S18  | 后端服务的入口只有 handler（Kitex 调用）和 consumer（队列消息、定时任务）两种；一个入口包只对接一个模块，跨模块的操作一律写在 `flow`；只涉及一个模块的操作不经过 `flow`（6.2）                                                                                                                         | 2026-12-13 |
| S19  | 分层和依赖规则由 `goarch`（`devtools/internal/archcheck`）在 `make check` 里强制，规则编号 `GO-SRV-*`（13.2）                                                                                                                                                                                          | 2026-12-13 |
| S20  | 公开接口由各服务在自己的 proto 上用 `google.api.http` 声明，gateway 的转发代码、前端的 TS 调用代码由我们的插件生成；内部接口放 `*_internal.proto`；对外 JSON 用 proto 字段名（下划线）（5.5、第 12 节）。WebSocket 上行流没法用 `google.api.http` 声明，生成器另加一种声明方式（2026-12-14 补充，5.5） | 2026-12-13 |
| S21  | Kitex 服务按领域定义，第一期全部注册在 `core` 一个进程；某个模块拆成独立服务后，原服务保留它的 `contract`，实现换成调 Kitex 客户端的远程适配器，`flow` 和调用方不变（6.1）                                                                                                                             | 2026-12-13 |
| S22  | 编排沿用 dokod 的写法：每一步按 ID 幂等、各自提交，用户看得到的一步放最后，失败如实返回，每个编排回答“失败了，谁会再触发一次？”（第 11 节）                                                                                                                                                            | 2026-12-13 |
| S23  | 入口从 Principal 取出 `workspace_id`、`user_id` 等字段作为参数显式传给模块，由模块授权；服务之间直接调用时，调用方的 `kitexsuite.Client` 生成 `kind=service` 的 Principal（9.1）                                                                                                                       | 2026-12-13 |
| S24  | server 不为沙箱做特殊处理：沙箱管理是 `core` 里的普通模块 `sandbox`；沙箱进程是一种客户端，调用的接口归各自的模块，gateway 不设沙箱专用的路由、认证和协议（1.1、6.6）                                                                                                                                  | 2026-12-13 |
| S25  | 沙箱调 server 用生成的 Go 客户端调 REST 公开接口，执行事件走 gateway 的 WebSocket 上行流（2026-12-14 补充，[云端 agent 设计](domains/cloud-agent-design.md) C6）；server 调沙箱的 `SandboxService` 和执行器协议保留 Connect，只出现在 `sandbox` 模块的 `data` 适配器里（1.1、第 12 节）                | 2026-12-13 |
| S26  | 云端的 daemon 只当执行器，业务数据和决策以 server 为准；执行内容由沙箱按 `seq` 上报给 server，server 不连进沙箱（1.1）                                                                                                                                                                                 | 2026-12-13 |
| S27  | 实现时补的工具（13.4）：`make gen` 是唯一的生成入口；`google.api.http` 的定义文件放进仓库；迁移用 goose，由部署时的 k8s Job 先跑，不在服务启动时跑；加 Go 的 CI                                                                                                                                        | 2026-12-13 |

## 3. 总体结构

```
桌面端 / web / CLI / sandbox
   │ HTTPS（REST/JSON）+ WebSocket（推送）
   ▼
云上的四层负载均衡（只转发 TCP，提供公网 IP）
   ▼
nginx 层（第 4 节）
   TLS · 按域名和路径分流 · HTTP 跳转 HTTPS · 按 IP 限流 · 粗粒度的请求体上限 · WebSocket 升级
   ▼
Hertz gateway（第 5 节，多个 pod，不保存业务状态）
   认证 → Principal · 公开接口 ↔ Kitex · {code,msg,trace_id,data} · 入口保护 · WebSocket 推送
   │ Kitex（gRPC 协议）
   ▼
后端服务（第 6 节，第一期只有一个，内部按模块划分）
   │                                         │ 下发命令
   ▼                                         ▼
PostgreSQL、对象存储、队列（待定）            sandbox（由 sandbox 模块经厂商给的 URL 调用）
                                              ↑ 沙箱调 server 和其他客户端一样：经 nginx 层和 gateway 调各模块的公开接口
```

三层各自的分工：

| 层             | 比喻         | 负责                                                                                     |
| -------------- | ------------ | ---------------------------------------------------------------------------------------- |
| nginx 层       | 门口的保安   | 面向网络：证书、流量分流、挡住异常流量。不理解请求的业务含义                             |
| Hertz gateway  | 前台接待     | 面向客户端：认证、把公开请求翻译成内部调用、统一返回体、推送。外部世界和内部世界的翻译层 |
| Kitex 后端服务 | 各个业务部门 | 面向业务：只接内部调用，只信任 gateway 传下来的身份                                      |

没有 gateway，Kitex 服务就要各自对外开 HTTP、各自解析令牌、各自包返回体、各自维护 WebSocket。nginx 只会原样转发，做不了 JSON 到 Kitex 调用的翻译，也不会把令牌换成身份。

## 4. nginx 层

**职责**：TLS 终止和证书、按域名和路径分流、HTTP 跳转 HTTPS、按 IP 限流、粗粒度的请求体上限、代理 WebSocket。

**部署方式（建议）**：用 k8s 的 Gateway API（`Gateway`、`HTTPRoute` 资源），实现选 F5 维护的 NGINX Gateway Fabric。证书由 cert-manager 申请和续期。

- 社区版的 ingress-nginx 已经退役：Kubernetes 在 2025-11 宣布，维护在 2026-03 结束，之后没有任何版本和安全补丁。不能选它。不要和 F5 自己维护的 NGINX Ingress Controller 混淆，后者仍在维护。
- 用 Gateway API 的好处是路由配置是 k8s 的标准资源，以后换成 Envoy Gateway 或云厂商的实现，只换控制器，路由不用改。
- 备选：F5 NGINX Ingress Controller（传统 Ingress 资源）；自己部署一个 nginx（配置最自由，证书和配置更新都要自己管）。

**和 Hertz 对齐的两处**：

- **WebSocket**：转发升级请求的头（`Upgrade`、`Connection`），读超时调长，否则空闲的推送连接会被断开。
- **请求体上限和超时**：nginx 层只设一个比较宽的总上限挡异常流量；每个接口的具体上限和超时由 Hertz 的路由声明决定，规则只写一处。

## 5. gateway（Hertz）

gateway 是所有客户端（桌面端、web、CLI、沙箱）进入系统的唯一入口，只处理“请求怎么进来、怎么出去”，不处理业务。它不区分客户端是谁，沙箱也不例外（S24）。

### 5.1 做什么

| 职责             | 内容                                                                                                                                                                                   | 为什么放在 gateway                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 认证             | 用一套机制校验各模块签发的签名令牌（用户令牌由账号模块签发，沙箱令牌由 `sandbox` 模块签发），得到 Principal（9.1），经 Kitex 的 metainfo 传给下游；服务之间的调用不经过 gateway（9.1） | 每个服务各自校验会重复，也容易不一致。下游只信任 gateway 传下来的身份 |
| 协议转换和路由   | 公开接口（REST/JSON）↔ Kitex 调用。一个公开接口对应一个下游方法；逐个接口的转发代码由服务的 proto 生成，不在 gateway 里手写（5.5）                                                     | 客户端不感知后端怎么拆服务；服务加接口不用改 gateway                  |
| 统一返回体和错误 | 写成 `{code,msg,trace_id,data}`（9.2、9.3）                                                                                                                                            | 前端只认一种格式                                                      |
| 入口保护         | 每个路由的请求体上限和超时、按账号限流、CORS、严格解码（有未知字段就拒绝）、客户端版本太旧时提示升级                                                                                   | 在请求进入后端之前拦下                                                |
| 实时推送         | 维护客户端的 WebSocket 连接；收到后端服务发出的推送（提示或增量）后，发给对应用户的连接                                                                                                | 长连接只能挂在有公网入口的地方                                        |
| 上行流           | 把一条 WebSocket 连接上依次收到的帧，逐帧转成对声明它的 Kitex 方法的调用，再把返回写回这条连接；前一帧返回后才转下一帧。core 不持有长连接（2026-12-14，沙箱上报执行事件用）            | 长连接只能挂在有公网入口的地方；转成逐帧调用后后端服务保持无状态      |
| 可观测性的起点   | 开启根 span，生成 `trace_id`，记访问日志                                                                                                                                               | 凭一个 `trace_id` 能查到整条链路                                      |

WebSocket 连接是 gateway 唯一持有的进程内状态。哪个用户的连接在哪个 gateway 实例上，要登记在共享的地方（例如 Redis），保证多实例下能找到连接。推送分两种（2026-12-14 修订，[云端 agent 设计](domains/cloud-agent-design.md) C10、7.4）：**提示**只带会话 ID 和最新的 `seq`，客户端收到后重新读取才是事实；**增量**带着逐字追加的内容或条目进行中的完整内容，可以丢，最终以重新读到的条目为准。逐字输出如果只发提示，客户端每收到一个字都要重新读一次。

### 5.2 不做什么

| 不做                     | 原因                                                          |
| ------------------------ | ------------------------------------------------------------- |
| 业务规则和状态流转       | 归后端服务                                                    |
| 资源级的授权             | gateway 不知道数据属于谁（S6）                                |
| 读写数据库、缓存业务数据 | gateway 不保存业务状态，挂掉任何一个实例都不影响正确性        |
| 跨服务的写操作编排       | 放在拥有这件事的服务里（S8），避免 gateway 变成什么都管的服务 |
| 重试写操作               | 写操作默认不幂等，失败就如实返回                              |
| 转发大文件               | 上传和下载用对象存储的预签名链接，文件内容不经过 gateway      |

### 5.3 多个领域的数据由谁组装

不一律交给后端服务，也不一律交给端上。判断标准是：**这个组合是谁的业务概念，就由谁组装**（S13）。

| 情况                                        | 怎么判断                                                         | 谁来组装                                                             | 例子                                                              |
| ------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| A. 组合本身就是某个领域的概念               | 去掉另一部分数据，这个对象就不完整了，或者它的规则依赖那部分数据 | 这个领域的服务，由它向下读其他领域                                   | 委派卡片要显示子会话的状态和交回的报告，“卡片是什么”由委派定义    |
| B. 要跨数据筛选、排序、分页                 | 条件或排序键来自另一个领域                                       | 数据所在的服务，需要时在自己这边存一份冗余                           | 按智能体筛选会话列表：会话自己存 `agent_id`                       |
| C. 要冻结某一时刻的值                       | 要的是“当时是什么”，不是“现在是什么”                             | 拥有方在发生时存快照，这是它自己的事实                               | 一轮用了哪个 provider、模型、推理强度；派活时用的是哪条智能体定义 |
| D. 只是引用一个独立的资源来展示             | 那份资源有自己的生命周期，端上已经单独加载并跟着推送更新         | 端上：各个 data-service 分别取数，feature 的 getter 按 ID 关联       | 会话列表每一行显示智能体的头像和名字；provider 的能力目录         |
| E. 需要另一个领域的能力生成展示用的附加信息 | 和业务含义无关，只是顺便给个链接或预览                           | 拥有这个能力的模块通过 `contract` 提供，由 `flow` 拼上；或者 gateway | 文件的下载预签名链接                                              |
| F. 首屏要好几个独立领域的摘要               | 每块都独立，只是放在同一屏                                       | gateway 只读、并行地聚合，需要登记；或者端上并行发几个请求           | 首页概览：未读会话数、进行中的任务数、执行主机状态                |

配套的规则：

- 端上组装（D）的前提是对方提供批量读取接口（按一组 ID 取回多个对象），避免列表每一行单独发一次请求。
- 不要为了显示一个名字，就让拥有方去读另一个领域。只是展示用的交给端上（D），必须冻结的存快照（C），否则领域之间会无缘无故多出依赖。
- gateway 只做 E 和 F，不做任何带业务含义的过滤或判断。F 的聚合是只读、没有副作用的，写在 `gateway/aggregate/` 并登记。

### 5.4 路由分组（建议）

| 分组         | 用途                       |
| ------------ | -------------------------- |
| `/v1/...`    | 所有客户端调用的公开接口   |
| `/v1/stream` | WebSocket 推送（路径待定） |

路由不按调用方分组：沙箱和其他客户端一样调 `/v1/...`，例如注册和上报状态是 `sandbox` 模块的公开接口（`POST /v1/sandboxes/{sandbox_id}/status`）。一个接口接受哪些 `kind` 的调用方，由拥有它的模块判断（S23、S24）。

路径用中划线、小写，不用 `:action`。

### 5.5 gateway 是公共能力，转发代码由服务声明生成（S20）

gateway 不属于任何一个后端服务：只部署一套（多个副本），后面挂所有的 Kitex 服务。为了不让它变成每个服务加接口都要改的瓶颈，把 gateway 里的东西分成两类：

| 类别           | 内容                                                                                                         | 归属                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| 公共能力       | 认证得到 Principal、限流、请求体上限、严格解码、返回体、错误映射、链路追踪、访问日志、WebSocket 推送和上行流 | gateway 手写，所有接口共用                |
| 逐个接口的转发 | 这个 HTTP 路径对应哪个服务的哪个方法、请求怎么转成 RPC 请求、结果怎么转回来                                  | 提供接口的服务在自己的 proto 里声明，生成 |

服务在 proto 方法上用标准的 `google.api.http` 注解声明公开接口（第 12 节）。我们自己写的代码生成插件读这些注解，生成：

1. **gateway 的转发代码**：路由注册，以及“解码请求 → 调这个服务的 Kitex 客户端 → 写返回体”。生成的是带类型的 Go 代码，编译期检查，不是运行时的泛化调用。
2. **前端的 TS 调用代码**。
3. **Go 客户端**：给 server 以外的 Go 程序调公开接口用，例如沙箱、CLI、devtools（S25）。
4. 需要时生成 OpenAPI 文档。
5. **上行流的转发代码**：WebSocket 上行流没法用 `google.api.http` 声明，在 proto 方法上另加一种注解（形式待定），生成“收一帧 → 调这个方法 → 写回返回”的代码（2026-12-14，第一个用到的是 `conversation` 接收沙箱上报）。

加一个公开接口的流程：在服务的 proto 里加方法和注解 → 在服务里实现 → `make gen`。gateway 的手写代码不用动。

gateway 里手写的只剩公共能力：中间件、返回体、错误映射、WebSocket 推送、上传下载的签名，以及少数登记过的只读聚合（5.3 的 E、F）。

## 6. 后端服务（Kitex）

### 6.1 第一期：一个进程，多个按领域划分的 Kitex 服务

第一期只有一个后端进程（名字待定，下文暂称 `core`），里面按模块划分：账号、会话、委派、智能体、记忆、文件、沙箱等。daemon 的业务逐步迁到这里，云端的 daemon 只当执行器（S26）；会话模型具体怎么迁，见第 15 节。

**Kitex 服务按领域定义，进程只是部署单元**（S21）。Kitex 一个进程可以注册多个服务（多次调用 `RegisterService`），所以：

- IDL 按领域定义服务：`ConversationService`、`AgentService`、`MemoryService`、`SandboxRegistryService`……
- 第一期这些服务全部注册在 `core` 一个进程里，这就是单体（S9）；
- 以后要把某个领域独立部署：新建后端服务目录 `server/internal/<服务>/` 和 `cmd/<服务>`，把这个模块和它的 Kitex 服务注册搬过去。
- **原服务保留这个模块的 `contract`，实现换成“远程模块”**：`module.go` 只组装一个 `data` 适配器，适配器调新服务的 Kitex 客户端。`flow`、handler 和其他模块照旧调这个 `contract`，都不用改；IDL 和 gateway 也不用改，gateway 只是换了下游地址。

这样“先单体、后拆分”的改动只限于被拆的模块本身。

### 6.2 服务内部结构

```
server/internal/core/
├── handler/<领域>/          入口：实现生成的 Kitex 服务接口，proto ↔ 业务类型
├── consumer/<领域>/         入口：队列消息、定时任务、outbox 投递的处理器
├── flow/                    跨模块的编排，一个产品操作一个文件（第 11 节）
├── modules/<模块>/
│   ├── contract/            对外契约：接口、公开的领域类型、业务状态码
│   ├── module.go            New(Deps) 组装模块，只交出 contract 接口
│   └── internal/
│       ├── biz/<领域>/       业务规则、状态机；通过接口声明需要的存储和下游能力
│       └── data/<领域>/<适配器>/  持久化，以及对其他模块、其他服务、外部系统（如沙箱、厂商接口）的适配
└── dependencies.yaml        模块依赖清单，每条写业务理由
```

**入口和编排**（S18）：

```
handler ──┐
          ├──→ flow（跨模块编排）──→ modules
consumer ─┘
     └── 只涉及一个模块时，直接调 modules
```

- 后端服务只有两种入口：**handler** 接 Kitex 调用（gateway 转来的客户端请求，沙箱的请求也在其中；其他服务的调用）；**consumer** 接服务自己的异步机制（队列消息、定时任务、outbox 投递）。系统对外的唯一入口仍是 gateway。
- 入口只做格式转换（proto 或队列消息 ↔ 业务类型），不写业务判断。
- **一个入口包只对接一个模块**。一个操作要按顺序调两个以上模块时，写进 `flow`，handler 和 consumer 共用；只涉及一个模块的操作直接调模块，不写只做透传的 `flow` 函数。
- 一个操作原来只涉及一个模块、后来要多调一个模块时，把它挪进 `flow`，不在入口里串两个模块。这样想知道一个产品操作动了哪些模块，看 `flow` 就够了。
- 一个模块为了组装自己的对象去读另一个模块的数据（5.3 的情况 A），不算编排：由它的 `data` 层适配器调对方的 `contract`，不经过 `flow`。
- `flow` 只排步骤，不做决定：业务判断和状态机在模块里，`flow` 没有自己的表、事务、锁和中间状态。

**模块**：

- 模块之间只经过 `contract` 调用，沿用 daemon 的规则（`service → biz ← data` 在这里变成“入口 → biz ← data”：proto 只出现在入口，模块不认识 API）。
- 调用其他服务的 Kitex 客户端，包装在 `data` 层的适配器里，`biz` 只依赖自己定义的接口。
- 模块依赖必须是无环图，写进一份依赖清单并注明业务理由（例如“session 依赖 memory：组装开轮上下文时读取用户记忆”），用脚本检查和代码一致。服务之间的依赖同样无环。

### 6.3 只调用、不注册（建议）

模块之间、服务之间是**调用**，不是**注册回调**：不在 `cmd` 里把一个模块的“完成”接到另一个模块，不用进程内的 observer、`OnXxx`、构造后补依赖，也不用“注册了就异步、没注册就同步”这种两种行为。

原因：

- 进程内的回调在崩溃或发布时会丢；
- 多副本时，进程内的去重、按 key 串行都不成立；
- 控制流藏在组装代码里，读模块看不出做完之后还会发生什么；
- 下层在运行时“认识”了上层，依赖方向被悄悄倒置。

“一件事做完之后接着做什么”按顺序选：

1. 业务上不需要就删掉；
2. 同一模块内直接调用，需要在返回后做的，交给一个带超时、丢了可以接受的异步任务；
3. 下层把结果返回，由 `flow` 接着调下一个模块；
4. 上层需要时向下查询；
5. 必须跨重启送达的，走持久的通知或队列（选型待定）。

这条改变了 daemon 现在“反向协调走事件”的做法：daemon 是单进程，进程内的事件没问题；server 是多副本的，进程内的事件订阅不可靠。

### 6.4 多副本（建议）

代码在一个副本和多个副本下都必须正确。每个功能回答三个问题：

1. 别的副本需要的东西，是不是只在这个进程里？共享的事实放数据库或对象存储。
2. 两个副本同时做同一件事，谁赢？用条件写、唯一约束或业务锁裁决。
3. 进程中途没了，谁会重新触发？用户再操作、sandbox 再上报、消息重投、定时器都算。答不出时，先问丢了的后果产品能不能接受。

### 6.5 数据和事务

数据库用 PostgreSQL（S15）。

**事务的边界**（S16）：

- **事务只在 `data` 层的仓储方法里**，一个方法里开、一个方法里提交，只包同一个模块的几条写入。
- **`biz` 不控制事务**，也不由调用方把事务传进来。这和 daemon 现在的做法不同：daemon 的 `biz` 通过 `Transaction` 接口控制事务，跨模块的写入通过 `txCtx` 加入外层事务。server 不沿用。
- **跨模块的写入按顺序各自提交**，靠每一步按 ID 幂等保证可以重做（第 11 节），不用分布式事务，也不开跨模块的事务。
- **事务里不做外部 IO**：不调其他模块、其他服务、sandbox、对象存储。
- 一次写入需要可靠地触发后续时，仓储在同一个事务里写一条 outbox 记录，由后台投递（队列选型待定）。

**表的归属**：

- 每张表只属于一个模块，只有这个模块的 `data` 层能读写。别的模块要数据，调它的 `contract`，不直接查表、不跨模块 join。
- 以后拆成独立服务时，模块的表跟着走。为了方便拆，每个模块的表放在自己的 PostgreSQL schema 里（建议）。

**并发**：用条件写（`UPDATE ... WHERE status = ...`）、唯一约束、必要时仓储方法里的行锁（`SELECT ... FOR UPDATE`）裁决。不用进程内的锁。

**Redis**（2026-12-14）：用于多副本共享、可以丢的状态。第一个用到的是 `conversation` 存条目进行中的状态（逐字累计的文字），条目完成或一轮结束时写进 PostgreSQL；键只由拥有它的模块的 `data` 层读写，和表的归属一样（[云端 agent 设计](domains/cloud-agent-design.md) C16、7.2）。gateway 登记连接所在的实例也用 Redis（5.1）。

**访问方式**：沿用 daemon 的 sqlc，驱动用 pgx（建议）；迁移用 goose，迁移文件放在服务的 `migrations/`，由部署时的 k8s Job 执行（S27，13.4）。

### 6.6 例子：`sandbox` 模块（S24）

沙箱管理是 `core` 里一个普通的模块，和会话、记忆没有区别：

```
core/modules/sandbox/
├── contract/      Create、EnsureAwake、Drain、Shutdown、GetStatus、RecordStatus、IssueCredential …
├── module.go
└── internal/
    ├── biz/       沙箱的状态（starting / running / failed、idle）、休眠和回收的规则
    └── data/
        ├── persistence/   沙箱记录、加密保存的 control_key
        ├── vendor/        厂商适配：E2B、Agent37（创建、暂停、唤醒）
        └── sandboxapi/    调沙箱实现的接口：Connect 客户端，带 control_key
```

- **server 调沙箱**：沙箱实现的 `SandboxService` 对 `sandbox` 模块来说是一个下游的外部接口，和调 GitHub API 一样包在 `data` 适配器里。Connect 只出现在这个适配器内部，server 的其他部分感知不到。
- **沙箱调 server**：注册和上报状态走 `sandbox` 模块的公开接口，执行内容走负责对话和轮次的模块的公开接口，原生能力的请求交给负责推送给客户端的模块。每个模块在自己的接口里授权：调用方必须是 `kind=sandbox`，而且 `sandbox_id` 就是这个沙箱。
- **别的模块需要沙箱时**：经 `flow` 调 `sandbox` 的 `contract`。例如需要先叫醒沙箱时调 `sandbox.EnsureAwake`，和调用其他模块没有区别。具体怎么对接沙箱另行讨论。

## 7. 一次请求的路径

```
POST /v1/conversations/{id}/messages
 → nginx 层：TLS 终止，分给某个 gateway 实例
 → gateway：限流、请求体上限 → 校验账号令牌，得到 Principal → 开启根 span
            → 生成的转发代码把 JSON 解码成 ConversationService.SubmitInput 的请求，用 Kitex 客户端发出
 → core：kitexsuite 从 metainfo 取出 Principal 放进 ctx → handler 转成业务类型
         → handler 从 Principal 取出 workspace_id、user_id，作为参数传给会话模块
         → 会话模块授权（这个会话属于这个 workspace 吗）
         → 业务处理 → 返回结果，或者返回业务错误 BizStatusError(code, msg)
 → gateway：写成 {code, msg, trace_id, data}
 → 之后 core 发出“会话已更新”的推送提示 → 所有 gateway 实例
         → 持有这个用户连接的实例把提示发给客户端 → 客户端重新读取
```

## 8. 框架接入：`server/internal/framework`

`framework` 装的是**每个后端进程都要接、但和业务无关的那层代码**：把 Hertz 和 Kitex 配成我们自己的规矩（S14）。业务代码只写 handler 和 modules，不管请求怎么进来、错误怎么变成 `code`、`trace_id` 从哪来、调用方是谁。

```
server/internal/framework/
├── trace/          trace_id 的生成、放进和取出 ctx（metainfo 的透传值）
├── principal/      Principal 类型、放进和取出 ctx、metainfo 的键（随认证一起做，骨架里还没有）
├── hertzsuite/     gateway 的 Hertz server、中间件和生成代码用的 Endpoint
└── kitexsuite/     Kitex 的选项，服务端和调用方各一套
```

**`principal`**：这次请求是谁发的（字段见 9.1）。gateway 认证后写进 ctx，Kitex 调用时自动带到下游，后端的入口用 `principal.FromContext(ctx)` 取出来，把需要的字段作为参数传给模块（S23），模块和 `flow` 不直接读 ctx 里的 Principal。没有它，每个服务都得自己解析 header。

```go
func WithPrincipal(ctx context.Context, p Principal) context.Context
func FromContext(ctx context.Context) (Principal, bool)
```

**`hertzsuite`**：返回一个配好的 Hertz server，全局中间件按顺序是 `trace_id` → recover → 访问日志；每个路由的处理函数负责解析请求（JSON 请求体或 query，加上路径参数，未知字段报 100002）、调 Kitex 客户端、写返回体和错误映射。生成的转发代码只产出 `[]hertzsuite.Endpoint`，不认识 Hertz。认证中间件以后也由它提供：校验签名令牌，按令牌里的调用方种类写入 Principal。所有客户端共用这一个中间件，令牌由各自的模块签发（9.1）。gateway 只挂路由：

```go
s := hertzsuite.New(cfg)
route.Register(s, clients) // s.Mount(infov1gateway.InfoServiceEndpoints(clients.Info)...)
s.Serve(ctx)
```

**`kitexsuite`**：返回一组 Kitex 选项，每个进程一行接入：

```go
// cmd/core
opts, err := kitexsuite.Server(kitexsuite.ServerConfig{Address: cfg.Listen, ExitWait: cfg.ExitWait, Logger: logger})
svr := server.NewServer(opts...); infoservice.RegisterService(svr, handler)
// 调用方（gateway，或者服务 A 调服务 B）
opts, err := kitexsuite.Client(kitexsuite.ClientConfig{Address: "core:8888", Timeout: cfg.RequestTimeout})
cli, err := infoservice.NewClient("core", opts...)
```

它带来的好处：返回体、错误码转换、`trace_id`、认证这些约定（[架构文档](architecture.md) §3.1、§3.2）只实现一次，以后拆出的新服务接上就自动遵守；改默认超时、加限流只改一处；业务层不认识框架，以后换掉 Hertz 或 Kitex，业务层不用动。

**不放的东西**：任何业务逻辑、业务类型、某一个服务特有的路由。

**为什么放在 `internal`**：这里的 `internal` 是 Go 的可见性规则，`server/internal/framework` 能被整个 `server` module（所有后端进程）import，`server` 以外的 module 不能。所以它对所有后端服务都是公共的，接口又可以随时改，不用顾虑别的 module。等 `server` 以外的代码也要用时，把双方都要用的部分挪到根目录的 `shared` module（例如 `shared/kitexsuite`），只有 server 用的部分（gateway 的中间件、Principal 的透传）留在这里。

各个关注点的分工：

| 关注点     | gateway（`hertzsuite`）                                                     | 服务端（`kitexsuite.Server`）                                                                                                   | 调用方（`kitexsuite.Client`）                                   |
| ---------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 身份       | 校验令牌，得到 Principal，写进 metainfo 的透传值                            | 从 metainfo 取出 Principal 放进 ctx；不在这里拒绝缺少 Principal 的请求，因为有公开接口（例如 `GET /v1/info`），由入口按方法判断 | 自动带上 ctx 里的 Principal                                     |
| 链路追踪   | 生成 `trace_id`（或沿用请求头 `X-Trace-Id`），写进返回体、响应头和 metainfo | 从 metainfo 取出，写进访问日志                                                                                                  | 自动传递                                                        |
| 错误       | 业务错误转成 `{code,msg}`；超时、不可用这类传输错误转成通用的状态码         | 返回 `kerrors.NewBizStatusError(code, msg)`                                                                                     | 把业务错误还原成 `errs`，调用方用 `errors.Is` 判断              |
| 超时       | 每个路由声明自己的超时                                                      | —                                                                                                                               | `WithRPCTimeout`，可以按方法配置                                |
| 重试和熔断 | 不重试                                                                      | —                                                                                                                               | 骨架不重试；以后只对声明了可以安全重试的方法开启，加实例级熔断  |
| 服务发现   | 调下游用 Kitex 客户端                                                       | 不注册                                                                                                                          | 自己的 DNS resolver 解析 headless Service，加权轮询（第 10 节） |
| 日志       | 访问日志                                                                    | 访问日志                                                                                                                        | —                                                               |
| 退出       | —                                                                           | 优雅停机：先摘流量，再停服务（第 10 节）                                                                                        | —                                                               |

Kitex 用 `bytedance/gopkg` 的 metainfo 在调用之间透传上下文。gateway 的 Hertz 中间件用同一个包把 `trace_id`（以后还有 Principal）写进 ctx，之后由 Kitex 客户端自动带给下游。

骨架里已经验证（2026-12-13）：

- gRPC 协议下 metainfo 的持久透传值能带到下游，但**键必须全大写**（例如 `BATONAI_TRACE_ID`）：小写的键传过去是空值。Principal 的键照这个规矩起。
- `kerrors.NewBizStatusError` 的 `code`、`msg` 能经 gRPC 原样回到调用方，gateway 用 `kerrors.FromBizStatusError` 还原。
- 服务端的中间件把带码的 `errs` 转成业务错误（记 Warn），没有码的错误记完整的错误链（Error）后换成 100001；gateway 把超时转成 100006、连不上转成 100008、未知路由和方法转成 100005、panic 转成 100001。

`trace_id` 现在只走 metainfo，链路追踪（`obs-opentelemetry`，hertz-contrib 和 kitex-contrib 各有一份）等需要跨服务看耗时再接，接上后 `trace_id` 改取 span 的 ID。

## 9. 身份、返回体和错误

### 9.1 Principal

gateway 认证后得到 Principal，表示“这次调用是谁发起的”。字段（草案）：

| 字段           | 说明                                        |
| -------------- | ------------------------------------------- |
| `kind`         | 调用方的种类：`user`、`sandbox`、`service`  |
| `workspace_id` | 租户                                        |
| `user_id`      | `kind` 为 `user` 时                         |
| `sandbox_id`   | `kind` 为 `sandbox` 时：哪一个沙箱（§9.11） |

- 后端服务只信任 gateway 传下来的 Principal，以及集群内部由 `kitexsuite.Client` 生成的 `service` Principal，不接受客户端自己传的用户 ID。服务之间的网络要隔离（例如 k8s 的 NetworkPolicy），只有集群内部能直接调用 Kitex 服务。
- **授权在拥有数据的模块里做**（S23）：入口从 Principal 取出 `workspace_id`、`user_id` 等字段，作为参数显式传给模块的 `contract`，模块据此判断能不能访问这份数据。模块和 `flow` 不 import `principal`，业务代码里看得见每个操作是替谁做的。
- **服务之间直接调用**（consumer、定时任务、拆分后的远程模块）不经过 gateway，由调用方的 `kitexsuite.Client` 生成 `kind=service` 的 Principal，带上它替哪个 workspace 做事。被调方的 `kitexsuite.Server` 只接受集群内部来的 `service` 身份。

**账号自建**（S17）：用户、workspace、登录凭据和令牌由后端的账号模块负责。gateway 认证时只校验令牌，不查账号数据：访问令牌是短期的签名令牌，gateway 用公钥在进程内校验后得到 Principal；登录、刷新、吊销是账号模块的公开接口（建议）。支持哪些登录方式待定（第 15 节）。

**令牌由模块签发，gateway 用一套机制校验**（S24）：账号模块签发用户令牌（`kind=user`），`sandbox` 模块在创建沙箱时签发沙箱令牌（`kind=sandbox`，带 `sandbox_id`，即 §9.11.4 的 `BATONAI_SANDBOX_TOKEN`）。gateway 不关心令牌是谁签发的，只校验签名、取出调用方的种类和 ID。沙箱令牌的有效期、续期和吊销待定（第 15 节）。

### 9.2 返回体

沿用 [架构文档](architecture.md) §3.1：每个公开接口返回 `{code, msg, trace_id, data}`，业务失败也作为正常响应返回，前端只看 `code` 是不是 `0`。和 daemon 的区别沿用 [架构文档](architecture.md) §3.2：server 在公网上，`msg` 只是这个错误自己的说明，完整的错误链只进日志。

内部的 Kitex 调用不包这层返回体：业务错误用 Kitex 的业务错误（`BizStatusError`）表达，和传输层的错误分开。

### 9.3 业务状态码

沿用 [架构文档](architecture.md) §3.2 的六位数规则：server 用 `3` 开头的段，`300` 是基础设施，`301` 起是业务模块；新模块先在 `shared/errs` 登记前缀，登记后不改、不复用。

同一个状态码从数据层一路传到前端都不变：

```
模块定义 errs.New(code, reason, description)
 → 服务端的 kitexsuite 转成 BizStatusError(code, msg)
 → 调用方的 kitexsuite 还原成 errs（调用方可以 errors.Is）
 → gateway 写进返回体的 code
```

没有定义业务状态码的错误，用通用段的“内部错误”码。超时、实例不可用这类传输错误，由 gateway 转成通用段对应的码。

## 10. 服务发现和负载均衡

**实例列表的来源**：k8s 本身。每个后端服务配一个 headless Service 和就绪探针，pod 就绪后自动进入 EndpointSlice，进入终止状态时自动移出。服务端不调用 `Register`（Kitex 默认的 `NoopRegistry`）。

**调用方**：`kitexsuite.Client` 里放 k8s 的 resolver。起步用 DNS 解析 headless Service（直接返回所有就绪 pod 的 IP）；需要更快感知变更时，改成 watch EndpointSlice。负载均衡用 Kitex 默认的加权轮询；实例连续出错时由实例级熔断暂时跳过。

**为什么必须是 headless Service**：Kitex 的 gRPC 协议复用长连接。如果 resolver 只返回 ClusterIP，kube-proxy 按连接而不是按请求分配 pod，一个调用方的请求会长期落在同一个 pod 上，Kitex 的负载均衡不起作用。

**优雅停机**（必须配好）：

1. 收到 SIGTERM 时，k8s 开始把 pod 移出 EndpointSlice；
2. 调用方最多要等“5 秒刷新 + DNS 缓存时间”才知道；
3. 所以 pod 配 `preStop`，先等一段时间（例如 10–15 秒），这段时间继续处理请求；
4. 然后调用 Kitex 的 `Stop`，把正在处理的请求做完再退出。

**什么时候引入注册中心**：服务跨集群、有在 k8s 以外运行的服务，或者要按标签做灰度时。那时只换 `kitexsuite` 里的 resolver 和 registry，业务代码不用改。

**sandbox 不走服务发现**：`sandbox` 模块找某个沙箱是按 `sandbox_id`，通过厂商接口和它保存的沙箱 URL 找到它，是“找一个特定的实例”，不是“从一组实例里挑一个”。

## 11. 编排

一个操作要几个服务配合时，**编排放在拥有这个操作的服务里**（S8）。例如“删除一个沙箱”由负责沙箱的那一方编排，按顺序调用其他服务结算轮次、删除记录。

第一期是单体（S9），这时“拥有这个操作的服务”对应的是**后端服务的 `flow` 层**（6.2）：模块之间不直接互相编排，跨模块的编排写在 `flow`，由 handler 和 consumer 调用，模块只做自己的事。以后把某个模块拆成独立服务时，原服务保留它的 `contract`，实现换成远程适配器（6.1），`flow` 不用改；新服务自己的跨模块操作写在它自己的 `flow` 里。全局没有一个统一的调度层，gateway 也不编排。

这一层对应 dokod 的 `internal/server/` 入口包和 `server/common/`、Mattermost 的 `app` 层、Gitea 的 `services/` 层。区别是我们的 `flow` 不持有状态和业务判断：一轮执行的状态机放在会话模块里，sandbox 每上报一次，`flow` 只负责把上报交给会话模块，再按模块返回的结果调下一个模块。

编排的写法（S22，沿用 dokod 的做法）：

- **只经过模块的 `contract` 调用**：拆出去的模块也保留 `contract`（6.1），所以 `flow` 永远不直接用 Kitex 客户端。编排里不读写表，不开事务，不加锁。
- **每一步按 ID 幂等、各自提交**。需要新 ID 的，在第一步之前定下来，后面每一步都带着它。
- **用户看得到的那一步放最后**，用户永远看不到做了一半的东西。
- **失败如实返回，带上已经拿到的 ID**，由调用方重试（用户再点一次、sandbox 再上报、消息重投）。不写补偿任务，不扫表找半成品，不加持久的中间状态。
- **需要尽快确认的入口**（sandbox 的上报、webhook）先确认，确认之后的后续交给异步任务。
- 模块的流程走到一半需要别的模块先做一件事时，按顺序选：让入口先做好再把结果交给模块；或者发到模块自己的队列，由 consumer 调 `flow` 编排；或者去掉这个自动触发。

例子：删除一个沙箱

```
1. 读沙箱记录；已经删过就直接当成功（幂等）
2. 先做可能被拒绝的那一步（例如助理会话的迁移）：被拒绝时什么都还没动
3. 回收 sandbox：之后不会再有上报或唤醒写回来
4. 结算这个沙箱上还没结束的轮次
5. 删除沙箱的工作区记录、智能体安装记录
6. 最后删除沙箱记录本身：清理完之前沙箱一直可见，用户可以再删一次
```

任何一步失败就带着错误返回。用户看到沙箱还在，再点一次删除，前面做完的步骤重复执行也没有副作用。

**“每一步按 ID 幂等”的具体写法**（dokod 用到的手段）：

| 手段                                                          | 例子                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 在第一步之前定下 ID（入口生成或模块预留），后面每一步都带着它 | 创建沙箱前先生成 `sandbox_id`；配置请求创建时就预留续接用的 `input_id`         |
| 唯一键冲突后读回已有的记录，按归属和状态决定算成功还是拒绝    | 同一个用户、同一个 ID 再建一次返回已有的那条；别人的 ID 拒绝；已删除的不能复活 |
| 按业务 ID 去重，重复就返回第一次的结果                        | 续接会话时按 `input_id` 去重；sandbox 的上报按 `(journal_id, seq)` 去重        |
| 记一个“已完成”的标记，下次在入口直接返回                      | 续接结果记回配置请求后，再触发一次在第一步就返回                               |
| 用确定的规则推出 ID，重复推导得到同一个                       | 一轮的执行尝试 ID 由 `(run_id, 序号)` 推出                                     |
| 状态条件写：只在特定状态下才流转                              | “暂停 → 唤醒中”这种条件更新                                                    |
| 已经不存在就当作成功                                          | 删除                                                                           |

注意：按 ID 幂等保护的是“同一次编排里某一步被重做”，不是“用户发了两次请求”。ID 在请求里新生成时，用户重复点“创建”会得到两份；命令默认不幂等（[架构文档](architecture.md) §4.3），请求结果没确认时由前端补查。

**每个编排都要回答：失败了，谁会再触发一次？** 可能是用户再操作、sandbox 再上报、消息重投、定时器到点。答不出来的，要么让它可以被重新触发，要么评估丢了的后果产品能不能接受，并把结论写在代码注释里（例如“两个请求同时为同一个用户建第一个沙箱，可能多建一个，可以接受”）。

刻意不做的：编排日志、补偿操作、持久的中间状态、扫表找半成品、在编排里加锁。

## 12. IDL 和代码生成

```
proto/batonai/
├── <领域>/v1/
│   ├── <领域>_service.proto     公开接口：方法上带 google.api.http 注解，由这个领域负责
│   └── <领域>_internal.proto    只给其他服务调用的内部接口，不带 HTTP 注解，gateway 不暴露
├── sandbox/v1/、sandbox/<kind>/v1/  server ↔ 沙箱的契约（§9.11）。server 实现的服务（`SandboxRegistryService` 等）和其他公开接口一样带 google.api.http；
│                                  沙箱实现的 `SandboxService` 用 Connect，生成代码在 shared/gen，只被 sandbox 模块的适配器引用（S25）
├── daemon/v1、lab/v1            现有的，不变
└── info/v1                     第一个领域：`InfoService.GetInfo`（`GET /v1/info`），替换了原来 Connect 的 `server/v1`
```

公开接口的写法：

```proto
service ConversationService {
  rpc RenameConversation(RenameConversationRequest) returns (Conversation) {
    option (google.api.http) = { patch: "/v1/conversations/{conversation_id}" body: "*" };
  }
}
```

- **公开和内部按服务分开声明**（S20）：带 HTTP 注解的方法和它用到的消息就是对外契约，客户端直接看到服务的 proto 消息，gateway 不另定义一套再转换。对外契约用 `buf breaking` 检查兼容性；`*_internal.proto` 早期不保证兼容，调用方和服务方在同一个改动里一起改。
- **注解用标准的 `google.api.http`**（S20）：转发代码由我们自己的插件生成（5.5），不需要 hz 的私有注解。用标准注解，现成的 OpenAPI 和 TS 工具都能直接用。hz 只剩 Hertz 框架本身，不用来生成代码。
- **对外 JSON 用 proto 字段名**（S20）：生成的转发代码用 protojson 的 `UseProtoNames`，对外的 key 是下划线，和 [架构文档](architecture.md) §3.1 一致；前端照旧由 data-service 改成驼峰。
- **生成物**（命令见 13.4）：`kitex` 生成消息类型、服务接口和客户端；我们的插件生成 gateway 的转发代码，以后再加前端的 TS 调用代码（消息类型用 protobuf-es）和 server 以外用的 Go 客户端（S25）。前端的传输只出现在 infra 和 data-service，从 Connect 换成 REST 的影响限制在这两层。
- 代码生成只用“生成类型”的部分，不用项目骨架：`kitex` 不带 `-service` 参数，`main.go` 和 handler 按我们的结构手写。
- 已验证：Kitex 能处理引用 `google/api/annotations.proto` 的文件，和我们的插件共用 `proto/google/api/` 那份定义。Kitex 默认生成的不是 `proto.Message`（它自带的 prutal 编解码），gateway 要用 protojson，所以用 protoc 模式（`KITEX_TOOL_USE_PROTOC=1`）生成标准的 protoc-gen-go 类型（13.4）。

## 13. 代码组织和部署

### 13.1 Go 代码

```
server/                          唯一的后端 Go module（S10）
├── go.mod
├── cmd/
│   ├── gateway/                 组合根：构造 Hertz、挂载路由、创建各个 Kitex 客户端
│   ├── core/                    组合根：构造各模块、注册各个领域的 Kitex 服务（6.1）
│   └── migrate/                 执行迁移，部署时由 k8s Job 运行（13.4；第一个用数据库的模块再加）
├── sqlc.yaml                    每个模块一段，引擎 postgresql（13.4；同上）
├── gen/                         生成的代码，禁止手改
│   ├── kitex_gen/               kitex 的输出：消息类型、服务接口、客户端
│   └── gateway/                 我们的插件生成的转发代码，每个服务一个文件
└── internal/
    ├── framework/               框架接入，所有进程共用（第 8 节）
    │   ├── trace/
    │   ├── principal/
    │   ├── hertzsuite/
    │   └── kitexsuite/
    ├── infra/<能力>/             有状态、有生命周期的底座：store（数据库和事务）、blob（对象存储）、
    │                              redis、queue …（沿用 daemon 的 infra 概念）
    ├── gateway/
    │   ├── route/               挂载生成的路由，挂 hertzsuite 提供的认证中间件；不按调用方分组（S24）
    │   ├── push/                WebSocket：连接管理、“哪个用户连在哪个实例上”的登记、收到推送提示后转发
    │   └── aggregate/           登记过的只读聚合（5.3 的 F，很少）
    └── core/                    后端服务的实现（6.2）
        ├── handler/<领域>/
        ├── consumer/<领域>/
        ├── flow/
        ├── modules/<模块>/{contract/, module.go, internal/{biz,data}/}
        ├── migrations/          这个服务的迁移：按编号排列的 *.sql，加一个用 go:embed 嵌入它们的 Go 文件（13.4）
        └── dependencies.yaml
```

要点：

- proto 生成的类型只出现在入口（handler、consumer）、gateway，以及调用其他服务的 `data` 适配器里，模块的 `contract` 和 `biz` 不认识任何 proto。
- gateway 和后端之间唯一的连接是 `gen/kitex_gen`。gateway 看不到后端的实现，后端拆成多个进程也不影响它。
- 模块调用另一个服务和调用另一个模块是同一种写法：都在自己的 `data` 层包一个适配器，`biz` 只依赖自己定义的接口。拆服务时被拆的模块在原服务里变成远程模块（6.1），调用方不用改。
- 每个服务独立构建镜像，`cmd/<服务>` 只编译它用到的包；CI 按改动的路径决定测试和构建哪些服务；依赖版本全后端统一。

依赖规则见 13.2。

**依赖注入（建议）**：继续用 daemon 现在用的 goforj/wire（`cmd/<服务>/wire.go`），和仓库现状保持一致。

**`shared` 补包（建议）**：`clock`、`idgen`、`safego`、`trace` 现在在 `daemon/internal/shared`，server 引用不到。它们是不保存状态的纯工具，挪到根目录的 `shared` module，daemon 和 server 共用。daemon 这边只是机械地替换 import 路径。

原来的 `server/internal/{config,httpserver,info,rpc}` 骨架（Connect 的 `GetInfo`）已经删除，由 `core` 的 `info` 模块和 `gateway` 替换。

**新增一个公开接口要改的地方**（以“给会话改标题”为例）：

| 步骤 | 位置                                                       | 内容                                                                                                              |
| ---- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1    | `proto/batonai/conversation/v1/conversation_service.proto` | 加 `RenameConversation`，带 `google.api.http` 注解                                                                |
| 2    | `make gen`                                                 | 生成 `gen/kitex_gen`、`gen/gateway` 和前端的消息类型                                                              |
| 3    | `core/modules/conversation/`                               | contract 里加方法和业务状态码（码段在 `shared/errs` 登记，跑 `make gen-codes`）；biz 写规则；data 写持久化        |
| 4    | `core/handler/conversation/`                               | 实现 `RenameConversation`：proto → 业务类型，调模块的 contract，结果转回 proto。只涉及会话一个模块，不经过 `flow` |
| 5    | `server/internal/gateway/route/`                           | 新的服务才要改：在 `Clients` 加客户端，挂上生成的 `XxxServiceEndpoints`；已有服务加方法不用改                     |
| 6    | `packages/data-service/`                                   | 按前端的分层规则接进 data-service（TS 调用代码等第一个前端调用方出现时再生成）                                    |

### 13.2 规则和检查（S19）

单 module 时编译器不会阻止服务之间、层之间互相 import，所以规则由 `goarch` 检查。`goarch` 是仓库现有的架构检查工具（`devtools/internal/archcheck`，`make arch-check`，包含在 `make check` 里），daemon 的规则（`GO-LAYER-*`、`GO-DIR-*` 等）已经在用。server 的规则在 `rules_server.go` 和 `rules_server_deps.go`，测试在 `rules_server_test.go`，编号 `GO-SRV-*`，报错时指回本节。

下文的“服务目录”指 `server/internal/` 下除 `framework`、`gateway`、`infra` 以外的目录，第一期只有 `core`。

import 白名单约束的是 `server/internal` 和 `server/gen` 里的包。仓库外的包另有规定：`contract`、`biz`、`flow` 只能用标准库（`database/sql` 除外）和 `shared`（`shared/gen` 除外）；入口不能用 `database/sql`、数据库驱动和 Hertz；`data`、`module.go` 的第三方包不限（例如 pgx）。沙箱和 daemon 的协议代码在 `shared/gen`，只能出现在 `data` 适配器和 `module.go` 里（S25）。

| 编号      | 规则                                                                                                                                                                                                                                                                                                                                                                                              | 检查方式                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| GO-SRV-01 | **目录结构**：服务目录下只能有 `handler/<领域>/`、`consumer/<领域>/`、`flow/`、`modules/<模块>/`、`migrations/`（不能有子目录）、`dependencies.yaml`；`handler/`、`consumer/` 根目录不放 Go 文件，入口包放在 `<领域>/` 下（可以有子包）；模块里只能有 `contract/`、`module.go`、`internal/{biz,data}/`，以及测试文件                                                                              | 遍历目录                      |
| GO-SRV-02 | **入口的依赖**：handler 和 consumer 只能 import `gen/kitex_gen`、本服务的 `flow`、本服务模块的 `contract`、`framework/principal`，以及自己这个入口包和它的子包                                                                                                                                                                                                                                    | import 白名单                 |
| GO-SRV-03 | **一个入口包只对接一个模块**：`handler/<领域>` 或 `consumer/<领域>` 连同它的子包（所有非测试文件合起来）最多 import 一个模块的 `contract`。要用第二个模块，写进 `flow`                                                                                                                                                                                                                            | 按包统计 import 的 `contract` |
| GO-SRV-04 | **flow 的依赖**：只能 import 本服务模块的 `contract` 和 `flow` 自己的子包。不能 import `gen`、`infra`、`principal`、Kitex、Hertz、数据库驱动、入口，所以它碰不到 proto，也开不了事务                                                                                                                                                                                                              | import 白名单                 |
| GO-SRV-05 | **模块各层的依赖**：`contract` 只能 import 本服务其他模块的 `contract`；`biz` 只能 import 本模块的 `contract`；`data` 可以 import 本模块的 `contract` 和 `biz`、`infra/*`、本服务其他模块的 `contract`、`gen/kitex_gen`（调其他服务）；`module.go` 可以 import 本模块的内部包、`infra/*`、其他模块的 `contract`；mock 包 `contract/<模块>test` 可以 import 本模块的 `contract` 和第三方的 mock 库 | import 白名单                 |
| GO-SRV-06 | **模块之间只经过 contract**：不能 import 其他模块的 `module.go` 所在的包或 `internal`。`cmd` 只 import 模块的 `module.go` 所在的包，Go 的 `internal` 规则本身就不让它碰模块的 `internal`                                                                                                                                                                                                          | import 检查                   |
| GO-SRV-07 | **模块依赖无环，并且和清单一致**：模块之间的 import 关系必须是无环图；每条依赖都要登记在服务的 `dependencies.yaml` 里并写明业务理由；登记了但代码里已经没有的依赖、重复的条目也报错                                                                                                                                                                                                               | 由 import 建图，和清单对比    |
| GO-SRV-08 | **事务只在仓储里**（S16）：只有模块的 `internal/data`、`module.go` 和 `cmd` 能 import `infra/store`                                                                                                                                                                                                                                                                                               | import 检查                   |
| GO-SRV-09 | **服务之间隔离**：一个服务目录不能 import 另一个服务目录或 `gateway`；服务之间只经过 `gen/kitex_gen` 的客户端                                                                                                                                                                                                                                                                                     | import 检查                   |
| GO-SRV-10 | **gateway 的依赖**：只能 import `gen/*`、`framework/*`、`infra/*`（`infra/store` 除外），不能 import 任何服务目录                                                                                                                                                                                                                                                                                 | import 检查                   |
| GO-SRV-11 | **framework 和 infra 不认识业务**：两者都不能 import 服务目录、`gateway` 和 `gen`；`framework` 也不能 import `infra`                                                                                                                                                                                                                                                                              | import 检查                   |
| GO-SRV-12 | **`gen/` 只放生成的代码**：`server/gen/` 下每个 Go 文件都要有 `// Code generated ... DO NOT EDIT.` 的文件头                                                                                                                                                                                                                                                                                       | 读文件头                      |
| GO-SRV-13 | **`migrations/` 只嵌入 SQL**：服务的 `migrations` 包只能 import `embed`（测试文件除外）；服务里的其他包也不能 import 它，只有 `cmd/migrate` 用（由 GO-SRV-02、04、05 的白名单保证）                                                                                                                                                                                                               | import 白名单                 |

`dependencies.yaml` 的格式：每个模块下列出它依赖的模块和业务理由。

```yaml
session:
  memory: 组装开轮上下文时读取用户记忆
```

`gen/`、`cmd/` 不受 GO-SRV-02 到 GO-SRV-11、GO-SRV-13 约束：生成的代码由生成器负责，组合根可以 import 任何包。测试文件同样受 import 规则约束，只有 GO-SRV-03 和 GO-SRV-07 不统计测试文件。mock 包只能在测试文件里 import，生产代码 import 由现有的 GO-DIR-02 报错。一个模块只写 `模块名:`、下面没有依赖，表示它不依赖其他模块。

**查不出来、靠评审的规则**：

- 入口不写业务判断，只做格式转换和调用；
- `flow` 只排步骤，不做业务判断，不保存中间状态，一个产品操作一个文件；
- `flow` 里的操作至少涉及两个模块，不写透传函数（`flow` 通过结构体字段调用模块，单看 import 判断不出来，以后需要时用 `go/types` 做精确检查）；
- 编排每一步按 ID 幂等，并且回答“失败了，谁会再触发一次？”（第 11 节）。

### 13.3 部署

```
deploy/
└── k8s/charts/batonai/
    ├── templates/gateway.yaml         Gateway、HTTPRoute（nginx 层）
    ├── templates/hertz-gateway.yaml   Hertz gateway 的 Deployment 和 Service
    └── templates/<服务>.yaml           后端服务的 Deployment 和 headless Service
```

不提供本机开发环境（S11）。部署目录的细节等确定用哪朵云之后再定。

### 13.4 工具（S27）

代码生成、检查、构建、脚手架和 CI 已经随 server 骨架落地；数据库一节等第一个用数据库的模块一起做（`infra/store`、goose、sqlc、`cmd/migrate`）。和最初的计划相比有这些变化：

- Kitex 用 protoc 模式，所以要装 protoc，版本固定为 37.0（生成的文件头会写进 protoc 的版本，版本不一致生成物就会不同）。`scripts/gen-proto.mjs` 开头检查版本，CI 从 GitHub release 下载同一版本。
- Kitex 只能在 `server/gen` 目录下用默认输出路径运行：换了输出路径，它传给 protoc 的文件路径会带 `../`，protoc 拒绝。所以生成目录叫 `kitex_gen`，脚本把 `server/go.mod` 里的 Kitex 编译到 `.tools/bin` 再运行，版本仍然跟着 `go.mod` 走。
- buf 用 npm 的 `@bufbuild/buf`（已经是开发依赖），脚本把 `node_modules/.bin` 加进 PATH；插件用 `go run -C ../devtools` 运行，不用单独安装。
- 插件现在只产出 gateway 代码。TS 调用代码和 Go 客户端等有了第一个调用方再加：Go 客户端还有一个问题要先解决，它的类型在 `server/gen` 里，server 以外的 module 引用不到。前端现在照旧只生成消息类型。
- 脚手架不改 wire：wire 不允许有用不上的 provider，新模块还没被 handler 用到，所以由写 handler 的人自己登记。

**代码生成**

| 工具                               | 做法                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make gen`（唯一入口）             | `scripts/gen-proto.mjs` 按顺序：检查 protoc 版本 → `buf lint` → 照旧生成 daemon、lab、sandbox 的 Go 代码（Connect）→ 用 Kitex 生成 server 各领域的代码到 `server/gen/kitex_gen` → 用我们的插件生成 gateway 的转发代码 → 用 protoc-gen-es 生成前端的消息类型。`pnpm gen:proto` 调用 `make gen`                                                                                                                         |
| 生成插件 `protoc-gen-batonai-http` | 放在 `devtools/cmd/`，用参数 `target` 选择产出，现在只有 `gateway`。生成时检查：服务只能写在 `*_service.proto`（每个方法都带 `google.api.http`）或 `*_internal.proto`（都不带）；只支持一元方法；不用 `additional_bindings`、`response_body`；`body` 只能是空或 `*`，GET、DELETE 不能带；路径以 `/v<n>` 开头，用小写和中划线，变量只能是单个标量字段，不用 `:action`；同一个“方法 + 路径”不能绑两次。不符合就生成失败 |
| Kitex                              | 写进 `server/go.mod` 的 `tool`，版本跟着 `go.mod` 走。用 protoc 模式，不带 `-service`，只生成类型、服务接口和客户端                                                                                                                                                                                                                                                                                                   |
| `google.api.http` 的定义文件       | `annotations.proto`、`http.proto` 放进仓库的 `proto/google/api/`，不从 BSR 拉：Kitex 自己调 protoc，需要磁盘上有这两个文件，离线也能生成。这个目录不做 `buf lint`，也不生成 Go 代码（Go 一侧用 `google.golang.org/genproto/googleapis/api/annotations`）                                                                                                                                                              |
| 前端的生成范围                     | 由脚本传入 daemon 和 server 的领域目录，排除 `*_internal.proto`：前端看不到内部接口                                                                                                                                                                                                                                                                                                                                   |

**检查**（都进 `make check`）

| 工具           | 做法                                                                                                                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 生成物是否最新 | `scripts/generated-check.mjs` 加 `proto`：跑 `make gen`，对比 `server/gen`、`shared/gen`、`packages/proto`，有差异就失败（现在 wire 和 sqlc 有这项检查，proto 没有）                                                            |
| proto 兼容性   | `scripts/proto-breaking.mjs` 从只查 `batonai/server/v1` 改为查 server 的所有领域目录（`proto/batonai/` 下除 `daemon`、`lab`、`sandbox` 以外的目录），用 `--exclude-path` 跳过 `*_internal.proto`。`sandbox/` 留到对接沙箱时再定 |
| 模块索引       | `scripts/gen-index.mjs` 加上 server 的业务模块：契约 `server/internal/<服务>/modules/<模块>/contract/`，实现 `internal/`，读法和 daemon 的业务模块相同；`framework`、`infra` 沿用 `<包>.go` 加 `<包>impl/` 的读法               |
| 业务状态码     | `scripts/codes` 已经扫描 server；“状态码只能定义在 `contract` 里”这条从 daemon 的模块扩展到 server 的模块                                                                                                                       |
| 死代码         | `deadcode.yaml` 的生成物目录加上 `server/gen`                                                                                                                                                                                   |

**数据库**

| 工具     | 做法                                                                                                                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| sqlc     | 新建 `server/sqlc.yaml`，引擎 postgresql，每个模块一段，查询写在模块的 `internal/data/persistence/queries.sql`，schema 指向服务的 `migrations/`。sqlc 加进 `server/go.mod` 的 `tool`；`make sqlc`、`sqlc-check` 加上 server |
| 迁移文件 | 每个后端服务一个 `server/internal/<服务>/migrations/`，编号全局有序；文件名带模块名（如 `0003_memory_entries.sql`），一个文件只改那个模块的 schema。同目录一个 Go 文件用 `go:embed` 嵌入它们（GO-SRV-13）                   |
| 迁移工具 | goose：纯 SQL 文件，可以嵌入二进制，在 PostgreSQL 上用会话级的咨询锁（advisory lock）防止几个实例同时迁移。daemon 自己写的 `migrate` 包是按 SQLite 和单进程写的，不搬过来；atlas 是声明式的，现在用不上                     |
| 执行时机 | 不在服务启动时跑：多副本会同时跑。部署时先由 k8s Job 运行 `cmd/migrate` 跑完迁移，再滚动更新服务。迁移只做新旧版本都兼容的改动（先加新的，确认旧代码不再用之后再删），因为滚动更新期间两个版本同时在跑                      |

**构建、骨架和 CI**

| 工具         | 做法                                                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Makefile     | `build-server` 把 `server/cmd/*` 每个服务各编译一个二进制（`bin/gateway`、`bin/core`，以后加 `bin/migrate`）；删除 `run-server`（S11）；`wire` 对 `server/cmd/*` 逐个生成                     |
| 新模块脚手架 | `make new-server-module SERVICE=core NAME=memory`：建好 `contract/`、`module.go`、`internal/{biz,data}/`，在 `dependencies.yaml` 加一个空条目；生成后能直接通过 `goarch`。不登记 wire（见上） |
| CI           | `.github/workflows/go.yml`：装固定版本的 protoc，跑 `make check`；PR 上以目标分支为基准跑 proto 兼容性检查（`PROTO_BASE=origin/<目标分支>`）                                                  |

## 14. 词汇

新增的词，同时登记在 [架构文档](architecture.md) §9.8：

| 意思                                                    | 统一的词                                       | 不再用的说法                      |
| ------------------------------------------------------- | ---------------------------------------------- | --------------------------------- |
| 唯一的对外入口服务（Hertz）                             | gateway                                        | API server、BFF、网关服务         |
| 证书、分流、防护这一层                                  | nginx 层                                       | 反向代理层、接入层                |
| 认证后的调用方身份                                      | `principal`（Principal）                       | `identity`、`caller`、`user_info` |
| 调用方的种类                                            | `principal.kind`：`user`、`sandbox`、`service` | —                                 |
| 只存在于一个进程的内存里                                | 进程内（in-process）                           | 本地（指这个意思时）              |
| 部署在客户自己的机器或机房                              | 私有化部署（self-hosted）                      | 本地部署                          |
| 用户自己的电脑（相对于云端 sandbox）                    | 本机（on-device）                              | 本地（指这个意思时）              |
| 调用 server 公开接口的一方：桌面端、web、CLI、沙箱      | 客户端                                         | 回调（指沙箱调 server 时）        |
| 一个后端进程和它在 `server/internal/` 下的目录          | 后端服务                                       | 服务（单独用、有歧义时）          |
| IDL 里定义、注册到进程里的一组 Kitex 方法               | Kitex 服务                                     | 服务（单独用、有歧义时）          |
| gateway 里和具体服务无关、所有接口共用的能力            | 公共能力                                       | 平台能力                          |
| 带 `google.api.http` 注解、经 gateway 暴露的方法        | 公开接口                                       | 公开 API、外部接口                |
| `*_internal.proto` 里只给其他服务调用的方法             | 内部接口                                       | 内部 RPC（指这个意思时）          |
| 和业务无关的框架接入代码（`server/internal/framework`） | framework                                      | platform、rpc（指这个意思时）     |
| 沙箱里只执行、不存业务数据的 daemon 入口                | 执行器（executor）                             | 云端 daemon（指这个意思时）       |
| 执行器进程的一次启动                                    | 执行器实例，`instance_id`、`started_at`        | `stream_id`、`open_no`            |
| 执行器按会话给执行事件编的号                            | 上报序号，`report_seq`                         | 全局序号                          |
| 两种推送                                                | 提示、增量                                     | —                                 |

“本地”有歧义，在设计和代码里都不单独使用。

## 15. 待定

| 事项                       | 现状和倾向                                                                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 部署在哪朵云               | 已定（2026-12-14）：腾讯云广州，对象存储用 COS；沙箱在海外（E2B、Agent37），沙箱到 server 的跨境链路接受（[云端 agent 设计](domains/cloud-agent-design.md) C5）                                                    |
| 消息队列                   | 未定。候选 Kafka、RocketMQ、NATS、云上的 SQS/SNS。第一期单体可以先用数据库实现事务性 outbox 和任务队列                                                                                                             |
| 和沙箱方案对齐             | 已对齐（1.1，S24–S26）                                                                                                                                                                                             |
| 执行层自建还是复用 dokod   | 已定：自建 `sandboxes/` 模块（§9.11）                                                                                                                                                                              |
| 会话模型的迁移             | 已定（2026-12-14）：[云端 agent 设计](domains/cloud-agent-design.md)。server 新增 `conversation`、`sandbox`（期 1）、`agent`、`memory`（期 2）、`delegation`（期 3）；执行器只留 `agentrun`、provider 和 `process` |
| 对接沙箱                   | 已定（2026-12-14）：[云端 agent 设计](domains/cloud-agent-design.md) 第 5–7 节。server 怎么发现执行器或沙箱已经死了，暂缓，以后再讨论                                                                              |
| 沙箱令牌                   | 由 `sandbox` 模块签发（9.1）。有效期、续期和吊销待定：沙箱休眠很久后醒来，令牌可能已经过期                                                                                                                         |
| 后端服务的名字             | 暂称 `core`                                                                                                                                                                                                        |
| 账号的登录方式             | 账号自建（S17）。支持哪些登录方式（邮箱密码、邮箱验证码、GitHub、Google 等）、令牌的有效期和吊销方式待定                                                                                                           |
| 沙箱的粒度                 | 已定：每个云端工作区一个沙箱（§9.11.1）                                                                                                                                                                            |
| 代码和 provider 凭据的来源 | provider 凭据已定：在沙箱里登录，登录态跟着沙箱走（§9.11.9）；代码仓库是否只支持 git 待定                                                                                                                          |
| daemon 的去留              | 已定：在云端，daemon 跑在沙箱里，只当执行器（S26）；本机桌面端的 daemon 不变                                                                                                                                       |
| 开发和自测                 | 暂不考虑（S12）                                                                                                                                                                                                    |
| 实现时要补的工具           | 已定（S27，13.4）                                                                                                                                                                                                  |
| 实现前要验证的几点         | metainfo 透传和 `google/api/annotations.proto` 已经在骨架里验证（第 8 节、第 12 节）。还剩 NGF 下 WebSocket、按路由超时、请求体上限（第 4 节），等确定部署再验证                                                   |
| 骨架以后的框架工作         | Principal 和认证中间件（随账号模块）；链路追踪接 OTel；数据库工具（随第一个用数据库的模块）；TS 调用代码和 Go 客户端（随第一个调用方）                                                                             |

## 16. 讨论记录

2026-12-12 至 2026-12-13 的讨论，按顺序：

- **参考 dokod**：读了 dokod 的 server 架构。借鉴的点：server 决策、sandbox 执行；模块里没有面向 API 的层，入口层负责协议转换和编排；只调用、不注册；事务只在仓储里，跨模块各自提交；推送只是提示；禁止扫表的后台循环；依赖清单写明业务理由并用脚本检查。
- **为什么不用 Kratos**：dokod 用 Kratos 只用到了“proto 生成 REST 接口 + 中间件链 + 日志”。Kratos 最有价值的是服务注册、发现和治理，而它没有 TS 客户端（它的路线图里这一项没完成）。
- **为什么服务之间用 Kitex**：后端会拆成多个独立服务（S2），需要服务治理。Kitex 的 Suite 机制适合承载我们的定制，业务错误和传输错误分开，负载均衡、熔断、重试都很完善。
- **为什么对外用 Hertz 而不是 Kratos**：Kitex 已经确定，Hertz 和它是同一个组织出品，中间件写法、代码生成方式和链路追踪是一套，只学一个体系。代价是 Hertz 不基于 `net/http`，也没有 TS 客户端生成，用 adaptor 和自写的生成插件补上。选 Kratos 的理由（标准的 `google.api.http` 注解、`net/http` 生态、能照搬 dokod）对我们不是硬需求；后来转发代码改由自己的插件生成，标准注解也用上了（第 12 节）。
- **为什么要 nginx 层**：nginx 只理解网络，Hertz 理解请求的含义。证书、分流、防护交给 nginx 层；认证、翻译、返回体、推送交给 Hertz。
- **为什么不引入注册中心**：所有服务都在一个 k8s 集群里，k8s 的 EndpointSlice 就是实例列表，不用多运维一个组件。
- **为什么单 module**：先选了每个服务一个 module，权衡后认为在单仓库里收益不大（依赖版本独立的好处，抵不过共享代码和镜像构建的麻烦），改回单 module，隔离靠目录和检查脚本。
- **多个领域的数据由谁组装**：最初写的是“默认由后端服务拼好”。讨论后改为按领域判断：组合是谁的业务概念就由谁组装，分成六种情况（5.3）。
- **编排怎么保证可以重做**：dokod 没有编排框架、saga 或补偿日志，靠每一步按 ID 幂等加上失败如实返回、由触发方重做。由此加了“失败了，谁会再触发一次？”这个必答问题（第 11 节）。dokod 的编排是 `dokod-server` 进程里的一层代码（`internal/server/`），不是独立服务；我们把它的 HTTP 部分拆给 gateway，编排部分起初对应后端服务的 handler 层，后来改为单独的 `flow`（S18）。
- **gateway 是公共能力**：上一版按领域在 gateway 里手写 handler，每个服务加接口都要改 gateway，服务多了它会成为瓶颈。改为服务在自己的 proto 里声明公开接口，gateway 的转发代码生成；公开接口直接用服务的 proto 消息，内部接口放 `*_internal.proto`（5.5、第 12 节）。
- **框架接入的包名**：原先叫 `rpc`，容易被理解成“内部 RPC 接口”，改名 `framework`。它放在 `server/internal` 下是 Go 的可见性规则，对所有后端进程都是公共的；等 sandbox 的执行服务也要用时再挪到 `shared`（第 8 节）。
- **开源项目的编排层**：看了 Gitea、Mattermost、eShop、gomall、go-zero-looklook、Kratos beer-shop。编排放在拥有方的服务层是主流（Gitea `services/`、Mattermost `app`、eShop 的 Ordering），单独建编排服务的只有教学项目 gomall。事务只在 store 里的是 Mattermost，和我们（S16）一致；Gitea 用 ctx 传事务、跨域一个大事务，和 daemon 现在一样，边界模糊、拆不了服务。没有一个项目用 saga，也没有一个把可靠投递做完整。
- **入口和 flow**：编排原先写在 handler 里，但队列消息和定时任务也要触发同样的编排，不应该反过来调 Kitex handler。所以拆成 handler、consumer 两种入口加一层 `flow`；`flow` 只放跨模块的操作，不一律经过（S18），规则由 `goarch` 强制（S19）。
- **和沙箱方案对齐**：§9.11 让完整的 daemon 在沙箱里保存业务数据，server 经代理调 daemon、用 WSS 连进沙箱取内容，这和 S1 冲突。定下来：云端的 daemon 只当执行器，内容由沙箱上报（S26）。上一版为沙箱在 gateway 里开了专门的路由组、认证中间件和 Connect 转发，讨论后全部去掉：server 不为沙箱做特殊处理，沙箱管理是一个普通模块，沙箱进程是一种客户端（S24、S25）。
- **实现时要补的工具**：消息队列、云、outbox、账号先不动，先把工具定下来：`make gen` 一个入口，`google.api.http` 的定义文件放进仓库，迁移用 goose 并由部署时的 Job 执行，加 Go 的 CI（S27，13.4）。服务目录因此多了 `migrations/`，`goarch` 加了 GO-SRV-13。

## 17. 附录：开源项目的编排做法

2026-12-13 读代码调研，用来校验第 11 节和 6.5 的取舍。

| 项目                         | 编排放在哪                                                                                   | 事务                                                            | 写到一半失败了怎么办                                                                 | 必须做完的后续怎么保证                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| dokod                        | `internal/server/` 的入口包和 `server/common/`，和 HTTP 接入在同一层；模块不能 import 这一层 | 只在仓储方法里，跨模块各自提交                                  | 每一步按 ID 幂等，用户看得到的一步放最后，失败如实返回、由触发方重做                 | 上报按 `(journal_id, seq)` 去重、水位线推进；后续交给异步任务，丢了由下一次上报或用户操作带过去 |
| Gitea                        | `services/*`，可以调用其他 service 和多个 model                                              | 经 ctx 传递，内层自动加入外层；“删除仓库”一个事务覆盖约 45 张表 | 数据库部分整体回滚；提交后清理文件失败只记一条通知，不重试                           | webhook 先写 `hook_task` 表，进程启动时扫描补发；其他通知是进程内的 observer，崩溃即丢          |
| Mattermost                   | `app` 层（`*App`）；`api4` 负责鉴权，store 不 import app                                     | 只在 store 方法内部开，store 接口上没有事务参数                 | 不回滚：删除团队先打删除标记再逐步清理，重跑能接着清；“创建帖子”写属性失败时补偿删帖 | `Srv().Go` 是进程内 goroutine，崩溃即丢；只有 Jobs 表持久，但入队和业务写入不在同一个事务       |
| eShop（.NET 官方示例）       | 拥有订单的服务用订单状态机推进，服务之间靠事件协作；BFF 只拼读取的数据                       | 每个命令一个单库事务，集成事件写在同一个事务里（outbox）        | 用业务顺序避免补偿：支付成功后才扣库存，失败时只要取消订单                           | outbox 没有补发器，发送失败的事件没人再发；消费方出错也确认消息                                 |
| gomall（CloudWeGo 教学示例） | 专门的 checkout 编排服务，同步串起 7 步                                                      | 只有单个服务内的单库事务                                        | 直接返回错误；没有幂等和补偿，扣款失败后订单停在 `placed`、购物车已清空              | 邮件用 Core NATS，发送错误被忽略                                                                |
| go-zero-looklook             | api 层和 rpc 层都在编排，服务之间平级互调                                                    | 单库事务 + 乐观锁                                               | 状态机守卫加上消费失败重试                                                           | 写库和发 Kafka 之间没有 outbox，发送失败只记日志；延迟关单用 asynq                              |
| Kratos beer-shop / examples  | BFF（interface）层；下单流程没实现                                                           | `biz` 通过 `InTx` 接口控制、ctx 传事务，和 daemon 现在一样      | 没有示例                                                                             | 消费方出错直接 `log.Fatal`                                                                      |

**印证了的取舍**：

- 编排放在拥有方的服务层是主流（S8）。单独建编排服务的只有教学项目 gomall；BFF 只拼读取的数据，不编排写操作。
- 事务只在仓储里（S16），和 Mattermost、dokod 一致。Gitea 那种 ctx 传事务、跨域一个大事务写起来最省事，但领域边界模糊，拆不了服务。
- 没有一个项目用 saga 或分布式事务，都是三种手段的组合：状态机守卫；用业务顺序避免补偿；让每一步可以重复执行。
- 进程内的回调（Gitea 的 notifier、Mattermost 的 `Srv().Go`）崩溃即丢，印证了“只调用、不注册”（6.3）。

**它们共同的缺口**：没有一个把可靠投递做完整，要么不落表，要么落了表没人补发，要么消费出错也确认消息。我们要自己补上（建议，待确认）：

- outbox 完整三段：业务写入和 outbox 记录同一个事务；后台投递器用 `SELECT … FOR UPDATE SKIP LOCKED` 取未投递的记录；消费方出错不确认，重试若干次后进死信。
- 消费方按业务 ID 或状态守卫去重：重复到达就忽略并记日志，状态不合法时返回错误，不静默吞掉。
- 定时步骤（例如超时关闭一轮执行）用延迟任务按业务时间点触发，不靠扫表找半成品。
