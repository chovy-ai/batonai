# BatonAI GitHub 底层系统能力设计方案

> 日期：2026-11-26
> 状态：设计定稿，开始落地
> 范围：`daemon/internal/infra/worktree` 最小扩展、`daemon/internal/infra/github` 核心底座、`daemon/internal/modules/github` 接入模块、`proto/batonai/daemon/v1/github.proto`（不含前端、不含 `server/` Webhook、不含 `modules/issue` / `modules/agentconversation` 上层联动）

---

## 1. 定位与已定边界

将 GitHub 能力建设为 Daemon 的**纯被动系统能力底座**（对标 `infra/worktree` + `modules/provider`）：谁调用、谁驱动，底座自身不维护业务数据库、不起常驻轮询循环。

| 维度              | 设计决定                                                                                      | 理由                                                                |
| :---------------- | :-------------------------------------------------------------------------------------------- | :------------------------------------------------------------------ |
| **平台范围**      | 仅支持 GitHub（含 `github.com` 与 GHES 自建域名）                                             | YAGNI，贴合 GitHub 原生语义                                         |
| **持久化（SQL）** | **零 SQLite 表、零迁移、零 sqlc**                                                             | GitHub 为唯一权威源，登录态由本机 `gh` 托管；消除双写与缓存漂移     |
| **运行模型**      | **纯被动调用**（无 `lifecycle.Runner`、无后台轮询循环）                                       | 保持 `infra` 干净无副作用；未来需要定时监控时由上层或通用调度器驱动 |
| **认证方式**      | 复用本机 `gh` CLI 登录态，并支持应用内驱动 `gh auth login`                                    | 复用 Keychain/多账号/GHES，无需自建凭据库或注册 OAuth App           |
| **API 实现**      | 认证走 `gh` CLI（经 `infra/process`），业务请求走原生 Go `net/http`（REST v3 + 少量 GraphQL） | 零额外第三方 SDK 负担，兼得进程内 HTTP 性能与精确错误/重定向控制    |
| **能力覆盖**      | **PR 全量读写** + **GitHub Issue 全量读写**（Issue 上层暂不接）                               | 一次把底层系统能力给齐，上层按节奏消费                              |
| **不在本期**      | Webhook / `server/` 中继、GitHub MCP、后台自动轮询、`modules/issue` 看板联动                  | 严控一期复杂度                                                      |

### 分层与依赖方向（DAG 零循环）

- `modules/github`（`211`，零 SQL 薄接入模块）→ 依赖 `infra/github`、`infra/worktree`、`infra/stream`；
- `infra/github`（`210`，纯被动能力底座）→ 依赖 `infra/process`、`infra/asyncjobqueue`、`infra/store`（仅 `InWriteTx` 守卫）；
- 未来上层模块（`modules/issue`、`modules/agentconversation`）单向依赖 `modules/github/contract`。

---

## 2. 词汇表、业务状态码与实时推送（对齐 `docs/architecture.md` §9.8）

### 2.1 统一词汇与枚举（小写下划线）

- **仓库坐标**：`host`（默认 `github.com`）、`owner`、`repo`；可选 `account_login`（空则使用 `gh` 在该 host 下的 active 账号）。
- **远端原生标识**：`native_ref`（存 GraphQL Node ID 或原生数字 ID 字符串）。
- **PR 状态**：`status`：`open` \| `merged` \| `closed`；`is_draft` 独立布尔字段。
- **PR 合入性**：`mergeability`：`mergeable` \| `conflicting` \| `behind` \| `blocked` \| `unknown`；`merge_method`：`merge` \| `squash` \| `rebase`。
- **CI 聚合态**：`checks_status`：`none` \| `pending` \| `running` \| `passed` \| `failed` \| `cancelled`。
- **单个 Check**：`kind`：`check_run` \| `status_context`；`status`：`queued` \| `in_progress` \| `completed`；`conclusion`：`success` \| `failure` \| `neutral` \| `cancelled` \| `skipped` \| `timed_out` \| `action_required` \| `""`。
- **Review 状态**：`review_status`：`none` \| `pending` \| `approved` \| `changes_requested`；`decision`：`approved` \| `changes_requested` \| `commented` \| `dismissed`；提交动作 `event`：`approve` \| `request_changes` \| `comment`。
- **GitHub Issue**：对象名统一用 `github_issue`（避免与本地 `modules/issue` 冲突）；`status`：`open` \| `closed`；`status_reason`：`completed` \| `not_planned` \| `""`。
- **登录会话**：`status`：`starting` \| `awaiting_user` \| `completed` \| `failed` \| `cancelled` \| `timed_out`。

### 2.2 业务错误码段（`shared/errs/prefixes.json`）

- **`210`（`daemon/internal/infra/github`）**：
  - `210001 gh_not_installed`
  - `210002 gh_not_authenticated`
  - `210003 gh_token_expired`
  - `210004 gh_insufficient_scope`
  - `210005 gh_cli_failed`
  - `210006 gh_login_in_progress`
  - `210007 gh_login_not_found`
  - `210008 gh_login_failed`
  - `210009 github_rate_limited`
  - `210010 github_secondary_rate_limited`
  - `210011 github_network_error`
  - `210012 github_upstream_error`
- **`211`（`daemon/internal/modules/github/contract`）**：
  - `211001 github_invalid_repo_ref`
  - `211002 github_invalid_input`
  - `211003 github_repo_not_found`
  - `211004 github_pr_not_found`
  - `211005 github_pr_merge_conflict`
  - `211006 github_pr_head_mismatch`
  - `211007 github_pr_thread_not_found`
  - `211008 github_issue_not_found`
  - `211009 github_permission_denied`

### 2.3 实时推送（`infra/stream`）

| Topic         | Push Type                   | 说明                                                              |
| :------------ | :-------------------------- | :---------------------------------------------------------------- |
| `github_auth` | `github_auth.login_updated` | 登录会话状态变化（含 `one_time_code`、`verification_url` 与终态） |
| `github_auth` | `github_auth.updated`       | 账号登录、登出或切换后的最新 `AuthStatus`                         |

---

## 3. 核心设计要点

### 3.1 `infra/worktree` 最小扩展

在 `worktree.RepoProbe` 新增 `CurrentBranch`（`git symbolic-ref --short HEAD`）和 `Remotes`（`git remote -v` 解析结果，含 `Name`、`FetchURL`、`PushURL`）。`worktree` 保持完全不感知 GitHub。

### 3.2 `infra/github` 核心底座

- **Auth（经 `infra/process` 封装 `gh` CLI）**：
  - `GetAuthStatus`：探测 `gh` 版本并运行 `gh auth status --json hosts`（老版本降级解析文本）；
  - Token 内存缓存：按 `(host, login)` 缓存 5 分钟，使用单飞合并并发请求，遇到 API `401` 清缓存重取 1 次；Token 不落盘、不打日志；
  - `StartLogin`：启动 `gh auth login --hostname <host> --git-protocol https --skip-ssh-key --web [--scopes ...]`，注入 `GH_BROWSER=/usr/bin/true` 阻止子进程提前弹浏览器，解析 `one_time_code` 和 `verification_url` 后立即返回，经 `infra/asyncjobqueue` 跟踪进程结束并回调通知；每 host 互斥单活、15 分钟超时、支持 `CancelLogin`。
- **HTTP REST v3 + 轻量 GraphQL**：
  - 所有方法入口校验 `!store.InWriteTx(ctx)`；
  - `github.com` 走 `https://api.github.com` / `https://api.github.com/graphql`，GHES 走 `https://<host>/api/v3` / `https://<host>/api/graphql`；
  - GraphQL 用于：单 PR 聚合详情（`mergeable` + `statusCheckRollup` + `reviewDecision` + `reviewThreads` 计数）、`ListPRThreads`、`SetPullRequestDraft`、`SetPullRequestAutoMerge`、`SetPRReviewThreadResolved`；
  - REST 用于其余全部 PR / GitHub Issue / Repo 读写与 Actions Job 日志（302 跨域重定向时剥离 `Authorization` Header，读取上限 2MB 超长保留尾部并标记 `truncated`）。

### 3.3 `modules/github` 接入模块

- 结构对标 `modules/provider`：`contract/`（复出 `infra/github` 纯值类型 + `211xxx` 错误码 + 4 组接口）+ `module.go` + `internal/{service,biz,data}`；
- `biz/repo` 结合 `infra/worktree.Probe` 提供 `ResolveLocalRepo`（支持 SSH/HTTPS/GHES URL 解析，按 `upstream` → `origin` → 首条合法 remote 排序）；
- `biz/pullrequest` 提供 `FindPullRequestByBranch` 及全量 PR 读写校验；
- `biz/ghissue` 提供全量 GitHub Issue 读写校验（上层看板/UI 暂不接入）；
- `service/` 暴露 4 个 Connect RPC Service：`GitHubAuthService`、`GitHubRepoService`、`GitHubPullRequestService`、`GitHubIssueService`，严格遵守 `{code, msg, trace_id, data}` 返回体规范。
