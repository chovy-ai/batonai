# worktree

`daemon/internal/infra/worktree` owns local Git worktree isolation for task execution.

## Error codes (`209xxx`)

- `209001 worktree_not_git_repo` (`ErrNotGitRepo`): Target directory is not inside a Git repository.
- `209002 worktree_no_head_commit` (`ErrNoHeadCommit`): Target repository has no `HEAD` commit to branch from.
- `209003 worktree_git_failed` (`ErrGitFailed`): Underlying `git` command failed unexpectedly.
- `209004 worktree_path_outside_repo` (`ErrPathOutsideRepo`): Worktree path escapes `<home>/worktrees/`.
- `209005 worktree_invalid_owner_id` (`ErrInvalidOwnerID`): `OwnerID` or `BranchName` fails strict validation.

## Behavior guarantees

- **No write-transaction I/O**: Every method checks `store.InWriteTx(ctx)` and fails immediately with `store.ErrInWriteTx`.
- **Fail-Closed**: `Ensure` never silently falls back to `RepoPath` when the directory is not a Git repo or has no `HEAD`.
- **Per-repo serialization**: Operations are serialized per canonical `git-common-dir`.
- **Branch preservation**: `Remove` deletes the worktree checkout and runs `git worktree prune`, while preserving the local branch and commits.
- **Subdirectory preservation**: When `RepoPath` points to a subdirectory inside a monorepo, `Workspace.WorkDir` preserves the relative offset inside the created worktree.
