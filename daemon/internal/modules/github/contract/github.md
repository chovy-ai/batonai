# modules/github

`modules/github` is a zero-SQL business module exposing validated GitHub authentication, repository resolution, pull request read/write, and GitHub issue read/write capabilities over Connect RPC and Go contracts.

## Responsibilities

- Re-export value types and status enums from `infra/github` so upper modules only depend on `modules/github/contract`.
- Validate repository coordinates, branch names, review actions, merge parameters, and GitHub issue mutations.
- Resolve local Git directories into GitHub `RepoRef` candidates using `infra/worktree.Probe` (prioritizing `upstream`, then `origin`, then the first valid remote).
- Translate structured upstream `infra/github.APIError` failures into `211xxx` domain business error codes.
- Push real-time authentication state changes on `infra/stream` topic `github_auth` (`github_auth.login_updated` and `github_auth.updated`).

## Vocabulary

- Stream topic: `github_auth`
- Stream push types: `github_auth.login_updated`, `github_auth.updated`
- Error prefix: `211` (`211001`–`211009`)
- Remote GitHub issues are named `github_issue` to distinguish them from local task-board `issue` records.
