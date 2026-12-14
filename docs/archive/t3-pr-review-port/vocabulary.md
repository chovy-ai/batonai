# 二-0：词汇与界面术语表

> 日期：2026-12-12
> 对应方案：`docs/t3-pr-review-port-plan.md` §4.1、§4.9

## 1. 领域词汇对照（同步写入 `docs/architecture.md` §9.8）

| T3 原词                               | BatonAI 领域词                       | 允许值 / 类型                                                      | 说明                                       |
| ------------------------------------- | ------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------ |
| pull request / change request         | `pull_request` / `PullRequest`       | 仅 GitHub                                                          | 丢弃 `changeRequestTerm` / MR / CR         |
| `state`（open / closed / merged）     | `status`                             | `open` / `closed` / `merged`                                       | `isDraft` 独立布尔字段                     |
| `reviewDecision`                      | `review_status` / `reviewStatus`     | `none` / `pending` / `approved` / `changes_requested`              | 与 `github.proto` 一致                     |
| `checksState`                         | `checks_status` / `checksStatus`     | `none` / `pending` / `running` / `passed` / `failed` / `cancelled` | 与 `github.proto` 一致                     |
| `mergeability`                        | `mergeability`                       | `mergeable` / `conflicting` / `behind` / `blocked` / `unknown`     | 与 `github.proto` 一致                     |
| review thread                         | `review_thread` / `reviewThread`     | `GitHubReviewThread`                                               | 不单独叫 `thread`，避免与对话混淆          |
| issue comment                         | `comment`                            | `GitHubComment`                                                    | PR 对话区普通评论                          |
| review comment draft / pending review | `pending_comment` / `pendingComment` | `GitHubPendingComment`                                             | 客户端本地待提交行内评审评论，避开 `draft` |
| verdict                               | `event`                              | `approve` / `request_changes` / `comment`                          | 与 `SubmitGitHubPRReview` 一致             |
| files viewed                          | `viewed_file` / `viewedFile`         | 本地按 `headSha` 记录                                              | 不同步远端                                 |
| project / environment                 | `folder_project` / `FolderProject`   | —                                                                  | 不出现 `environment`                       |
| repository `owner/name`               | `GitHubRepoRef`                      | `{ host, owner, repo }`                                            | 统一仓库标识                               |

## 2. 界面中文术语（遵守 `design.md` 与 UI-COPY-01）

| 英文概念                | 中文用词                       | 说明                                                         |
| ----------------------- | ------------------------------ | ------------------------------------------------------------ |
| Pull Request            | PR                             | 保留英文缩写，与中文之间留半角空格，如「合并 PR」「2 个 PR」 |
| Review                  | 评审                           | 如「提交评审」「批准」「请求修改」                           |
| Check / Checks          | 检查                           | 如「检查通过」「重跑失败的检查」「查看日志」                 |
| Resolve / Unresolve     | 标为已解决 / 重新打开          | 用于 review thread 操作                                      |
| Viewed                  | 已查看                         | 用于 Code tab 文件已查看勾选                                 |
| Draft PR                | 草稿 PR                        | 状态与动作：「转为草稿」「标记为可评审」                     |
| Merge / Squash / Rebase | 合并提交 / 压缩合并 / 变基合并 | 对应 `merge` / `squash` / `rebase`                           |
| Auto-merge              | 自动合并                       | 「开启自动合并」「关闭自动合并」                             |
