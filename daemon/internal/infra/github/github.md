# daemon/internal/infra/github

`daemon/internal/infra/github` provides passive GitHub CLI (`gh`) authentication and GitHub REST v3 / GraphQL API access for BatonAI.

## Responsibilities and Boundaries

- **Passive only**: no SQLite tables, no `lifecycle.Runner`, and no background polling loop. Every call is driven by callers.
- **Auth via `gh` CLI**: reuses local `gh` authentication state and supports in-app `gh auth login --web` (Device Flow), `--with-token`, `switch`, `logout`, and `refresh` through `infra/process`. Tokens are cached only in memory (5-minute TTL, invalidated once on HTTP 401) and never written to disk or logs.
- **HTTP transport**: executes GitHub REST v3 and GraphQL requests directly with Go `net/http`, rejects calls made inside an active SQLite write transaction (`store.InWriteTx`), strips `Authorization` headers across cross-host redirects (e.g., Actions job logs), and maps upstream HTTP errors to `210xxx` business codes.

## Vocabulary

- All status/kind/reason strings are lowercase snake_case aligned with `docs/architecture.md` §9.8.
- GitHub native GraphQL node IDs or numeric IDs are stored in `native_ref`.
- Pull request status uses `status` (`open` | `merged` | `closed`) rather than GitHub's `state`.
- GitHub issues are named `github_issue` to distinguish them from BatonAI's local task-board `issue`.
