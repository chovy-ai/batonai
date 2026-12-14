# BatonAI Daemon GitHub 演进设计方案

> 日期：2026-12-13
> 状态：设计草案，待评审
> 范围：`proto/batonai/daemon/v1/github.proto`、`daemon/internal/infra/github`、`daemon/internal/modules/github`、`shared/errs`、`docs/status-codes.md`；附前端 `packages/data-service` / `packages/features/pull-request` 对接说明
> 前序：[GitHub 底层系统能力设计方案](github-daemon-design.md)、[T3 Code PR Review UI 移植实施方案](t3-pr-review-port-plan.md)、[能力对照与缺口清单](t3-pr-review-port/gaps.md)
> 参考：T3 Code `packages/source-control-github/src/server/*.graphql` 与 `apps/server/src/pullRequest/PullRequestReadCache.ts`

---

## 1. 背景与现状盘点

BatonAI 的 Daemon 侧已按 [github-daemon-design.md](github-daemon-design.md) 落地了第一版被动 GitHub 底座并挂载进 `daemon/cmd/daemon/composition.go`：

- **`daemon/internal/infra/github`**（错误段 `210`）：纯被动能力底座（零 SQL、无后台循环），通过 `gh` CLI 托管多账号认证与内存 token 缓存，通过 Go `net/http` 发起 REST v3 与少量 GraphQL 请求。
- **`daemon/internal/modules/github`**（错误段 `211`）：零 SQL 接入模块，暴露 4 个 Connect RPC Service（`GitHubAuthService`、`GitHubRepoService`、`GitHubPullRequestService`、`GitHubIssueService`）以及 `github_auth` stream topic。

在 PR #110 完成 T3 PR Review UI 移植后（按决策 R5 冻结了 daemon），当前前后端之间存在两类明确问题：

1. **4 处 P0 联调断层**：当前代码已接通 RPC，但实机运行时会出现阻断或状态错乱（见 §3）。
2. **19 项能力缺口（[gaps.md](t3-pr-review-port/gaps.md) G01–G19）**：列表缺少增删行与 review/checks 摘要、无法跨仓或按账号搜索、缺少多行评论/历史锚点/行内评论编辑/Viewed Files 远端同步/文件内容读取、缺少协作者与分支候选、缺少 Timeline 扩展事件与 Reactions、打开详情并发 9 个 RPC 无读缓存等。

本方案在不破坏既有架构分层与向后兼容的前提下，分 4 个波次（P0 → P3）补齐 Daemon GitHub 能力。

---

## 2. 核心设计决策

| 编号 | 事项              | 设计决定                                                                                                                               | 理由                                                                                              |
| ---- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| D1   | 分层与零 SQL 边界 | 保持 `infra/github` 纯被动、零 SQL；`modules/github` 保持零 SQL，仅在内存持有读缓存与（P3）租约式 watcher                              | GitHub 为唯一权威源，避免双写漂移；沿用既有架构约束                                               |
| D2   | Proto 兼容性      | 严格遵守 `buf breaking --use FILE`：只追加新字段号与新 RPC，不删改已有字段号、类型与 Service 名称                                      | 保持 `packages/proto` 与既有客户端零破坏演进                                                      |
| D3   | 登录态枚举契约    | `GitHubAuthAccount.status` 规范化为 `logged_in` / `expired` / `invalid`，修正 `gh_auth.go` 当前返回 `active` 的偏差                    | 与前端 `pull-request-list-manager.ts` 及 `daemon/cmd/daemon/github_test.go` 契约一致              |
| D4   | 列表升级 GraphQL  | 新增跨仓/账号级 `SearchGitHubPullRequests`（GraphQL `search`）；单仓 `ListGitHubPullRequests` 升级为 GraphQL `repository.pullRequests` | 一次查询返回 `review_status`、`checks_status`、`mergeability`、`labels`、增删行；兼顾未入索引仓库 |
| D5   | 列表统计按需开关  | 列表/搜索请求提供 `include_stats`（默认 `false` 或按需开启），控制是否拉取 `additions`/`deletions`                                     | 借鉴 T3 实测：百行列表拉 stats 会使响应从 ~4s 增至 ~7s，避免列表首屏退化                          |
| D6   | Checks 升级       | `ListPRChecks` 优先走 GraphQL `statusCheckRollup.contexts`（补 `workflow_run_id`、`is_required`），不支持字段时对 GHES 自动降级        | 单次读取同时覆盖 CheckRun 与 StatusContext，并修复 `RerunPRChecks(failed_only=true)`              |
| D7   | 变更返回聚合态    | `UpdatePullRequest`、`ClosePullRequest`、`ReopenPullRequest` 统一回读 GraphQL 聚合态；`SetPRReviewThreadResolved` 回传完整 comments    | 消除变更后前端覆盖详情缓存导致 `checks_status`/`review_status`/评论丢失的闪烁问题                 |
| D8   | 协作者候选来源    | Reviewer 候选使用 GraphQL `repository.assignableUsers`；作者/@补全使用 `mentionableUsers`                                              | REST `/collaborators` 对无 push 权限用户返回 403；`assignableUsers` 与 GitHub 网页端一致          |
| D9   | Viewed Files 同步 | 经 GraphQL `pullRequest.files { path viewerViewedState }` 读取，`SetGitHubPRFilesViewed` 使用单请求 GraphQL alias 批量提交             | GitHub 无批量 mark mutation，alias 批量可避免勾选多文件时触发 secondary rate limit                |
| D10  | 安全删除分支      | 新增 `DeleteGitHubPRBranch`：先查 PR head repo/ref 与 `defaultBranchRef`，校验 ref 仍指向 `expected_head_sha` 且非默认分支后删除       | 防止删除已前移的新提交或误删默认分支，参考 T3 `DeletePullRequestBranch`                           |
| D11  | 内存读缓存（P3）  | 在 `modules/github` 新增纯内存 `singleflight` + TTL + ETag 读缓存，任意本地 Mutation 成功后按 `(repo, number)` 精准失效                | 缓解打开详情 9 个并发 RPC 与快速切换 PR 触发的速率限制                                            |
| D12  | 实时刷新（P3）    | 绝不起全局常驻盲轮询；P3 通过租约式 Watcher（有订阅才按自适应间隔轮询，无订阅即停）经 `infra/stream` 推送 `github_pr` topic            | 兼顾资源开销与实时体验，并可复用给后续 Agent 对话的 PR watch                                      |

---

## 3. P0 联调断层清单与修复方案

P0 不依赖新功能决策，优先解决当前 UI 接入 Daemon 时的 4 处确定性故障：

| 编号 | 现状代码位置                                                                                                                                  | 现象与根因                                                                                                                                    | 修复方案                                                                                                                                           |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1   | `daemon/internal/infra/github/githubimpl/gh_auth.go:412-415,452` vs `packages/features/pull-request/.../pull-request-list-manager.ts:101-103` | `gh_auth.go` 把 `state: "success"` 和文本降级结果写为 `"active"`，UI 过滤 `account.status === 'logged_in'`，实机永远判为未登录                | `gh_auth.go` 统一输出 `logged_in`（失败态输出 `expired` / `invalid`）；单测覆盖 JSON 与文本降级两种解析路径                                        |
| F2   | `daemon/internal/infra/github/githubimpl/graphql.go:302-330` vs `packages/features/pull-request/.../pull-request-manager.ts:310-322`          | `resolveReviewThread` / `unresolveReviewThread` 未选 `comments` 子集，返回空切片；UI 整对象替换导致该 thread 评论瞬间消失                     | GraphQL mutation 的 `thread` 选择集复用 `comments(first: 50)` + 锚点字段，返回完整 `PRThread`                                                      |
| F3   | `daemon/internal/infra/github/githubimpl/pull_request.go:305-365`                                                                             | `UpdatePullRequest` / `ClosePullRequest` / `ReopenPullRequest` 返回 REST 映射，缺失 `checks_status`/`review_status`/`unresolved_thread_count` | 写操作完成后统一调用 `GetPullRequest`（GraphQL）返回完整聚合对象（`Close`/`Reopen` 可直接切 GraphQL `closePullRequest`/`reopenPullRequest`）       |
| F4   | `daemon/internal/infra/github/githubimpl/pull_request.go:132-207,469-484`                                                                     | `ListPRChecks` 未填充 `workflow_run_id`，`RerunPRChecks` 只能走 `check_suite_id` 忽略 `failed_only`；无 suite 时报错 422                      | `GitHubCheckRun` 增加 `workflow_run_id`；`ListPRChecks` 从 GraphQL `CheckRun.checkSuite.workflowRun.databaseId` 提取，前端优先传 `workflow_run_id` |

---

## 4. 缺口覆盖矩阵（对应 `gaps.md`）

| 缺口 | 能力                            | 归属波次 | Daemon 方案                                                                                 |
| ---- | ------------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| G01  | 多项目合并 / 跨仓列表           | P1       | 新增 `SearchGitHubPullRequests`（GraphQL `search`）                                         |
| G02  | involvement（我参与 / 我创建）  | P1       | `SearchGitHubPullRequests` 原生支持 `involvement` 枚举，转为 GitHub search qualifier        |
| G03  | 筛选项（labels、作者）          | P2       | 新增 `ListGitHubRepoMentionables`（GraphQL `mentionableUsers`）                             |
| G04  | 列表增删行与 review/checks 摘要 | P1       | `ListGitHubPullRequests` 与 `SearchGitHubPullRequests` 均走 GraphQL 统一行片段              |
| G05  | timeline 扩展事件               | P2       | 新增 `ListGitHubPRTimeline`（GraphQL `timelineItems`）                                      |
| G06  | reactions                       | P2       | 新增 `AddGitHubReaction` / `RemoveGitHubReaction`，读消息追加 `reaction_groups`             |
| G07  | diff 大文件 / 展开上下文        | P1       | 新增 `GetGitHubRepoFileContent`（REST `/contents` raw，带上限与二进制检测）                 |
| G08  | 行内多行区间评论                | P1       | `GitHubReviewDraftComment` 追加 `start_line`、`start_side`                                  |
| G09  | review thread 历史锚点          | P1       | `GitHubPRThread` 追加 `original_line`、`start_line`、`start_side`、`diff_hunk`、`commit_id` |
| G10  | 编辑 / 删除 review comment      | P1       | 新增 `UpdateGitHubPRReviewComment`、`DeleteGitHubPRReviewComment`                           |
| G11  | viewed file 跨设备同步          | P1       | 新增 `ListGitHubPRViewedFiles`、`SetGitHubPRFilesViewed`                                    |
| G12  | 变更构成（code/tests/docs）     | —        | 继续由客户端 `changedFileKind` 计算，Daemon 不重复实现                                      |
| G13  | 独立删除分支                    | P2       | 新增 `DeleteGitHubPRBranch`（含 head SHA 与默认分支安全守卫）                               |
| G14  | revert 等补充操作               | P2       | 新增 `RevertGitHubPullRequest`（approve workflows / merge queue 暂缓，视需求开启）          |
| G15  | base 分支候选列表               | P2       | 新增 `ListGitHubRepoBranches`                                                               |
| G16  | reviewers 编辑                  | P2       | 新增 `ListGitHubRepoReviewers`（GraphQL `assignableUsers` + 当前 `reviewRequests`）         |
| G17  | `@` / `#` 编辑器补全            | P2       | 复用 `ListGitHubRepoMentionables` + 新增 `SearchGitHubRepoReferences`                       |
| G18  | 实时推送刷新与性能              | P3       | 内存 Read Cache + ETag + Singleflight；租约式 `github_pr` stream topic                      |
| G19  | 应用内 GitHub 登录              | 已有     | Daemon 已有完整 `GitHubAuthService` RPC + `github_auth` 推送，前端按需接入                  |

---

## 5. Proto 变更草案（`proto/batonai/daemon/v1/github.proto`）

> 所有变更均为向后兼容增量：已有 message 仅在现有最大字段号之后追加字段；所有新 RPC 均遵守 `{code, msg, trace_id, data}` 返回信封规范。

### 5.1 已有 Service 的 RPC 增量

```protobuf
service GitHubRepoService {
  // --- 已有 RPC（保持不变）---
  rpc ResolveLocalGitHubRepo(ResolveLocalGitHubRepoRequest) returns (ResolveLocalGitHubRepoResponse);
  rpc GetGitHubRepo(GetGitHubRepoRequest) returns (GetGitHubRepoResponse);
  rpc ListGitHubRepoLabels(ListGitHubRepoLabelsRequest) returns (ListGitHubRepoLabelsResponse);
  rpc ListGitHubRepoMilestones(ListGitHubRepoMilestonesRequest) returns (ListGitHubRepoMilestonesResponse);

  // --- P1 新增 ---
  rpc GetGitHubRepoFileContent(GetGitHubRepoFileContentRequest) returns (GetGitHubRepoFileContentResponse);

  // --- P2 新增 ---
  rpc ListGitHubRepoBranches(ListGitHubRepoBranchesRequest) returns (ListGitHubRepoBranchesResponse);
  rpc ListGitHubRepoReviewers(ListGitHubRepoReviewersRequest) returns (ListGitHubRepoReviewersResponse);
  rpc ListGitHubRepoMentionables(ListGitHubRepoMentionablesRequest) returns (ListGitHubRepoMentionablesResponse);
  rpc SearchGitHubRepoReferences(SearchGitHubRepoReferencesRequest) returns (SearchGitHubRepoReferencesResponse);
}

service GitHubPullRequestService {
  // --- 已有 RPC（保持不变，内部实现按 P0/P1 升级）---
  // ListGitHubPullRequests, FindGitHubPullRequestByBranch, GetGitHubPullRequest,
  // ListGitHubPRCommits, ListGitHubPRFiles, GetGitHubPRDiff, ListGitHubPRChecks,
  // GetGitHubCheckJobLog, ListGitHubPRReviews, ListGitHubPRThreads, ListGitHubPRComments,
  // CreateGitHubPullRequest, UpdateGitHubPullRequest, SetGitHubPullRequestDraft,
  // CloseGitHubPullRequest, ReopenGitHubPullRequest, MergeGitHubPullRequest,
  // SetGitHubPullRequestAutoMerge, UpdateGitHubPullRequestBranch, SubmitGitHubPRReview,
  // CreateGitHubPRComment, UpdateGitHubPRComment, DeleteGitHubPRComment,
  // ReplyGitHubPRReviewThread, SetGitHubPRReviewThreadResolved, RerunGitHubPRChecks

  // --- P1 新增 ---
  rpc SearchGitHubPullRequests(SearchGitHubPullRequestsRequest) returns (SearchGitHubPullRequestsResponse);
  rpc ListGitHubPRViewedFiles(ListGitHubPRViewedFilesRequest) returns (ListGitHubPRViewedFilesResponse);
  rpc SetGitHubPRFilesViewed(SetGitHubPRFilesViewedRequest) returns (SetGitHubPRFilesViewedResponse);
  rpc UpdateGitHubPRReviewComment(UpdateGitHubPRReviewCommentRequest) returns (UpdateGitHubPRReviewCommentResponse);
  rpc DeleteGitHubPRReviewComment(DeleteGitHubPRReviewCommentRequest) returns (DeleteGitHubPRReviewCommentResponse);

  // --- P2 新增 ---
  rpc ListGitHubPRTimeline(ListGitHubPRTimelineRequest) returns (ListGitHubPRTimelineResponse);
  rpc AddGitHubReaction(AddGitHubReactionRequest) returns (AddGitHubReactionResponse);
  rpc RemoveGitHubReaction(RemoveGitHubReactionRequest) returns (RemoveGitHubReactionResponse);
  rpc DeleteGitHubPRBranch(DeleteGitHubPRBranchRequest) returns (DeleteGitHubPRBranchResponse);
  rpc RevertGitHubPullRequest(RevertGitHubPullRequestRequest) returns (RevertGitHubPullRequestResponse);

  // --- P3 草案（租约式按需订阅刷新）---
  rpc WatchGitHubPullRequest(WatchGitHubPullRequestRequest) returns (WatchGitHubPullRequestResponse);
  rpc UnwatchGitHubPullRequest(UnwatchGitHubPullRequestRequest) returns (UnwatchGitHubPullRequestResponse);
}
```

### 5.2 已有 Message 的字段追加

```protobuf
// 已有字段 1..3，追加 4..5
message GitHubUser {
  string login = 1;
  string avatar_url = 2;
  string html_url = 3;
  string name = 4;       // P1：展示名（GraphQL User.name）
  string user_type = 5;  // P1："user" | "bot" | "team" | "organization"
}

// 已有字段 1..10，追加 11..15
message GitHubRepo {
  // 1..10 不变
  bool merge_commit_allowed = 11; // P2
  bool squash_merge_allowed = 12; // P2
  bool rebase_merge_allowed = 13; // P2
  bool auto_merge_allowed = 14;   // P2
  string viewer_permission = 15;  // P2："admin" | "maintain" | "write" | "triage" | "read" | ""
}

// 已有字段 1..31，追加 32..40
message GitHubPullRequest {
  // 1..31 不变
  bool viewer_can_update = 32;        // P2
  bool viewer_did_author = 33;        // P2
  bool viewer_can_update_branch = 34; // P2
  int32 behind_by = 35;               // P2：head 落后 base 的提交数（<0 或 0 表示未知/未落后）
  bool head_branch_deletable = 36;    // P2：head 分支仍存在且当前账号有写权限
  bool is_cross_repository = 37;      // P2：是否来自 fork
  string head_repo_owner = 38;        // P2：fork 仓库 owner
  GitHubUser merged_by = 39;          // P2：合并操作人
  repeated GitHubReactionGroup reaction_groups = 40; // P2
}

// 已有字段 1..11，追加 12..14
message GitHubCheckRun {
  // 1..11 不变
  int64 workflow_run_id = 12; // P0：用于 RerunGitHubPRChecks(failed_only=true)
  bool is_required = 13;      // P1：是否为分支保护必需检查（GHES 不支持时为 false）
  string description = 14;    // P1：StatusContext.description 或摘要
}

// 已有字段 1..8，追加 9..10
message GitHubPRReview {
  // 1..8 不变
  bool is_minimized = 9;                              // P2
  repeated GitHubReactionGroup reaction_groups = 10;  // P2
}

// 已有字段 1..7，追加 8..9
message GitHubPRThreadComment {
  // 1..7 不变
  bool is_minimized = 8;                             // P2
  repeated GitHubReactionGroup reaction_groups = 9;  // P2
}

// 已有字段 1..7，追加 8..13
message GitHubPRThread {
  // 1..7 不变
  int32 original_line = 8;        // P1：原始提交上的行号
  int32 start_line = 9;           // P1：多行评论起始行（0 表示单行）
  string start_side = 10;         // P1："left" | "right" | ""
  int32 original_start_line = 11; // P1：原始提交起始行
  string diff_hunk = 12;          // P1：评论所在 diff hunk 片段（用于 outdated 展示与定位）
  string commit_id = 13;          // P1：评论锚定的 commit SHA
}

// 已有字段 1..7，追加 8..9
message GitHubComment {
  // 1..7 不变
  bool is_minimized = 8;                             // P2
  repeated GitHubReactionGroup reaction_groups = 9;  // P2
}

// 已有字段 1..4，追加 5..6
message GitHubReviewDraftComment {
  string path = 1;
  int32 line = 2;
  string side = 3;
  string body = 4;
  int32 start_line = 5;   // P1：多行评论起始行（>0 且 <line 时生效）
  string start_side = 6;  // P1："left" | "right"（空则跟随 side）
}

// 已有字段 1..8，追加 9..10
message ListGitHubPullRequestsRequest {
  // 1..8 不变
  bool include_stats = 9; // P1：是否拉取 additions/deletions（默认 false）
  string cursor = 10;     // P1：GraphQL 游标分页（优先于 page.page）
}
```

### 5.3 新增共享 Message

```protobuf
// P2：表情回应分组
message GitHubReactionGroup {
  // "thumbs_up" | "thumbs_down" | "laugh" | "hooray" | "confused" | "heart" | "rocket" | "eyes"
  string content = 1;
  int32 total_count = 2;
  bool viewer_has_reacted = 3;
  repeated string sample_logins = 4; // 最多 10 个，用于 hover 提示
}

// P1：文件内容（用于 diff 展开上下文与大文件查看）
message GitHubRepoFileContent {
  string path = 1;
  string ref = 2;
  string content = 3;      // UTF-8 文本内容；is_binary=true 时为空
  bool is_binary = 4;
  bool truncated = 5;
  int64 byte_size = 6;
}

// P1：单个文件的已查看状态
message GitHubPRFileViewedState {
  string path = 1;
  // "viewed" | "unviewed" | "dismissed"
  string viewed_state = 2;
}

message GitHubPRFileViewedUpdate {
  string path = 1;
  bool viewed = 2;
}

// P2：仓库分支
message GitHubBranch {
  string name = 1;
  string head_sha = 2;
  bool is_default = 3;
  bool is_protected = 4;
}

// P2：Reviewer 候选（兼容个人、Bot、Team）
message GitHubReviewerCandidate {
  // "user" | "bot" | "team"
  string kind = 1;
  string login = 2;         // user/bot 为 login；team 为 combined_slug（org/slug）
  string display_name = 3;
  string avatar_url = 4;
  bool already_requested = 5;
}

// P2：# 引用补全候选（Issue / PR）
message GitHubReferenceCandidate {
  // "issue" | "pull_request"
  string kind = 1;
  int32 number = 2;
  string title = 3;
  string status = 4; // "open" | "closed" | "merged"
}

// P2：PR Timeline 扩展事件
message GitHubPRTimelineItem {
  string native_ref = 1;
  // "labeled" | "unlabeled" | "renamed" | "ready_for_review" | "convert_to_draft" |
  // "head_ref_force_pushed" | "base_ref_changed" | "review_requested" |
  // "review_request_removed" | "review_dismissed" | "merged" | "closed" | "reopened"
  string kind = 2;
  GitHubUser actor = 3;
  google.protobuf.Timestamp created_at = 4;
  GitHubLabel label = 5;           // labeled / unlabeled
  string previous_title = 6;       // renamed
  string current_title = 7;        // renamed
  string before_sha = 8;           // head_ref_force_pushed
  string after_sha = 9;            // head_ref_force_pushed
  string previous_base = 10;       // base_ref_changed
  string current_base = 11;        // base_ref_changed
  GitHubUser target_user = 12;     // review_requested / review_request_removed
  string dismissal_message = 13;   // review_dismissed
  string review_native_ref = 14;   // review_dismissed
}
```

### 5.4 新增 RPC Request / Response / Data 消息

```protobuf
// --- P1：跨仓 / 账号级 PR 搜索 ---

message SearchGitHubPullRequestsRequest {
  string host = 1;                         // 默认 "github.com"
  string account_login = 2;
  repeated GitHubRepoRef repos = 3;        // 可选：限定仓库列表；为空则按账号维度搜索
  string status = 4;                       // "open" | "closed" | "merged" | "all"（默认 "open"）
  string involvement = 5;                  // "" | "all" | "authored" | "review_requested" | "involved"
  string author = 6;
  repeated string labels = 7;
  string review_status = 8;                // "" | "approved" | "changes_requested" | "pending" | "none"
  string draft = 9;                        // "" | "all" | "draft" | "ready"
  string query = 10;                       // 自由搜索词（标题/正文/编号）
  string sort = 11;                        // "updated" | "created"（默认 "updated"）
  string direction = 12;                   // "desc" | "asc"（默认 "desc"）
  bool include_stats = 13;                 // 是否拉取 additions/deletions（默认 false）
  string cursor = 14;
  int32 limit = 15;                        // 1..100，默认 50
}

message SearchGitHubPullRequestsResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  SearchGitHubPullRequestsData data = 4;
}

message SearchGitHubPullRequestsData {
  repeated GitHubPullRequest pull_requests = 1;
  GitHubPageInfo page_info = 2;
}

// --- P1：读取指定 ref 的完整文件内容 ---

message GetGitHubRepoFileContentRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string ref = 3;       // commit SHA 或分支名（必填）
  string path = 4;      // 仓库内相对路径（必填）
  int32 max_bytes = 5;  // 默认 1 MiB，最大 4 MiB
}

message GetGitHubRepoFileContentResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  GetGitHubRepoFileContentData data = 4;
}

message GetGitHubRepoFileContentData {
  GitHubRepoFileContent file = 1;
}

// --- P1：Viewed Files 远端读写 ---

message ListGitHubPRViewedFilesRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  int32 number = 3;
  string cursor = 4;
  int32 limit = 5; // 1..100，默认 100
}

message ListGitHubPRViewedFilesResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  ListGitHubPRViewedFilesData data = 4;
}

message ListGitHubPRViewedFilesData {
  repeated GitHubPRFileViewedState files = 1;
  GitHubPageInfo page_info = 2;
}

message SetGitHubPRFilesViewedRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  int32 number = 3;
  repeated GitHubPRFileViewedUpdate updates = 4; // 单次最多 50 条，内部用 GraphQL alias 合并
}

message SetGitHubPRFilesViewedResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  SetGitHubPRFilesViewedData data = 4;
}

message SetGitHubPRFilesViewedData {
  repeated GitHubPRFileViewedState files = 1;
}

// --- P1：Review Comment 编辑与删除 ---

message UpdateGitHubPRReviewCommentRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string comment_native_ref = 3; // GraphQL Node ID（PRRC_...）
  string body = 4;
}

message UpdateGitHubPRReviewCommentResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  UpdateGitHubPRReviewCommentData data = 4;
}

message UpdateGitHubPRReviewCommentData {
  GitHubPRThreadComment comment = 1;
}

message DeleteGitHubPRReviewCommentRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string comment_native_ref = 3;
}

message DeleteGitHubPRReviewCommentResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  DeleteGitHubPRReviewCommentData data = 4;
}

message DeleteGitHubPRReviewCommentData {}

// --- P2：仓库分支、Reviewer、Mentionables、References ---

message ListGitHubRepoBranchesRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string query = 3; // 可选前缀/包含过滤
  string cursor = 4;
  int32 limit = 5;  // 1..100，默认 50
}

message ListGitHubRepoBranchesResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  ListGitHubRepoBranchesData data = 4;
}

message ListGitHubRepoBranchesData {
  repeated GitHubBranch branches = 1;
  GitHubPageInfo page_info = 2;
}

message ListGitHubRepoReviewersRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  int32 pr_number = 3; // 可选：传入时标记 already_requested 并剔除 PR 作者
  string query = 4;
  int32 limit = 5;     // 1..100，默认 50
}

message ListGitHubRepoReviewersResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  ListGitHubRepoReviewersData data = 4;
}

message ListGitHubRepoReviewersData {
  repeated GitHubReviewerCandidate candidates = 1;
  GitHubPageInfo page_info = 2;
}

message ListGitHubRepoMentionablesRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string query = 3;
  int32 limit = 4; // 1..50，默认 30
}

message ListGitHubRepoMentionablesResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  ListGitHubRepoMentionablesData data = 4;
}

message ListGitHubRepoMentionablesData {
  repeated GitHubUser users = 1;
  GitHubPageInfo page_info = 2;
}

message SearchGitHubRepoReferencesRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string query = 3; // 关键字或纯数字（纯数字自动精确查找 #number）
  int32 limit = 4;  // 1..50，默认 20
}

message SearchGitHubRepoReferencesResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  SearchGitHubRepoReferencesData data = 4;
}

message SearchGitHubRepoReferencesData {
  repeated GitHubReferenceCandidate candidates = 1;
  GitHubPageInfo page_info = 2;
}

// --- P2：Timeline 与 Reactions ---

message ListGitHubPRTimelineRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  int32 number = 3;
  string cursor = 4;
  int32 limit = 5; // 1..100，默认 100
}

message ListGitHubPRTimelineResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  ListGitHubPRTimelineData data = 4;
}

message ListGitHubPRTimelineData {
  repeated GitHubPRTimelineItem items = 1;
  GitHubPageInfo page_info = 2;
}

message AddGitHubReactionRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string subject_native_ref = 3; // PR / IssueComment / PRReviewComment / PRReview 的 Node ID
  string content = 4;            // "thumbs_up" | ... | "eyes"
}

message AddGitHubReactionResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  AddGitHubReactionData data = 4;
}

message AddGitHubReactionData {
  GitHubReactionGroup group = 1;
}

message RemoveGitHubReactionRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  string subject_native_ref = 3;
  string content = 4;
}

message RemoveGitHubReactionResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  RemoveGitHubReactionData data = 4;
}

message RemoveGitHubReactionData {
  GitHubReactionGroup group = 1;
}

// --- P2：安全删除分支与 Revert ---

message DeleteGitHubPRBranchRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  int32 number = 3;
  string expected_head_sha = 4; // 必填：防止删除已前移的分支
}

message DeleteGitHubPRBranchResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  DeleteGitHubPRBranchData data = 4;
}

message DeleteGitHubPRBranchData {
  bool deleted = 1;
  string branch = 2;
}

message RevertGitHubPullRequestRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  int32 number = 3;
}

message RevertGitHubPullRequestResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  RevertGitHubPullRequestData data = 4;
}

message RevertGitHubPullRequestData {
  GitHubPullRequest revert_pull_request = 1;
}

// --- P3 草案：按需租约式 PR 观察 ---

message WatchGitHubPullRequestRequest {
  GitHubRepoRef repo = 1;
  string account_login = 2;
  int32 number = 3;
  int32 ttl_seconds = 4; // 租约时长，默认 120s，上限 600s；客户端续租
}

message WatchGitHubPullRequestResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  WatchGitHubPullRequestData data = 4;
}

message WatchGitHubPullRequestData {
  string watch_id = 1;
  google.protobuf.Timestamp expires_at = 2;
}

message UnwatchGitHubPullRequestRequest {
  string watch_id = 1;
}

message UnwatchGitHubPullRequestResponse {
  int32 code = 1;
  string msg = 2;
  string trace_id = 3;
  UnwatchGitHubPullRequestData data = 4;
}

message UnwatchGitHubPullRequestData {}
```

---

## 6. Go 分层接口与错误码定义

### 6.1 `daemon/internal/infra/github/github.go` 增量契约

```go
// 新增枚举常量
type ReactionContent string

const (
	ReactionThumbsUp   ReactionContent = "thumbs_up"
	ReactionThumbsDown ReactionContent = "thumbs_down"
	ReactionLaugh      ReactionContent = "laugh"
	ReactionHooray     ReactionContent = "hooray"
	ReactionConfused   ReactionContent = "confused"
	ReactionHeart      ReactionContent = "heart"
	ReactionRocket     ReactionContent = "rocket"
	ReactionEyes       ReactionContent = "eyes"
)

type FileViewedState string

const (
	FileViewedStateViewed    FileViewedState = "viewed"
	FileViewedStateUnviewed  FileViewedState = "unviewed"
	FileViewedStateDismissed FileViewedState = "dismissed"
)

// SearchPRInput 配置跨仓/账号级 PR 搜索。
type SearchPRInput struct {
	Host         string
	Repos        []RepoRef
	Status       string // "open" | "closed" | "merged" | "all"
	Involvement  string // "" | "all" | "authored" | "review_requested" | "involved"
	Author       string
	Labels       []string
	ReviewStatus string
	Draft        string // "" | "all" | "draft" | "ready"
	Query        string
	Sort         string // "updated" | "created"
	Direction    string // "desc" | "asc"
	IncludeStats bool
	Cursor       string
	Limit        int
}

// Service 接口增量方法（追加到现有 github.Service）
type ServiceExtension interface {
	// P1
	GetRepoFileContent(ctx context.Context, ref RepoRef, acct AccountSelector, gitRef, path string, maxBytes int) (RepoFileContent, error)
	SearchPullRequests(ctx context.Context, acct AccountSelector, input *SearchPRInput) (PullRequestPage, error)
	ListPRViewedFiles(ctx context.Context, ref RepoRef, acct AccountSelector, number int, cursor string, limit int) (PRViewedFilesPage, error)
	SetPRFilesViewed(ctx context.Context, ref RepoRef, acct AccountSelector, number int, updates []PRFileViewedUpdate) ([]PRFileViewedState, error)
	UpdatePRReviewComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentNativeRef, body string) (PRThreadComment, error)
	DeletePRReviewComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentNativeRef string) error

	// P2
	ListRepoBranches(ctx context.Context, ref RepoRef, acct AccountSelector, query, cursor string, limit int) (BranchPage, error)
	ListRepoReviewers(ctx context.Context, ref RepoRef, acct AccountSelector, prNumber int, query string, limit int) (ReviewerCandidatePage, error)
	ListRepoMentionables(ctx context.Context, ref RepoRef, acct AccountSelector, query string, limit int) (UserPage, error)
	SearchRepoReferences(ctx context.Context, ref RepoRef, acct AccountSelector, query string, limit int) (ReferenceCandidatePage, error)
	ListPRTimeline(ctx context.Context, ref RepoRef, acct AccountSelector, number int, cursor string, limit int) (PRTimelinePage, error)
	AddReaction(ctx context.Context, ref RepoRef, acct AccountSelector, subjectNativeRef string, content ReactionContent) (ReactionGroup, error)
	RemoveReaction(ctx context.Context, ref RepoRef, acct AccountSelector, subjectNativeRef string, content ReactionContent) (ReactionGroup, error)
	DeletePRBranch(ctx context.Context, ref RepoRef, acct AccountSelector, number int, expectedHeadSHA string) (DeleteBranchResult, error)
	RevertPullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, number int) (PullRequest, error)
}
```

> 注：实际落地时上述方法直接合并进 `github.Service`，由 `go generate` 同步更新 `githubtest/mock.go`；`modules/github/contract` 按既有模式通过 type alias 复出新增值类型，并将对应方法分别加入 `contract.RepoService` 与 `contract.PullRequestService`。

### 6.2 业务错误码增量（`211` 段，同步登记 `docs/status-codes.md`）

| 错误码   | 符号名                        | 语义                                                           |
| -------- | ----------------------------- | -------------------------------------------------------------- |
| `211010` | `github_file_not_found`       | 指定 ref 下的仓库文件不存在（用于 `GetGitHubRepoFileContent`） |
| `211011` | `github_comment_not_found`    | Review Comment / Comment Node ID 不存在                        |
| `211012` | `github_branch_not_deletable` | 分支为默认分支、已被删除、无 head repo 写权限或 PR 仍为 open   |
| `211013` | `github_branch_head_moved`    | 待删分支最新 SHA 与 `expected_head_sha` 不一致，拒绝删除       |
| `211014` | `github_feature_unsupported`  | 目标 GHES 版本不支持该 GraphQL 字段/mutation（如 revert）      |

### 6.3 实时推送 Topic 规划（P3）

| Topic       | Push Type                 | Payload 摘要                                                                   | 触发方式                                          |
| ----------- | ------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------- |
| `github_pr` | `github_pr.updated`       | `{ repo, number, head_sha, status, checks_status, review_status, updated_at }` | 租约 Watcher 检测到摘要字段变更或本地写操作后推送 |
| `github_pr` | `github_pr.watch_expired` | `{ watch_id, repo, number }`                                                   | 客户端未续租导致租约到期时通知                    |

---

## 7. 上游 API 映射与关键实现细节

### 7.1 GraphQL 查询复杂度与性能护栏

1. **列表查询（`SearchPullRequests` / `ListPullRequests`）**：
   - 使用统一 fragment `PullRequestRow`（对齐 T3 `pullRequestListings.graphql`）：`labels(first: 20)`、`reviewRequests(first: 20)`、`latestReviews(first: 20)`、`commits(last: 1) { commit { statusCheckRollup { state } } }`。
   - `additions @include(if: $stats)`、`deletions @include(if: $stats)` 由 `include_stats` 控制。
   - **安全拼装 search query**：`SearchPullRequests` 对 `repos` 数量做上限保护（例如最多 20 个仓库/次查询，超长拆分并发合并）；`query` 中的双引号和控制字符必须转义；`involvement` 映射规则：
     - `authored` → `author:@me`
     - `review_requested` → `review-requested:@me`
     - `involved` → `involves:@me`
   - **单仓回退**：`ListPullRequests` 直接查 `repository.pullRequests(orderBy: ...)`，不受 GitHub Search 索引延迟或私有仓未索引影响。
2. **Review Threads 分页护栏**：
   - 现有 `ListPRThreads` 内嵌 `comments(first: 50)`，当 `limit=100` 时单次可能被 GitHub 计为 `100 × 50 = 5,000` 节点成本；改为默认 `limit=50`、内嵌 `comments(first: 20)`，若单条 thread 评论超过 20 条再按 `node(id: $threadId)` 补充拉取（避免触碰 GraphQL 节点配额上限）。
3. **Checks 升级与 GHES 降级**：
   - `ListPRChecks` 走 GraphQL `statusCheckRollup.contexts(first: 100)`，自动向后翻页（上限 5 页），一次性获取：
     - `CheckRun`：`databaseId`（`job_id`）、`checkSuite.databaseId`（`check_suite_id`）、`checkSuite.workflowRun.databaseId`（`workflow_run_id`）、`checkSuite.workflowRun.workflow.name`（`workflow_name`）、`isRequired(pullRequestNumber: $number)`。
     - `StatusContext`：`context`、`state`、`targetUrl`、`description`、`isRequired`。
   - **GHES 兼容**：若 GraphQL 返回 `Field 'isRequired' doesn't exist`（老版 GHES），按 host 记住降级标记（进程内内存缓存），自动去掉 `isRequired` 重试一次。
4. **多行评论提交（`SubmitPRReview`）**：
   - REST `POST /repos/{owner}/{repo}/pulls/{number}/reviews` 的每条 comment 支持 `start_line` 和 `start_side`；校验规则：`start_line > 0` 时必须满足 `start_line < line`，`start_side` 为空则默认与 `side` 一致。
5. **批量 Viewed Files（`SetPRFilesViewed`）**：
   - 先解析一次 PR Node ID（可命中缓存），再在单次 GraphQL mutation 中生成 `f0: markFileAsViewed(...)`、`f1: unmarkFileAsViewed(...)` 别名批量执行，限制单次最多 50 条。
6. **文件内容读取（`GetRepoFileContent`）**：
   - 调用 `GET /repos/{owner}/{repo}/contents/{path}?ref={ref}`，请求头 `Accept: application/vnd.github.raw+json`，使用 `io.LimitReader(maxBytes+1)` 防止大文件 OOM；用 `http.DetectContentType` / NUL 字节检查识别二进制文件（标记 `is_binary: true` 并置空 `content`）。
7. **安全删除分支（`DeletePRBranch`）**：
   - 第一步 GraphQL 查 PR：`state`、`headRefName`、`headRefOid`、`headRepository { id defaultBranchRef { name } viewerPermission }` 及目标 ref 当前 `target.oid`。
   - 校验：PR 必须为 `merged` 或 `closed`；`headRefName != defaultBranchRef.name`；当前 `target.oid == expected_head_sha`；否则返回 `211012` / `211013`。
   - 第二步执行 GraphQL `updateRefs`（携带 `beforeOid: expected_head_sha` 与 `afterOid: "0000000000000000000000000000000000000000"`）实现 CAS 原子删除。

---

## 8. 读缓存、限流与失效设计（P3）

### 8.1 位置与职责

在 `daemon/internal/modules/github/internal/data/cache/` 新增纯内存读缓存层（零 SQL、有界 LRU，上限约 500 条目），包装 `GitHubAdapter`：

- **Singleflight 合并**：同一 `(host, account, method, key)` 的并发读合并为 1 次上游调用，防止 UI 切换或同时打开多个视图打爆配额。
- **ETag 条件请求（REST 路径）**：对 `ListPRFiles`、`ListPRCommits`、`ListRepoLabels` 等 REST 读保留 `ETag` 与响应体，过期后带 `If-None-Match` 校验，命中 `304 Not Modified` 不消耗 GitHub Primary Rate Limit。
- **TTL 分级策略**：

| 数据类别                                  | 建议 TTL | 备注                                                    |
| ----------------------------------------- | -------- | ------------------------------------------------------- |
| `GetRepo` / `ListRepoLabels` / `Branches` | 3 分钟   | 变化低频，支持强制刷新绕过                              |
| `GetRepoFileContent(ref=commitSHA)`       | 10 分钟  | 40 位 hex commit SHA 内容不可变，长缓存安全             |
| `GetPullRequest` / `SearchPullRequests`   | 20 秒    | 平衡列表切换流畅度与实时性                              |
| `ListPRChecks`                            | 10 秒    | 当 `checks_status` 为 `running`/`pending` 时缩短至 5 秒 |
| `ListPRThreads` / `Comments` / `Reviews`  | 20 秒    | 变更后精准失效                                          |

### 8.2 写后精准失效矩阵

| 写操作类别                                                | 失效范围                                                                |
| --------------------------------------------------------- | ----------------------------------------------------------------------- |
| PR 属性变更（Update/Draft/Close/Reopen/AutoMerge/Labels） | `(repo, pr)` 的详情、Timeline + 该 `repo` 及跨仓的列表/搜索缓存         |
| `Merge` / `UpdateBranch` / `DeleteBranch`                 | `(repo, pr)` 全部子资源（详情/Commits/Files/Checks/Timeline）+ 列表缓存 |
| `SubmitReview` / `Reply` / `Resolve` / `ReviewComment`    | `(repo, pr)` 的详情、Reviews、Threads、Timeline                         |
| `Create/Update/DeletePRComment`                           | `(repo, pr)` 的详情、Comments、Timeline                                 |
| `SetPRFilesViewed`                                        | `(repo, pr)` 的 ViewedFiles                                             |
| `Add/RemoveReaction`                                      | `(repo, pr)` 对应对象缓存（详情/Comments/Reviews/Threads）              |
| `SwitchAccount` / `Logout`                                | 清空该 `host` 全部缓存                                                  |

### 8.3 租约式 PR Watcher（P3）

- `modules/github/internal/biz/watcher` 维护一个按 `(host, owner, repo, number)` 索引的租约表，**不实现常驻启动循环**；仅在首个 `WatchGitHubPullRequest` 到达时经 `infra/asyncjobqueue` 启动轻调度，所有租约过期或 `Unwatch` 后自动停止。
- 轮询间隔自适应：`checks_status ∈ {pending, running}` 为 15s，其余 open PR 为 45s，merged/closed PR 自动结束观察。
- 仅在摘要指纹 `(head_sha, status, is_draft, mergeability, checks_status, review_status, comment_count, unresolved_thread_count, updated_at)` 变化时，向 `infra/stream` 发布 `github_pr.updated`。

---

## 9. 私有仓库媒体代理设计（P3 选配）

私有仓库 PR 描述与评论中内嵌的 GitHub 图片/附件（如 `https://github.com/user-attachments/assets/...`、`https://user-images.githubusercontent.com/...`、`https://private-user-images.githubusercontent.com/...`）在 Electron renderer 直接加载会因无登录态而 404。

- **挂载点**：`modules/github` 暴露 `HTTPRoutes []route.HTTP`，在 `daemon/cmd/daemon/composition.go` 追加至 `server.Routes.HTTP`（与 `files.HTTPRoutes` 同级，复用 daemon 本地鉴权中间件）。
- **端点**：`GET /api/v1/github/media?url=<encoded>&host=<optional>`。
- **安全护栏**：
  1. 严格域名白名单（仅允许 `github.com`、`*.githubusercontent.com`、`*.githubassets.com` 及已登录的 GHES host），禁止内网 IP / 非 HTTPS，防止 SSRF。
  2. 首跳带当前账号 `Authorization: Bearer <token>` 请求；发生跨域重定向至签名 S3/Azure URL 时剥离 `Authorization`（复用 `newLogHTTPClient` 的重定向守卫）。
  3. 仅透传安全媒体 `Content-Type`（`image/*`、`video/*`），响应体上限 25 MiB，附带 `Cache-Control: private, max-age=300` 与 `X-Content-Type-Options: nosniff`。

---

## 10. 前端对接影响面（`packages/data-service` & `packages/features/pull-request`）

Daemon 按波次交付后，前端的最小对接工作量如下：

| 波次 | `packages/data-service` 改动                                                                                                                                                     | `packages/features/pull-request` 改动                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| P0   | `mapCheckRun` 映射 `workflowRunId`；重新生成 `@batonai/proto`                                                                                                                    | `rerunChecks` 优先传 `workflowRunId`；验证登录态与 resolve/update 状态保持                                                              |
| P1   | `IGithubPullRequestDataService` 增加 `search`、`listViewedFiles`、`setFilesViewed`、`updateReviewComment`、`deleteReviewComment`；`IGithubRepoDataService` 增加 `getFileContent` | 列表切 `search` 展示增删行/review/checks 摘要；Code tab 接入多行评论、`diff_hunk` 锚点、行内评论编辑、Viewed Files 远端同步与上下文展开 |
| P2   | 新增 branches / reviewers / mentionables / references / timeline / reactions / deleteBranch 方法                                                                                 | base 分支下拉、reviewer 编辑、Timeline 富事件、Reactions 交互、`⋯` 菜单独立删分支、`@`/`#` 补全                                         |
| P3   | 接入 `github_pr` stream topic 与 `Watch/Unwatch`；Markdown 图片 URL 重写到代理                                                                                                   | 替换前端 `setInterval` 轮询为 daemon 推送；按需接入 `GitHubAuthService` 应用内登录                                                      |

---

## 11. 分波次实施计划与验收标准

| 波次   | 交付范围                                                                                             | 验收标准                                                                                                                                               |
| ------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wave 0 | P0 4 处联调断层修复 + `workflow_run_id` proto 追加                                                   | `make proto`、`node scripts/proto-breaking.mjs`、`go test ./daemon/...` 全过；真实 `/pulls` 页面完成登录检测、列表、编辑、resolve、rerun failed 全链路 |
| Wave 1 | P1 GraphQL 列表与跨仓搜索 + Code Review 5 项 RPC + `GetRepoFileContent`                              | 新增接口 `infra/github`、`modules/github`、`cmd/daemon` 集成测试覆盖正常/错误/GHES 降级；百条 PR 列表单次搜索返回完整摘要                              |
| Wave 2 | P2 Branches / Reviewers / Mentionables / References / Timeline / Reactions / DeletePRBranch / Revert | 覆盖 `211010`–`211014` 错误码映射与 `DeletePRBranch` CAS 防误删单测；更新 `docs/status-codes.md`、`AGENTS.md` 索引                                     |
| Wave 3 | P3 内存 Read Cache + ETag + Singleflight + 租约式 `github_pr` 推送 + 私有仓媒体代理                  | 并发重复读压测命中 singleflight；写后缓存失效 100% 覆盖；无订阅 0 后台请求；媒体代理 SSRF 单测通过                                                     |

每次波次合并前必须通过：

- `make proto` 与 `node scripts/proto-breaking.mjs`
- `go test -race ./daemon/internal/infra/github/... ./daemon/internal/modules/github/... ./daemon/cmd/daemon -run TestGitHub`
- `golangci-lint run`
- 前端 `pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`

---

## 12. 待确认决策项

在进入 Wave 0 / Wave 1 编码前，以下 4 点建议先确认：

1. **列表仓库范围默认行为（G01 / Q10）**：`SearchGitHubPullRequests` 在 UI 侧默认是「仅搜本地已登记 folder project 解析出的仓库」，还是提供「全部账号参与的 PR（不限本地项目）」切换开关？
2. **详情聚合读 RPC 是否需要**：当前打开 PR 详情会并发发 9 个 RPC；是先保持细粒度 RPC + P3 内存缓存，还是在 P1 直接新增一个 `GetGitHubPullRequestBundle` 聚合 RPC 减少前端请求数？
3. **P2 边界裁剪**：`RevertGitHubPullRequest`、Reactions、`@`/`#` 补全是否全部纳入 P2，还是先只做 Branches + Reviewers + DeleteBranch + Timeline？
4. **私有仓媒体代理（§9）与应用内登录（G19）优先级**：是否排进 P3，还是提前到 P1/P2 一并解决？
