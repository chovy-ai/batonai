# T3 Code PR Review UI 移植实施方案

> 日期：2026-12-12
> 状态：方案评审中；§1 的决策已确认，§12 列出仍待确认的细节
> 基线：T3 Code `71f66999e`（`origin/main`，本地只读 worktree `t3code-worktrees/pr-review`），BatonAI `4b694834`（`origin/main`，分支 `codex/t3-pr-review-port`）
> 前序：[T3 Code 主页面移植实施方案](t3-ui-port-plan.md)（下称「主页面方案」）。主页面方案的 D6 把 GitHub / PR 列为不做，本方案补上 PR 这一块，做法沿用它的「先挪、后改」。

把 T3 Code 的 GitHub PR 页面搬进 BatonAI：先把源码原样暂存进仓库，再按 BatonAI 的分层和代码规范，照 T3 的 UI 重写成 BatonAI 自己的模块。数据只接 daemon 已有的 `modules/github`，daemon 本期不改。

## 1. 已定决策

| 编号 | 事项         | 决定                                                                                                                               |
| ---- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| R1   | 做法         | 先挪、后改，两步分开。阶段一只要求文件落进仓库，不要求能编译、能运行                                                               |
| R2   | 暂存         | `vendor/t3code/`，保留上游路径，带 `LICENSE`、`README.md`、`MANIFEST.tsv`；改写完成后整目录删除                                    |
| R3   | 范围         | 只做 PR 本身：列表页（P1）、详情外壳与动作（P2）、Summary 与评论（P3）、Timeline（P4）、Code 标签与行内 review（P5）、Checks（P6） |
| R4   | 不做、不迁移 | Stack（P7）、AI 导览（P8）；与对话的全部联动（P9）；交给 AI 的 handoff；多环境、多 host（GitLab 等）；Saved views                  |
| R5   | daemon       | 不改。缺数据的 UI 保留外观、行为简化，缺口列清单（[§5](#5-能力对照与缺口)）                                                        |
| R6   | proto        | 只给 `packages/proto/package.json` 的 `exports` 补一条 `./daemon/v1/github`；不改 `.proto`、不重新生成代码                         |
| R7   | diff 渲染    | 照 T3 引入 `@pierre/diffs` `1.7.0-beta.4` 和 `@pierre/trees` `1.0.0`（均为 Apache-2.0），只装在 `packages/ui`                      |
| R8   | Markdown     | 复用 `packages/ui/markdown`（react-markdown），补 GitHub alerts、task list、emoji 别名；不引入 `@pierre/words`                     |
| R9   | 虚拟列表     | 用已有的 `@tanstack/react-virtual` 替代 `@legendapp/list`                                                                          |
| R10  | 入口         | 侧栏底部入口、命令面板入口、路由 `/pulls`；不从对话进入                                                                            |
| R11  | 规范         | 主页面方案 §1「继续遵守 / 改用 T3」表照旧适用                                                                                      |
| R12  | 基线与提交   | T3 基线 `71f66999e`；每个波次一个提交，分支 `codex/t3-pr-review-port`                                                              |

## 2. 范围

### 2.1 功能清单

按 T3 `apps/web/src/components/pullRequest/` 的组划分。行数不含测试。

| 组  | 用户能看到、能操作的                                                                                                                                                                               | T3 行数 | 本期 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---- |
| P1  | `/pulls` 页：左列表、右详情；搜索；筛选（状态、我参与 / 我创建、作者、labels、review 状态、checks、draft）；排序；分组；行内状态、labels、分支、增删行、checks；hover 快捷操作；空状态和不可用状态 | 6 656   | 做实 |
| P2  | 详情头：面包屑、可编辑标题、作者 / 分支 / base 分支 / 增删统计；合并按钮与合并方式；⋯ 菜单（关闭、重开、draft / ready、更新分支、自动合并、复制链接、在 GitHub 打开、刷新）；骨架屏；tab 切换      | 9 190   | 做实 |
| P3  | Summary tab：可编辑描述、labels、reviewers、会话区（对话区评论与 review thread 混排、筛选、回复、resolve、编辑）、底部评论框（评论 / review 两种模式）                                             | 4 148   | 做实 |
| P4  | Timeline tab：opened、commit、评论、review、merged、closed，连续评论合并成一组                                                                                                                     | 1 120   | 做实 |
| P5  | Code tab：文件树、虚拟化 diff、统一 / 分栏、换行、全部展开折叠、隐藏测试文件、Viewed 勾选、行内评论、行内 review thread、提交 review                                                               | 4 761   | 做实 |
| P6  | 详情头的 checks 状态行与弹层、checks 列表、重跑、作业日志                                                                                                                                          | 239     | 做实 |
| P7  | Stack 菜单、层级                                                                                                                                                                                   | 831     | 不做 |
| P8  | Guide tab、AI 导览                                                                                                                                                                                 | 1 895   | 不做 |
| P9  | 对话关联 PR、关联对话框、checkout 到对话、对话里的链接预览、右侧面板 PR 页签、对话详情 PR 行                                                                                                       | 4 213   | 不做 |

### 2.2 规模

阶段一清单（[§3](#3-阶段一挪)）实测 **204 个文件、约 9.3 万行**，其中：

| 类别          | 文件 | 行数                                                 |
| ------------- | ---- | ---------------------------------------------------- |
| Web 源码      | 103  | 29 104                                               |
| Web 测试      | 35   | 6 093                                                |
| packages 源码 | 37   | 8 190                                                |
| packages 测试 | 24   | 3 209                                                |
| 参考件与文案  | 5    | 约 4.6 万（`en.json`、`zh.json` 是整份文案，占大头） |

去掉数据绑定、i18n 包装、handoff 和 T3 独有能力后，预计落地约 1–1.3 万行（不含测试）。

## 3. 阶段一：挪

### 3.1 工具

`docs/t3-ui-port/tools/t3_vendor.py` 已改为可传参，默认行为不变：用 `build --check docs/t3-ui-port/phase-1-manifest.tsv` 回归，主页面清单的 1101 个文件仍完全一致。

- 新增选项：`--profile`、`--baseline`、`--modules`、`--follow`、`--keep`、`--drop`、`--exclude`、`--extra`、`--no-text`。`build`、`copy`、`report` 必须用同一套选项。
- 新增 profile `pr-review`，选项全部写在脚本里，评审时可以逐条看：
  - 基线：`71f66999e`。
  - 整模块拷贝：G2（列表）、G3（其余 `components/pullRequest/`）。
  - 闭包可以追进：G6（diff）、C3（通用 lib / hooks）。
  - `keep`：主页面方案划为业务层、但这次属于 PR 纯逻辑的包子路径，如 `client-runtime/pull-request-*`、`change-request-links`、`diff-*`，`shared/pullRequestAnchor`、`changedFileKind`、`markdownGithubAlerts`、`diffCutLines`。
  - `drop`：只服务于不做的页面的包子路径，如 `review-guide-tour`、`state/thread-sort`、`keybindings`、`themePalettes`。
  - `exclude`：C3 里 PR 页面间接引到、但 BatonAI 已有自己实现的应用接线，如 settings、theme、i18n 运行时、shortcuts、对话 / composer / 终端 / 预览相关的 lib 和 hooks；以及本地 diff 面板的 `diffPanelStore`、对话里的 `reviewCommentContext`。
  - `extra`：`LICENSE`、`en.json`、`zh.json`；参考件 `packages/contracts/src/pullRequest.ts` 和 `patches/@pierre__diffs@1.7.0-beta.4.patch`。
- `RULES` 只改了一处：G5 去掉 `PullRequestCandidatePicker`、`pullRequestLinkContextMenu`、`pullRequestProjectAssignment`。它们服务 PR 页面本身，归入 G3。

### 3.2 清单内容

| 模块               | 文件 | 行数   | 内容                                                                                                                                                                        |
| ------------------ | ---- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G2                 | 19   | 6 624  | 列表页、筛选、行、骨架屏、列表推导逻辑、路由                                                                                                                                |
| G3                 | 51   | 17 826 | 详情、Summary、Timeline、Code、Checks、Markdown、review、已看文件                                                                                                           |
| G6                 | 14   | 2 466  | `StyledDiffCodeView`、`DiffFileTree`、`DiffCommentAnnotation`、`DiffWorkerPoolProvider`、`lib/diffRendering` 等                                                             |
| C3                 | 19   | 2 188  | `useLocalStorage`、`useCopyToClipboard`、`useLiveRefresh`、`RelativeTime`、`timestampFormat`、`observeResize`、`pierre-icons`、`pierre-tree-theme`、`syntaxHighlighting` 等 |
| pkg:client-runtime | 21   | 4 705  | `pullRequestMarkdown`、`githubEmojiAliases`、`diffFileOrder`、`pullRequestQuery`、`pullRequestReactions`、`pullRequestEditing` 等                                           |
| pkg:shared         | 16   | 3 485  | `pullRequestAnchor`、`changedFileKind`、`markdownLinks`、`markdownGithubAlerts`、`markdownTaskEdits`、`diffCutLines` 等                                                     |

### 3.3 切断的依赖（cut edge）

清单内文件 import、但不拷贝的上游文件。改写时用 BatonAI 的对应物替换。

| 上游                                                                                                            | 用途                          | BatonAI 的替换                                                                           |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| C1：`components/ui/*`（25 个控件，引用 124 次）                                                                 | 基础控件                      | `@batonai/ui/components` 已有 24 个；`open-popups` 不需要（见 [§4.6](#46-ui-组件)）      |
| C2：`state/pullRequests`、`state/query`、`rpc/atomRegistry` 等 9 个                                             | Effect Atom 数据绑定          | `IPullRequestService` + GitHub data-service                                              |
| A1：`RightPanelTabs`、`rightPanelStore`、`WorkspacePageHeader` / `Breadcrumb` / `PageContainer`、`uiStateStore` | 列表页右侧详情框、页头        | shell 的 `/pulls` 页布局 + `@batonai/ui` 的 `standalone-page` 和 `workspace-layout` 部件 |
| A2：`SavedViewsMenu`、`ProjectFavicon`、`sidebarProjectGrouping`                                                | 保存视图、项目图标、项目分组  | Saved views 不做；项目图标用 `FolderProject.iconDataUrl`                                 |
| A4a：`ChatMarkdown`、`ChatMarkdownMedia`、`MediaVideoPlayer`、`wordsHast`                                       | Markdown 渲染                 | `@batonai/ui` 的 `markdown`（R8）                                                        |
| A5：`composerDraftStore`、`composerFocusRedirect`                                                               | handoff 写入 composer         | 不做（R4）                                                                               |
| A9：`commandPaletteBus`                                                                                         | 命令面板                      | shell 命令面板                                                                           |
| B1：`FileExplorerPane`、`fileTreeExpansion`                                                                     | Code tab 文件树容器           | `code-review` 内自建（基于 `@pierre/trees`）                                             |
| B3：`browser/useOpenLink`                                                                                       | 打开外链                      | `markdown-external-link` 现有的外链打开方式                                              |
| B4：`keybindings`、`themePalette`                                                                               | 快捷键、主题                  | 快捷键只保留评论框 `⌘Enter` 提交；主题用 BatonAI token                                   |
| B5：`speech/useTextFieldSpeech`                                                                                 | 评论框语音输入                | 不做                                                                                     |
| B6：`WorkflowRunsAbout`                                                                                         | checks 区的 workflow 说明     | 不做                                                                                     |
| G1：`SourceControlAppAccessNotice`、`sourceControlPresentation`、`state/sourceControlActions`、`state/vcs`      | GitHub App 授权提示、checkout | 不可用状态改为 gh 安装 / 登录提示；checkout 不做                                         |
| G4：Stack、Guide 相关 6 个                                                                                      | P7、P8                        | 改写时删掉引用（R4）                                                                     |
| G5：`PullRequestThreadLinks`                                                                                    | 关联对话列表                  | 删掉引用（R4）                                                                           |

### 3.4 步骤

1. `python3 docs/t3-ui-port/tools/t3_vendor.py build --upstream ../t3code --profile pr-review --out vendor/t3code/MANIFEST.tsv`（先在空目录生成到临时位置，再 copy）。
2. `copy --profile pr-review --manifest … --dest vendor/t3code`，按清单从 `71f66999e` 原样拷贝，不改内容、不重新格式化。
3. 放入 `README.md`：基线、profile、只读声明、「T3 Code 源码的非官方衍生用途，不使用其名称和标识」。
4. 成对修改三处：`biome.json` 的 `files.includes` 加 `!vendor`；`scripts/arch/lint-suppressions.mjs` 跳过 `vendor`；`.gitattributes` 加 `vendor/t3code/** linguist-vendored=true`。
5. `verify --manifest vendor/t3code/MANIFEST.tsv --dest vendor/t3code`，逐文件校验 sha256。
6. 连同工具改动、本方案，作为阶段一的一个提交。

### 3.5 完成标准

- 204 个文件全部到位，哈希与 `71f66999e` 一致，`verify` 通过。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 的结果与合入前相同。
- `apps/`、`packages/` 下没有任何改动。

## 4. 新模块设计

### 4.1 词汇

架构文档 §9.8 目前没有 GitHub 词条，二-0 补齐。取值以 `daemon/internal/infra/github/github.md` 和 `github.proto` 为准。

| T3                                           | BatonAI                                                                            | 说明                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| pull request / change request                | pull request，界面文案「PR」                                                       | 只有 GitHub，不做 MR / CR 切换（`changeRequestTerm` 丢弃）       |
| `state`：open / closed / merged              | `status`：`open` / `closed` / `merged`                                             | `isDraft` 独立                                                   |
| `reviewDecision`                             | `reviewStatus`：`none` / `pending` / `approved` / `changes_requested`              |                                                                  |
| `checksState`                                | `checksStatus`：`none` / `pending` / `running` / `passed` / `failed` / `cancelled` |                                                                  |
| `mergeability`                               | `mergeability`：`mergeable` / `conflicting` / `behind` / `blocked` / `unknown`     |                                                                  |
| review thread                                | review thread（`reviewThread`）                                                    | 不单独叫 thread，避免与主页面方案的「thread → conversation」冲突 |
| issue comment                                | comment                                                                            | 对话区评论                                                       |
| review comment draft、pending review         | pending comment                                                                    | 只在客户端，避开已有的 `draft`（对话草稿）                       |
| verdict：approve / request-changes / comment | `event`：`approve` / `request_changes` / `comment`                                 | 与 `SubmitGitHubPRReview` 一致                                   |
| files viewed                                 | viewed file                                                                        | 只存本地                                                         |
| project / environment                        | folder project                                                                     | environment 不出现                                               |
| repository `owner/name`                      | `GitHubRepoRef { host, owner, repo }`                                              |                                                                  |

### 4.2 分层落位

```text
packages/proto/
  package.json                        exports 补 ./daemon/v1/github（R6）
packages/data-service/src/
  github-pull-request-data/           IGitHubPullRequestDataService
  github-repo-data/                   IGitHubRepoDataService
  github-auth-data/                   IGitHubAuthDataService
  pull-request-presentation-data/     IPullRequestPresentationDataService
packages/ui/src/components/
  pull-request/                       PR 的纯展示组件（列表、详情头、评论、timeline、checks、review 表单）
  code-review/                        基于 @pierre/diffs、@pierre/trees 的 diff 视图、文件树、行内批注、Worker 池
  markdown/                           扩展：GitHub alerts、task list、emoji 别名、PR 描述用的 task 勾选回调
packages/features/pull-request/       新 feature：IPullRequestService、model、managers、views
apps/desktop/src/renderer/shell/      /pulls 路由、页面布局、侧栏底部入口、命令面板项
vendor/t3code/                        阶段一暂存，二-4 删除
```

| T3 的东西                                                               | 落到哪                                                                  |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `*.logic.ts` 与 `client-runtime` / `shared` 里只被 feature 用到的纯函数 | `features/pull-request/src/pull-request/impl/` 内的纯函数，测试随之改写 |
| 被 `packages/ui` 组件用到的纯函数（markdown、diff 排序、文件分类）      | `packages/ui` 内，与组件同目录                                          |
| 只收 props 的行、卡片、徽章、表单、tab 内容块                           | `packages/ui/src/components/pull-request/`                              |
| diff 渲染、文件树、行内批注                                             | `packages/ui/src/components/code-review/`                               |
| Effect Atom 查询与 mutation、乐观覆盖、轮询                             | `IPullRequestService` 的 manager                                        |
| zustand store、`useLocalStorage`                                        | service model；要持久化的经 `IPullRequestPresentationDataService`       |
| 组装数据与组件的视图（observer + useService）                           | `features/pull-request/src/views/`                                      |
| `_chat.pull-requests` 路由、列表 / 详情分栏与宽度                       | `apps/desktop` 的 shell                                                 |
| gt-react 文案                                                           | `defineMessages`，zh-CN 与 en-US；初稿取自 `en.json` / `zh.json`        |
| `lucide-react`                                                          | `@batonai/ui/icons`                                                     |

### 4.3 data-service

data-service 只做 proto ↔ 领域类型的转换（下划线 → 驼峰，`Timestamp` → ISO 字符串），不持有状态（TS-DS-01）。所有方法都带 `ref` 或 `repo`，`accountLogin` 一律传空串，即使用 gh 当前账号。

**领域类型**（`github-pull-request-data.interface.ts`，字段与 proto 一一对应）：

| 类型                      | 来源 proto                 | 主要字段                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GitHubRepoRef`           | `GitHubRepoRef`            | `host`、`owner`、`repo`                                                                                                                                                                                                                                                                                                                                                                          |
| `PullRequestRef`          | —                          | `repo: GitHubRepoRef`、`number`                                                                                                                                                                                                                                                                                                                                                                  |
| `GitHubPullRequest`       | `GitHubPullRequest`        | `number`、`nativeRef`、`htmlUrl`、`title`、`body`、`author`、`status`、`isDraft`、`baseBranch`、`headBranch`、`headSha`、`additions`、`deletions`、`changedFiles`、`mergeability`、`mergeStateStatus`、`autoMergeMethod`、`checksStatus`、`reviewStatus`、`unresolvedThreadCount`、`commentCount`、`labels`、`assignees`、`requestedReviewers`、`createdAt`、`updatedAt`、`mergedAt`、`closedAt` |
| `GitHubPullRequestCommit` | `GitHubPRCommit`           | `sha`、`message`、`authorName`、`authorLogin`、`htmlUrl`、`committedAt`                                                                                                                                                                                                                                                                                                                          |
| `GitHubPullRequestFile`   | `GitHubPRFile`             | `filename`、`previousFilename`、`status`、`additions`、`deletions`、`patch`                                                                                                                                                                                                                                                                                                                      |
| `GitHubCheckRun`          | `GitHubCheckRun`           | `kind`、`jobId`、`checkSuiteId`、`name`、`workflowName`、`status`、`conclusion`、`detailsUrl`、`startedAt`、`completedAt`                                                                                                                                                                                                                                                                        |
| `GitHubReview`            | `GitHubPRReview`           | `id`、`author`、`decision`、`body`、`commitSha`、`submittedAt`                                                                                                                                                                                                                                                                                                                                   |
| `GitHubReviewThread`      | `GitHubPRThread`           | `nativeRef`、`path`、`line`、`side`、`isResolved`、`isOutdated`、`comments: GitHubReviewThreadComment[]`                                                                                                                                                                                                                                                                                         |
| `GitHubComment`           | `GitHubComment`            | `id`、`author`、`body`、`htmlUrl`、`createdAt`、`updatedAt`                                                                                                                                                                                                                                                                                                                                      |
| `GitHubPendingComment`    | `GitHubReviewDraftComment` | `path`、`line`、`side`、`body`                                                                                                                                                                                                                                                                                                                                                                   |

**`IGitHubPullRequestDataService`**（`GitHubPullRequestService` + PR labels 用到的 `GitHubIssueService.SetGitHubIssueLabels`）

| 方法                                                                                                                                         | RPC                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `list(repo, { status, sort, direction, page })`                                                                                              | `ListGitHubPullRequests`                                             |
| `get(ref)`                                                                                                                                   | `GetGitHubPullRequest`                                               |
| `listCommits(ref, page)`、`listFiles(ref, page)`、`getDiff(ref, maxBytes)`                                                                   | `ListGitHubPRCommits`、`ListGitHubPRFiles`、`GetGitHubPRDiff`        |
| `listChecks(ref)`、`getJobLog(repo, jobId)`、`rerunChecks(repo, { checkSuiteId, failedOnly })`                                               | `ListGitHubPRChecks`、`GetGitHubCheckJobLog`、`RerunGitHubPRChecks`  |
| `listReviews(ref)`、`listReviewThreads(ref, cursor)`、`listComments(ref, page)`                                                              | `ListGitHubPRReviews`、`ListGitHubPRThreads`、`ListGitHubPRComments` |
| `update(ref, { title?, body?, baseBranch? })`                                                                                                | `UpdateGitHubPullRequest`                                            |
| `setLabels(ref, labels)`                                                                                                                     | `SetGitHubIssueLabels`（GitHub 上 PR 的 labels 就是 issue labels）   |
| `setDraft`、`close`、`reopen`、`merge(ref, { method, expectedHeadSha, deleteBranch })`、`setAutoMerge`、`updateBranch(ref, expectedHeadSha)` | 对应同名 RPC                                                         |
| `submitReview(ref, { event, body, commitSha, comments })`                                                                                    | `SubmitGitHubPRReview`                                               |
| `createComment`、`updateComment`、`deleteComment`                                                                                            | 对应同名 RPC                                                         |
| `replyToReviewThread(ref, nativeRef, body)`、`setReviewThreadResolved(ref, nativeRef, resolved)`                                             | `ReplyGitHubPRReviewThread`、`SetGitHubPRReviewThreadResolved`       |

**`IGitHubRepoDataService`**：`resolveLocal(path)` → `ResolveLocalGitHubRepo`；`get(repo)` → `GetGitHubRepo`（权限、默认分支）；`listLabels(repo)` → `ListGitHubRepoLabels`。

**`IGitHubAuthDataService`**：只读，`getStatus()` → `GetGitHubAuthStatus`，用于不可用状态。登录复用本机 gh 的登录态，应用内不发起登录（device flow 不接）。

**`IPullRequestPresentationDataService`**（同步读写当前 desktop profile，写法参照 `conversation-presentation-data`）

| 键               | 内容                                                                  | 对应 T3                                       |
| ---------------- | --------------------------------------------------------------------- | --------------------------------------------- |
| list preferences | 筛选、排序、搜索词                                                    | `t3.pullRequests.preferences`                 |
| pending review   | 按 PR 存 pending comment、review 正文、评论框草稿                     | `t3code:pull-request-review-drafts:v1`        |
| viewed files     | 按 PR 和 `headSha` 存已看文件                                         | 服务端 `filesViewed`（daemon 无，降级到本地） |
| layout           | 详情面板宽度、文件树开合与宽度、隐藏测试文件、评论筛选、diff 视图模式 | `t3code:pull-request-panel-width` 等          |

列表快照和详情快照（T3 的 `listScopes`、`recentDetails`，用于秒开）不持久化，只在 manager 里做内存缓存。

### 4.4 `IPullRequestService`

`features/pull-request` 唯一的公开 service。构造函数不做 IO，启动工作写成 job。

**依赖**：`IGitHubPullRequestDataService`、`IGitHubRepoDataService`、`IGitHubAuthDataService`、`IPullRequestPresentationDataService`，以及读取 folder project 的 `IAgentConversationDataService`（`ConversationListSnapshot.projects`）。

**model（只读）**

- `availability`：`checking` / `ready` / `gh_missing` / `unauthenticated` / `no_repository`。
- `repositories`：folder project → `ResolveLocalGitHubRepo` 得到的 `GitHubRepoRef`，去重；记录解析失败的项目。
- `list`：筛选条件、加载状态、错误、合并后的条目、分组；getter 计算筛选、排序、分组结果（移植自 `pullRequestList.logic`、`pullRequestListGroups.logic`、`pullRequestQuery`）。
- `selected`：当前选中的 `PullRequestRef`。

**manager**

| manager                  | 实例          | 职责                                                                                                                                                                           |
| ------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PullRequestListManager` | 1             | 对每个仓库并发调用 `list`（并发上限 4），合并结果；按筛选在客户端过滤 involvement、author、labels、review、checks、draft；行级乐观覆盖与回滚                                   |
| `PullRequestManager`     | 每个打开的 PR | 详情、commits、files 与 patch、checks、reviews、review threads（游标分页）、comments、timeline 与会话区推导、pending comment、viewed file、当前 tab、各命令的进行中 / 错误状态 |

**命令**（都在 `PullRequestManager` 上，完成后重读受影响的数据）

- 改：`updateTitle`、`updateBody`、`toggleTask`（描述里勾选 task list）、`setBaseBranch`、`setLabels`。reviewers 只读。
- 状态：`merge(method, deleteBranch)`、`setDraft`、`close`、`reopen`、`updateBranch`、`setAutoMerge(enabled, method)`、`rerunChecks(failedOnly)`、`readJobLog(jobId)`。
- 评论：`comment`、`editComment`、`deleteComment`、`reply(reviewThread)`、`setResolved(reviewThread)`。
- review：`addPendingComment(path, line, side, body)`、`updatePendingComment`、`removePendingComment`、`submitReview(event, body)`。提交时带 `commitSha = headSha`，成功后清空 pending。
- 其它：`setFileViewed(path, viewed)`、`setTab`、`refresh`。

**刷新策略**（daemon 没有 PR 推送）

- 打开 PR 时并行拉取详情、commits、files、checks、reviews、review threads、comments。
- mutation 成功后重读受影响的部分；合并、关闭等状态变化同时更新列表行。
- checks 在 `pending` / `running` 且详情可见时轮询，间隔 15 秒，详情不可见即停止。
- 列表手动刷新；切回页面时若距上次加载超过 60 秒则自动刷新。

**派生值的移植**：`pullRequestDetail.logic`（1910 行）中 timeline 构建、会话区合并、合并可用性、动作可见性等写成 `PullRequestManager` model 的 getter 或 impl 内纯函数，原有单测改写为 model 测试；handoff 构建函数（`buildFix*`、`buildAsk*`、`buildExplain*`）丢弃。

### 4.5 视图（`features/pull-request/src/views/`）

| 视图                        | 内容                                                       | 主要来自 T3                                     |
| --------------------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| `pull-request-list-column`  | 列表列：页头、搜索、筛选、分组列表、空态、不可用态         | `PullRequestsColumn`、`PullRequestsPage` 的左半 |
| `pull-request-detail-view`  | 详情外壳：头部、动作、checks 状态行、tab 栏、各 tab 懒挂载 | `PullRequestDetailPanel`                        |
| `pull-request-summary-tab`  | 描述、labels、reviewers、checks 列表、会话区               | `PullRequestSummaryTab`                         |
| `pull-request-timeline-tab` | 虚拟化 timeline                                            | `PullRequestTimelineTab`                        |
| `pull-request-code-tab`     | 文件树 + diff + 行内批注 + Viewed                          | `PullRequestCodeTab`                            |
| `pull-request-composer`     | 底部评论框，评论 / review 两种模式                         | `PullRequestComposer`、`PullRequestReviewForm`  |

每个视图文件不超过 200 行，按部件拆成多个文件。视图只调 `IPullRequestService`，展示交给 `packages/ui`。

### 4.6 UI 组件

**`packages/ui/src/components/pull-request/`**（全部 `memo`、只收 props，带单测和 Storybook）

| 组件组       | 组件（示意）                                                                                                                                                                  | 主要来自 T3                                                                                                                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 状态与图标   | `pull-request-status-icon`、`checks-status-badge`、`review-status-badge`、`pull-request-presentation.ts`                                                                      | `pullRequestPresentation`、`pullRequestIcons`                                                                                                                                                                                        |
| 列表         | `pull-request-list-row`、`pull-request-list-group`、`pull-request-row-actions`、`pull-request-list-empty`、`pull-request-unavailable`、`pull-request-list-skeleton`           | `PullRequestRow`、`PullRequestListRow`、`PullRequestListGroups`、`PullRequestSpeedActions`、`PullRequestListEmptyState`、`PullRequestsUnavailableState`、`PullRequestGhosts`                                                         |
| 筛选         | `pull-request-filter-menu`、`pull-request-compact-filter-menu`、`pull-request-search-field`                                                                                   | `PullRequestListFilters`、`PullRequestCompactFilterMenu`                                                                                                                                                                             |
| 详情头       | `pull-request-detail-header`、`pull-request-title-editor`、`pull-request-crumbs`、`pull-request-base-branch`、`change-breakdown-stat`                                         | `PullRequestDetailLayout`、`PullRequestTitleEditor`、`PullRequestDetailCrumbs`、`PullRequestBaseBranch`、`PullRequestChangeBreakdownStat`、`ChangeBreakdownGrid`                                                                     |
| 动作         | `pull-request-merge-button`、`pull-request-actions-menu`、`inline-action-confirm`                                                                                             | `PullRequestDetailActions`、`PullRequestActionsMenu`、`useInlineActionConfirm`                                                                                                                                                       |
| Checks       | `checks-status-line`、`checks-popover`、`check-run-row`、`check-job-log`                                                                                                      | `PullRequestChecksPopover`、`PullRequestDetailLayout` 的 `ChecksStatusLine`                                                                                                                                                          |
| 评论与会话区 | `pull-request-comment-card`、`review-thread-card`、`pull-request-more-replies`、`resolve-thread-button`、`comment-filter-menu`、`pull-request-reactions`                      | `PullRequestCommentBody`、`PullRequestSummaryTab` 的会话区部件、`PullRequestMoreReplies`、`PullRequestResolveThreadButton`、`PullRequestReactions`                                                                                   |
| 编辑与表单   | `pull-request-markdown`、`pull-request-markdown-editor`、`pull-request-comment-form`、`pull-request-review-form`、`label-picker`、`reviewer-list`（只读）、`candidate-picker` | `PullRequestMarkdown`、`PullRequestMarkdownEditor`、`PullRequestMarkdownTextarea`、`PullRequestCommentForm`、`PullRequestReviewForm`、`PullRequestLabelPicker`、`PullRequestReviewerPicker` 的展示部分、`PullRequestCandidatePicker` |
| Timeline     | `timeline-event-row`、`timeline-comment-group`、`timeline-commit-row`                                                                                                         | `PullRequestTimelineTab` 的行部件                                                                                                                                                                                                    |
| 杂项         | `copyable-code`、`relative-time`（已有则复用）                                                                                                                                | `PullRequestCopyableCode`、`RelativeTime`                                                                                                                                                                                            |

**`packages/ui/src/components/code-review/`**

| 组件                        | 内容                                                                            | 主要来自 T3                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `diff-worker-pool-provider` | `@pierre/diffs` 的 `WorkerPoolManager`，`worker.js?worker`                      | `DiffWorkerPoolProvider`                                                                                         |
| `code-review-view`          | `CodeView` 虚拟化 diff：统一 / 分栏、换行、折叠、文件头点击、滚动恢复、定位文件 | `StyledDiffCodeView`、`useCodeViewScrollRestore`、`useCodeViewFileReveal`、`diffHeaderClick`、`lib/diffCollapse` |
| `code-review-file-tree`     | `@pierre/trees` 文件树、Viewed 勾选、隐藏测试文件                               | `DiffFileTree`、`diffFileTree.logic`、`useHideTestFiles`、`pierre-tree-theme`                                    |
| `diff-comment-annotation`   | 行内评论输入框（`⌘Enter` 提交）                                                 | `DiffCommentAnnotation`、`commentSubmitShortcut`                                                                 |
| `review-thread-annotation`  | 行内 review thread（回复、resolve）                                             | `PullRequestReviewAnnotation`                                                                                    |
| `diff-unavailable-state`    | 超大文件、无 patch 的提示                                                       | `PullRequestDiffUnavailableState`                                                                                |
| `diff-theme.ts`             | 把 BatonAI 的 diff token 转成 `@pierre/diffs` 的主题变量                        | `lib/diffRendering`、`lib/syntaxHighlighting`、`readableSyntaxTheme`                                             |

基础控件：T3 PR 页面用到的 25 个 C1 控件里，BatonAI 已有 24 个；`open-popups`（统计当前打开的弹层，用于 Esc 行为）不搬，改用 base-ui 自身的嵌套弹层处理。

### 4.7 diff 渲染

| T3                                                                 | BatonAI                                                               |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `@pierre/diffs` 的 `CodeView`、`FileDiff`、`parsePatchFiles`       | `code-review/` 内封装，只收 props                                     |
| `@pierre/trees` 文件树                                             | 同上                                                                  |
| `DiffWorkerPoolProvider` + `@pierre/diffs/worker/worker.js?worker` | 同上；electron-vite（Vite 8）原生支持 `?worker`                       |
| `lib/diffRendering.ts` 的主题                                      | `diff-theme.ts`，取 BatonAI 的 diff token，亮暗两套                   |
| 补丁：HTTP `POST /api/pull-requests/diff`（分页）                  | `ListGitHubPRFiles`（逐文件 patch，分页）为主，`GetGitHubPRDiff` 兜底 |
| 展开上下文：`diffFileContents`                                     | 不支持（daemon 无完整文件内容）                                       |

- **依赖**：`@pierre/diffs` 依赖 `shiki ^3 || ^4`，与 `packages/ui` 现有的 `shiki ^4.6.1` 兼容；另带 `diff`、`hast-util-to-html`、`@pierre/theme` 等。`@pierre/trees` 依赖 `preact 11.0.0-beta.0`。版本锁死，不用 `^`。
- **T3 的本地 patch**（472 行）：处理 diff 组件的 shadow root 样式在多个 document（弹出窗口）之间搬移的问题。BatonAI 没有弹出窗口，先不带；二-2 压测时遇到同类问题再通过 pnpm `patchedDependencies` 引入。
- **样式**：`@pierre/diffs` 渲染在 shadow DOM 内，Tailwind 类进不去。照 T3 用 CSS 变量传主题，变量值取自 BatonAI token，不写裸色值。
- **与现有 diff 的关系**：右侧面板现有的 `workspace-diff`（本地改动）本期不动。PR 侧稳定后可以把它也换成 `code-review`，另行决定。

### 4.8 shell

- **路由**：新增 `/pulls`。选中的 PR 和筛选写进路由 search（`repo`、`number`、筛选条件），刷新或前进后退时能还原，与 T3 一致。
- **页面布局**：照 T3 `PullRequestsPage`：左侧列表列，右侧详情面板（可拖拽宽度，最小宽度与默认宽度沿用 T3 的值，宽度经 presentation data 持久化）；窄窗口时详情改为覆盖层。
- **入口**：
  - 侧栏底部 `sidebar-utility-footer` 加「Pull requests」按钮，选中态随路由。
  - 命令面板的 actions 分组加「打开 Pull requests」。
- **注册**：`services.ts` 链上加 `configurePullRequestFeature`；`apps/desktop/package.json` 加 `@batonai/feature-pull-request` 依赖。

### 4.9 文案与图标

- 文案用 `defineMessages('pullRequest', …)`，zh-CN 与 en-US；ui 组件的文案进 `ui-messages.ts`。`t3_facts.py text --root vendor/t3code --module G2 G3` 导出英文原文和 T3 自带的中文译文作初稿。
- 中文术语：PR 保留英文缩写；review 译作「评审」；check 译作「检查」；resolve 译作「标为已解决」；viewed 译作「已查看」。二-0 定稿并入词汇表。
- 图标：`t3_facts.py icons` 导出 lucide 图标清单，经 `@batonai/ui/icons` 再导出；`pierre-icons.ts` 里的 diff 专用图标放进 `code-review/`。

## 5. 能力对照与缺口

T3 的数据能力对照 daemon 现有接口。daemon 不改（R5），「无」和「部分」按最右列处理，并逐项写入二-0 的缺口清单。

| T3 能力                                      | daemon                                                           | 本期处理                                                                                                |
| -------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 列表（多项目合并）                           | 部分：`ListGitHubPullRequests` 只能按单仓库查                    | 对每个仓库分别查询后在客户端合并                                                                        |
| involvement（我参与 / 我创建）               | 无搜索                                                           | 在客户端按 `author`、`requestedReviewers` 与当前账号匹配                                                |
| 筛选项（labels、作者）                       | 部分：`ListGitHubRepoLabels`                                     | labels 来自仓库；作者从已加载的列表汇总                                                                 |
| 增删行（列表）                               | 待核实 `ListGitHubPullRequests` 是否填 `additions` / `deletions` | 为空时行内不显示                                                                                        |
| 详情                                         | 有：`GetGitHubPullRequest`                                       | 做实                                                                                                    |
| 评论、review、review thread、commit          | 有                                                               | 做实，timeline 和会话区在客户端合成                                                                     |
| timeline 其它事件（label、force-push 等）    | 无                                                               | 只显示 opened、commit、comment、review、merged、closed                                                  |
| reactions                                    | 无                                                               | 组件保留，无数据时不渲染                                                                                |
| diff                                         | 有：`ListGitHubPRFiles`、`GetGitHubPRDiff`                       | 做实；GitHub 不给 patch 的大文件显示「未提供 diff」                                                     |
| 展开上下文                                   | 无                                                               | 不能展开                                                                                                |
| 行内评论                                     | 部分：只有 `line` + `side`，没有 `start_line`                    | 单行评论；区间选择不出现                                                                                |
| review thread 定位                           | 部分：没有 `diff_hunk`、`original_line`、`commit_id`             | `line` 落在当前 diff 内时行内显示，否则只在 Summary 会话区显示                                          |
| 提交 review、回复、resolve                   | 有                                                               | 做实                                                                                                    |
| 编辑 / 删除对话区评论                        | 有                                                               | 做实                                                                                                    |
| 编辑 review comment                          | 无                                                               | 不显示编辑                                                                                              |
| viewed file                                  | 无                                                               | 存本地，不同步到 GitHub                                                                                 |
| 变更构成（code / tests / docs）              | 无                                                               | 由文件列表在客户端计算（`changedFileKind`）                                                             |
| checks、重跑、作业日志                       | 有                                                               | 做实                                                                                                    |
| 合并、draft、关闭 / 重开、更新分支、自动合并 | 有                                                               | 做实                                                                                                    |
| 删除分支                                     | 部分：只能在合并时附带                                           | 合并面板里的「合并后删除分支」勾选，默认不勾；菜单里的单独删除不出现                                    |
| revert、approve workflows、合并队列          | 无                                                               | 不出现                                                                                                  |
| 标题、描述、base 分支                        | 有：`UpdateGitHubPullRequest`                                    | 做实；base 分支手输（没有分支列表接口）                                                                 |
| labels                                       | 有：`SetGitHubIssueLabels`                                       | 做实                                                                                                    |
| reviewers                                    | 部分：`UpdateGitHubPullRequest.reviewers` 可设，无候选人接口     | 只读展示，不做编辑                                                                                      |
| @ / # 补全                                   | 无                                                               | 不出现                                                                                                  |
| 推送刷新                                     | 无（只有 `github_auth` topic）                                   | 按 [§4.4](#44-ipullrequestservice) 的刷新策略                                                           |
| 不可用状态                                   | 有：`GetGitHubAuthStatus`、`ResolveLocalGitHubRepo`              | gh 未安装、未登录、没有 GitHub 仓库三种状态；登录复用 gh，只给出 `gh auth login` 指引和「重新检查」按钮 |

## 6. 落位表（节选）

完整的逐文件落位表（`landing.tsv`）在二-0 产出。主要文件：

| T3 文件（行数）                                                                                                                           | 去向                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PullRequestsPage.tsx`（1810）                                                                                                            | 布局 → shell；URL 同步、乐观覆盖 → `PullRequestListManager`；左列 → `pull-request-list-column` 视图          |
| `pullRequestList.logic.ts`（1170）                                                                                                        | feature impl 纯函数（筛选、排序、分组、involvement）                                                         |
| `PullRequestListFilters.tsx`（752）                                                                                                       | `ui/pull-request` 筛选组件，按菜单拆分                                                                       |
| `PullRequestDetailPanel.tsx`（2552）                                                                                                      | 拆为 `pull-request-detail-view` 等视图 + `ui/pull-request` 详情头、动作组件；数据逻辑 → `PullRequestManager` |
| `pullRequestDetail.logic.ts`（1910）                                                                                                      | model getter / impl 纯函数；handoff 部分丢弃                                                                 |
| `usePullRequestActions.ts`（654）                                                                                                         | `PullRequestManager` 命令；handoff 部分丢弃                                                                  |
| `pullRequestPresentation.tsx`（725）                                                                                                      | `ui/pull-request/pull-request-presentation.ts`                                                               |
| `PullRequestSummaryTab.tsx`（1368）                                                                                                       | `pull-request-summary-tab` 视图 + `ui/pull-request` 会话区组件                                               |
| `PullRequestTimelineTab.tsx`（1120）                                                                                                      | `pull-request-timeline-tab` 视图 + `ui/pull-request` timeline 行；`@legendapp/list` → `react-virtual`        |
| `PullRequestCodeTab.tsx`（2253）                                                                                                          | `pull-request-code-tab` 视图 + `ui/code-review`                                                              |
| `PullRequestReviewAnnotation.tsx`（574）                                                                                                  | `ui/code-review/review-thread-annotation`                                                                    |
| `pullRequestReviewStore.ts`、`filesViewedStore.ts`                                                                                        | `PullRequestManager` model + `IPullRequestPresentationDataService`                                           |
| `pullRequestListPreferences.ts`                                                                                                           | `IPullRequestPresentationDataService`                                                                        |
| `client-runtime/pullRequestMarkdown.ts`（653）、`githubEmojiAliases.ts`（1917）、`shared/markdownGithubAlerts.ts`、`markdownTaskEdits.ts` | `ui/markdown` 扩展                                                                                           |
| `client-runtime/diffFileOrder.ts`、`shared/changedFileKind.ts`、`diffCutLines.ts`                                                         | `ui/code-review`                                                                                             |
| `client-runtime/pullRequestQuery.ts`、`pullRequestEditing.ts`、`pullRequestReviewers.ts`、`changeRequestLinks.ts`                         | feature impl 纯函数                                                                                          |
| `changeRequestTerm.ts`、`pullRequestSavedViews.ts`、`usePullRequestIntentPrefetch.ts`、`pullRequestCheckoutToast.ts`                      | 丢弃                                                                                                         |

## 7. 规范与配置修订

每条在实施时单独列出改前改后。

| 位置                                                    | 改动                                                                                                   | 波次 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---- |
| `biome.json`、`lint-suppressions.mjs`、`.gitattributes` | 加入 `vendor` 的忽略与标记；二-4 回退                                                                  | 一   |
| `docs/t3-ui-port/tools/t3_vendor.py`                    | 可传参、`pr-review` profile（已完成，回归通过）                                                        | 一   |
| `packages/proto/package.json`                           | `exports` 补 `./daemon/v1/github`（R6）                                                                | 二-1 |
| `docs/architecture.md` §9.8                             | 新增 GitHub / PR 词条（[§4.1](#41-词汇)）                                                              | 二-0 |
| `docs/t3-ui-port/phase-2-0/dependencies.md`             | 「不引入 `@pierre/diffs`、`@pierre/trees`」改为引入，说明理由                                          | 二-0 |
| `scripts/arch/frontend-rules.mjs`                       | UI-IMPORT-01 把 `@pierre/*` 登记为仅限 `packages/ui` 引用；TS-LAYER-01 分层表加 `feature-pull-request` | 二-1 |
| `scripts/new-feature.mjs`                               | 模板路径从已停放的 `packages/features/daemon-status` 改为 `packages/features/conversation`             | 二-1 |
| `AGENTS.md` 模块索引                                    | `make gen-index` 重新生成                                                                              | 二-4 |
| `design.md`                                             | 新增 PR 页面的共享组合与验收项                                                                         | 二-4 |

## 8. 阶段二：改写波次

每个模块的固定动作沿用主页面方案 §8.1：按落位表分类 → 先写 service / model 与测试 → 展示组件进 `packages/ui` → 业务视图 → 按替换表替换 → 缺口入清单 → 删除 vendor 里对应文件并把 MANIFEST 状态改为 `rewritten` / `dropped` → 跑全量检查（改了 ui 时加 `pnpm test:browser`）。

| 波次  | 内容                                                                                                                                                                                            | 完成标准                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 一    | 暂存（[§3](#3-阶段一挪)）                                                                                                                                                                       | §3.5                                                                               |
| 二-0  | 设计交付，放 `docs/t3-pr-review-port/`：`landing.tsv`、`interfaces.md`（四个 data-service 与 `IPullRequestService` 的接口稿）、`gaps.md`、词汇与术语、文案初稿、图标清单、规范修订稿            | 评审通过                                                                           |
| 二-1  | 数据层：proto export；四个 data-service 及 mapper、测试；`frontend-rules` 与 `new-feature` 修订                                                                                                 | data-service 单测覆盖全部方法；检查全过                                            |
| 二-2  | 底座：引入 `@pierre/*`，`code-review` 的 Worker 池、主题与基础 diff 视图；markdown 扩展；`features/pull-request` 骨架、service、managers 与 model 测试；shell `/pulls` 路由、侧栏和命令面板入口 | 能进入 `/pulls`，列表与详情的数据流打通（界面可以是骨架）；千行级 PR diff 压测通过 |
| 二-3a | P1 列表页：筛选、分组、行、快捷操作、空态与不可用态                                                                                                                                             | 与 T3 并排截图对比通过                                                             |
| 二-3b | P2 + P6：详情头、动作、合并、checks 状态行与弹层、作业日志                                                                                                                                      | 同上                                                                               |
| 二-3c | P3 + P4：Summary、会话区、评论框、review 表单、Timeline                                                                                                                                         | 同上                                                                               |
| 二-3d | P5：Code tab、文件树、Viewed、行内评论、行内 review thread、提交 review                                                                                                                         | 同上                                                                               |
| 二-4  | 收尾：缺口清单定稿、删除 `vendor/t3code/` 并回退三处忽略项、design.md 与模块索引更新、全量验收                                                                                                  | [§9](#9-验收)                                                                      |

依赖：二-0 → 二-1 → 二-2 → {二-3a、二-3b、二-3d 并行；二-3c 在二-3b 之后} → 二-4。每个波次一个提交（R12）。

## 9. 验收

- **对比**：用同一个真实的 GitHub PR（建议用 BatonAI 自己的仓库），在 T3 和 BatonAI 里做亮、暗两套主题的并排截图：列表页、详情各 tab、行内评论、review 提交、checks 弹层。
- **操作链**：打开 `/pulls` → 筛选 → 打开详情 → 改标题和描述 → 写行内评论 → 提交 review → 回复并 resolve review thread → 重跑 checks → 合并（用测试仓库）。
- **不可用状态**：gh 未安装、未登录、没有 GitHub 仓库三种都要覆盖。
- **性能**：千行级和百文件级 PR 的 Code tab 首屏与滚动流畅。
- **完成标志**：`vendor/t3code/` 不存在；`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`、`pnpm test:browser` 全过；缺口清单与 §5 一致。

## 10. 风险

| 风险                                                                                                     | 应对                                                            |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `@pierre/diffs` 是 beta 版，T3 打了本地 patch                                                            | 锁定精确版本；二-2 先压测，有问题再按需带 patch                 |
| `@pierre/diffs` 渲染在 shadow DOM 内，Tailwind token 进不去                                              | 照 T3 用 CSS 变量传主题，变量值取自 BatonAI token               |
| 列表逐仓库调 REST，项目多时慢、易触发限流                                                                | 并发上限 4、manager 内存缓存、手动刷新为主                      |
| review thread 没有 `diff_hunk`，代码改动后定位不准                                                       | 只在 `line` 位于当前 diff 内时行内显示，其余放进 Summary 会话区 |
| T3 大文件（`PullRequestDetailPanel` 2552 行、`PullRequestCodeTab` 2253 行）拆到每文件 200 行以内工作量大 | 二-0 的落位表先按部件拆好，再动手                               |
| 文案量大，T3 的中文译文质量参差                                                                          | 二-0 统一术语，`t3_facts text` 导出后逐条校对                   |

## 11. 确认记录

| 编号 | 问题                    | 结论（2026-12-12）                                                                                                                                              |
| ---- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1   | daemon 是否改           | 本期不改，先对齐 UI                                                                                                                                             |
| Q2   | diff 库                 | 参考 T3，引入 `@pierre/diffs`、`@pierre/trees`                                                                                                                  |
| Q3   | 范围                    | 只做 PR；P7、P8 不做也不迁移；P9 不做                                                                                                                           |
| Q4   | `packages/proto` export | 可以改，daemon 不实现                                                                                                                                           |
| Q5   | T3 基线                 | `71f66999e`                                                                                                                                                     |
| Q6   | 提交粒度                | 每个波次一个提交                                                                                                                                                |
| Q7   | 合并后删除分支          | 保留勾选，默认不勾                                                                                                                                              |
| Q8   | reviewers 编辑          | 先不做，只读展示                                                                                                                                                |
| Q9   | GitHub 登录             | 复用 gh 的登录态，应用内不发起登录                                                                                                                              |
| Q10  | 列表的仓库来源          | 用 gh 已登录账号能访问的、由已登记 folder project 解析出的 GitHub 仓库。daemon 没有列账号仓库或跨仓库搜 PR 的接口，按 R5 不扩展；以后补 daemon 时再改为账号维度 |

## 12. 待确认

无。
