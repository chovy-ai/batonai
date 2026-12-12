# 二-0：Service 与 DataService 接口设计

> 日期：2026-12-12
> 对应方案：`docs/t3-pr-review-port-plan.md` §4.2–§4.4、§5
> 原则：data-service 无状态、只做 proto ↔ 领域类型转换；`features/pull-request` 仅暴露 `IPullRequestService`；不引入 view-model 层；不出现 T3 词汇。

## 1. 领域类型（`packages/data-service/src/github-pull-request-data/github-pull-request-data.interface.ts`）

- `GitHubRepoRef`: `{ host: string; owner: string; repo: string }`
- `PullRequestRef`: `{ repo: GitHubRepoRef; number: number }`
- `GitHubUser`: `{ login: string; avatarUrl: string; htmlUrl: string }`
- `GitHubLabel`: `{ name: string; color: string; description: string }`
- `GitHubPageInfo`: `{ nextPage: number; endCursor: string; hasNextPage: boolean; totalCount: number }`
- `PullRequestStatus`: `'open' | 'closed' | 'merged'`
- `PullRequestReviewStatus`: `'none' | 'pending' | 'approved' | 'changes_requested'`
- `PullRequestChecksStatus`: `'none' | 'pending' | 'running' | 'passed' | 'failed' | 'cancelled'`
- `PullRequestMergeability`: `'mergeable' | 'conflicting' | 'behind' | 'blocked' | 'unknown'`
- `PullRequestMergeMethod`: `'merge' | 'squash' | 'rebase'`
- `PullRequestReviewEvent`: `'approve' | 'request_changes' | 'comment'`
- `GitHubPullRequest`: 与 proto `GitHubPullRequest` 一一对应（`host`, `owner`, `repo`, `number`, `nativeRef`, `htmlUrl`, `title`, `body`, `author`, `status`, `isDraft`, `baseBranch`, `headBranch`, `headSha`, `additions`, `deletions`, `changedFiles`, `mergeability`, `mergeStateStatus`, `autoMergeMethod`, `checksStatus`, `reviewStatus`, `unresolvedThreadCount`, `commentCount`, `labels`, `assignees`, `requestedReviewers`, `mergedAt`, `closedAt`, `createdAt`, `updatedAt`）
- `GitHubPullRequestCommit`、`GitHubPullRequestFile`、`GitHubCheckRun`、`GitHubReview`、`GitHubReviewThreadComment`、`GitHubReviewThread`、`GitHubComment`、`GitHubPendingComment`、`GitHubCheckJobLog`、`GitHubPullRequestDiff`、`GitHubMergeResult`

## 2. 四个 DataService

### 2.1 `IGitHubPullRequestDataService`

- 文件：`packages/data-service/src/github-pull-request-data/github-pull-request-data.interface.ts`
- 服务 ID：`gitHubPullRequestDataService`
- 协议来源：`@batonai/proto/daemon/v1/github` 的 `GitHubPullRequestService` 与 `GitHubIssueService`（仅 `setGitHubIssueLabels`）
- 账号选择：所有请求 `accountLogin` 固定传 `''`（复用本机 `gh` 当前账号）
- 方法：
  - 查询：`list`, `get`, `listCommits`, `listFiles`, `getDiff`, `listChecks`, `getJobLog`, `listReviews`, `listReviewThreads`, `listComments`
  - 变更：`update`, `setLabels`, `setDraft`, `close`, `reopen`, `merge`, `setAutoMerge`, `updateBranch`, `submitReview`, `createComment`, `updateComment`, `deleteComment`, `replyToReviewThread`, `setReviewThreadResolved`, `rerunChecks`

### 2.2 `IGitHubRepoDataService`

- 文件：`packages/data-service/src/github-repo-data/github-repo-data.interface.ts`
- 服务 ID：`gitHubRepoDataService`
- 协议来源：`GitHubRepoService`
- 方法：`resolveLocal(path)`, `get(repo)`, `listLabels(repo, page?)`

### 2.3 `IGitHubAuthDataService`

- 文件：`packages/data-service/src/github-auth-data/github-auth-data.interface.ts`
- 服务 ID：`gitHubAuthDataService`
- 协议来源：`GitHubAuthService`（只读）
- 方法：`getStatus()` → `GitHubAuthStatus`（`installed`, `ghVersion`, `accounts`）

### 2.4 `IPullRequestPresentationDataService`

- 文件：`packages/data-service/src/pull-request-presentation-data/pull-request-presentation-data.interface.ts`
- 服务 ID：`pullRequestPresentationDataService`
- 存储后端：`IAppStorageService`（同步读写 + zod 校验）
- 持久化键：
  - `pull-request-list-preferences:v1`：筛选、排序、分组、搜索偏好
  - `pull-request-pending-reviews:v1`：按 PR 存 pending comments、review 正文、评论框草稿
  - `pull-request-viewed-files:v1`：按 PR 与 `headSha` 存本地已查看文件列表
  - `pull-request-layout:v1`：详情面板宽度、文件树开合与宽度、隐藏测试文件、评论筛选、diff 视图模式与换行

## 3. `IPullRequestService`（`packages/features/pull-request`）

- 文件：`packages/features/pull-request/src/pull-request/pull-request.interface.ts`
- 服务 ID：`pullRequestService`
- 依赖：`IInstantiationService`, `IGitHubPullRequestDataService`, `IGitHubRepoDataService`, `IGitHubAuthDataService`, `IPullRequestPresentationDataService`, `IAgentConversationDataService`
- 构造函数不发起 IO；首屏状态检查与仓库解析在显式 `activate()` / `refresh()` 或启动 job 中触发。

### 3.1 Model（`IPullRequestModel`）

- `availability`: `'checking' | 'ready' | 'gh_missing' | 'unauthenticated' | 'no_repository'`
- `authStatus?: GitHubAuthStatus`
- `activeAccountLogin?: string`
- `repositories: readonly ResolvedGitHubRepository[]`
- `failedProjectPaths: readonly string[]`
- `list: IPullRequestListModel`（筛选条件、排序、分组模式、搜索词、加载/错误态、原始列表、派生 getter：`filteredPullRequests`、`groupedPullRequests`、`availableAuthors`、`availableLabels`）
- `selectedRef?: PullRequestRef`
- `activeDetail?: IPullRequestDetailModel`（当前选中 PR 的详情、仓库权限、commits、files、diff、checks、reviews、reviewThreads、comments、jobLogs、pendingComments、viewedFiles、当前 tab、进行中/错误态、派生 getter：`conversationItems`、`timelineItems`、`checksSummary`、`mergeActionState`、`changeBreakdown`）
- `layout: PullRequestLayoutPreferences`

### 3.2 Managers

- `PullRequestListManager`（单例）：并发解析 folder project → `GitHubRepoRef`（上限 4），并发拉取各仓库 PR 列表并合并，提供客户端筛选/排序/分组与行级乐观覆盖。
- `PullRequestManager`（按 PR key 管理，内存缓存，可刷新）：并行加载 PR 详情与子资源，执行各类变更命令并刷新受影响数据；checks 为 `pending`/`running` 且详情可见时 15s 轮询，不可见即停。

### 3.3 公开命令

- 生命周期与列表：`activate`, `deactivate`, `recheckAvailability`, `refreshList`, `setListFilters`, `resetListFilters`, `setSearchQuery`, `setSort`, `setGroupBy`, `selectPullRequest`, `clearSelection`, `updateLayout`
- 详情变更：`setActiveTab`, `refreshDetail`, `updateTitle`, `updateBody`, `toggleDescriptionTask`, `setBaseBranch`, `setLabels`, `merge`, `setDraft`, `close`, `reopen`, `updateBranch`, `setAutoMerge`, `rerunChecks`, `readJobLog`
- 会话与评审：`createComment`, `updateComment`, `deleteComment`, `replyToReviewThread`, `setReviewThreadResolved`, `addPendingComment`, `updatePendingComment`, `removePendingComment`, `setReviewDraftBody`, `setCommentDraftBody`, `submitReview`, `setFileViewed`
