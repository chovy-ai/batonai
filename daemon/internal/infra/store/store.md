# Daemon Store (`infra/store`)

[store.go](store.go) defines the daemon's SQLite transaction boundary and context-bound `DBTX` access over `baton.sqlite3` (two pools: one write pool and one read-only pool).

## Transaction & Context Semantics

- **`DB(ctx)`**: returns the active write transaction on `ctx`, else the active read transaction on `ctx`, else the read-only connection pool.
- **`InTx(ctx, fn)`**:
  - Starts a write transaction on the write pool, or joins an enclosing write transaction on the same `Store`.
  - **Nested failure poisoning**: if a nested `InTx` returns an error, the enclosing transaction is marked `poisoned` and will fail to commit even if the caller swallows the nested error (preventing partial commits).
  - Calling `InTx` inside an active `InReadTx` fails with an error (`cannot write from a read transaction`).
  - Lock waits past SQLite `busy_timeout` return an error wrapping `sqlite.ErrBusy`.
- **`InReadTx(ctx, fn)`**: joins any existing write or read transaction on `ctx`; otherwise opens a `ReadOnly` snapshot transaction on the read pool. Never wrap `InReadTx` around a cross-module call that may trigger a write.
- **`AfterCommit(ctx, fn)`**: when called inside an active write transaction, queues `fn` to run synchronously in FIFO order immediately after the outermost `InTx` commits (with `InWriteTx(ctx)` already `false`). When called outside a write transaction, runs `fn` immediately.
- **`InWriteTx(ctx)` / `WithoutTx(ctx)`**: `InWriteTx` reports whether `ctx` carries an open write transaction (external IO / child process spawns must reject with `ErrInWriteTx`). `WithoutTx` strips all `TxContextKey` handles while preserving cancellation, deadlines, and tracing.

## Lifecycle & Migrations

- **Startup (`Starting`)**: opens the write pool, applies forward migrations from `infra/store/migrations/`, and opens the read-only pool. If the DB version exceeds the binary's latest migration, startup fails (`DBNewerThanApp`). If an existing DB is upgraded forward, a pre-migration backup (`backups/before-*-v<N>.sqlite3`, keeping the latest 3) is written first. Retired legacy migration histories trigger a clean wipe of daemon `data/`, `worktrees/`, and `workspaces/issues/` while preserving `workspace/`, `tls/`, `logs/`, `run/`, and config files.
- **Shutdown (`Stopping`)**: runs `PRAGMA wal_checkpoint(TRUNCATE)` once callers have stopped using the store.
