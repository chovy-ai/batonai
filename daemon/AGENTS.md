# Daemon (`daemon/`)

Local Go daemon module (`github.com/chovy-ai/batonai/daemon`). Read contracts first (`make contract MOD=<module>`, `make contract-search Q=<pattern> DOMAIN=daemon`, or directly in `internal/modules/<module>/contract/` and `internal/infra/<capability>/<capability>.go`) and global wiring in `daemon/cmd/daemon/wire_gen.go` and each module's `module.go`. Do not bundle contract and `internal/` or `*impl/` reads in one command when only consuming or checking capability.

## Four Areas & Module Structure

- **`daemon/internal/` areas** ([docs/architecture.md §9.3.2](../docs/architecture.md#932-分层)):
  - `modules/`: vertically sliced logical microservices (`contract/`, top-level `module.go` referenced only by composition root, all implementation in `internal/`).
  - `gateway/`: shared entry shell (`server`, `ws`, `system`, `bootstrap`).
  - `infra/`: stateful local foundation with lifecycles wired via DI (`<capability>.go` + `<capability>impl/`). Only `infra/` has long-running capabilities (`lifecycle.Runner` / `go` statements). Exceptions: `infra/providers/<provider>/` (one package per coding-agent provider implementing `infra/agentrun`, registered only by composition root) and `infra/agentrun/adapterkit/` (shared provider helpers).
  - `shared/`: pure stateless utilities needing no DI (including `shared/rpc/{errmap,reply,daemonclient,route}`).
- **Dependencies between modules**: `modules/<A>` may depend one-way on downstream `modules/<B>/contract` through `module.go` and `internal/data` (DAG; cycles forbidden). Never reference another module's top-level assembly package or `internal/*`. Reverse coordination goes through events; never query another module's tables directly.
- **Three layers inside `modules/<module>/internal/`** (`service → biz ← data`):
  - `service/`: `XxxService` protocol conversion (DTO ↔ business types), parameter validation, delegation to `biz`; no decisions on business data.
  - `biz/<domain>/`: subdomain business objects (one file per object + pure in-memory `*_test.go`), holding business rules, state machines, and use-case orchestration; defines needed storage/downstream/transaction interfaces (zero SQL, zero proto, no direct imports of downstream `modules` or `infra`).
  - `data/`: implements `biz` interfaces; single home for SQLite/sqlc persistence, ACL adapters over downstream `modules/*/contract`, and adapters over `infra/*`.
- **Adding new modules**: business module in `daemon/internal/modules/<name>/` (keep `biz` light for simple modules; split complex domains into domain objects with in-memory unit tests); foundation capability in `daemon/internal/infra/<name>/`; provider in `daemon/internal/infra/providers/<name>/`.

## Data, Execution & Errors

- **Data & transactions**: proto (DTO) only in `modules/*/internal/service` and `gateway`. Row structs (PO), `queries.sql`, and sqlc output only in `internal/data/persistence/` (or `infra/*impl/persistence/`). Global migrations live in `infra/store/migrations/`. `biz` controls transactions via a minimal `Transaction` interface. Strongly consistent local writes join outer `InTx` via `txCtx`; weakly consistent or reliable cross-domain async coordination uses `AfterCommit` or the SQLite outbox. External IO inside a write transaction is strictly forbidden (guarded by `store.InWriteTx`, `store.WithoutTx`, and nested-failure `poisoned`). Never wrap `InReadTx` around a cross-module call that may trigger a write.
- **Execution**: never call `time.Now()` or generate IDs directly (inject `shared/clock.Clock` and `shared/idgen.Generator`). Start goroutines only via `shared/safego` and child processes only via `infra/process`.
- **Errors**: never swallow or blur errors; wrap upwards with `%w`; branches that handle errors explicitly must record the reason or write it to state. Business failures are classified by `shared/rpc/errmap` and written by `shared/rpc/reply` ([§9.3.14](../docs/architecture.md#9314-错误传递规范2026-11-19-确认)).

## Verification

- Fast domain check: `make check-daemon`
- Full Go check: `make check` (includes `wire-check`, `sqlc-check`, `goarch-check`, `golangci-lint`, race tests, `deadcode`).
- Runtime verification ([§9.7](../docs/architecture.md#97-面向-agent-的验证能力2026-11-19-确认)): after `make build-daemon build-devtools`, create an isolated instance with `bin/batonctl up`, then `call` / `watch` → `logs --trace`, `db` → `evidence` → `down`.

## Module index

<!-- module-index:start -->
| Module                           | Contract                                             | Implementation                                         | Responsibility                                                                                           |
| -------------------------------- | ---------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| daemon/infra/agentmemory         | daemon/internal/infra/agentmemory/agentmemory.go     | daemon/internal/infra/agentmemory/agentmemoryimpl/     | defines daemon-local storage for agent memory entries and session snapshots                              |
| daemon/infra/agentrun            | daemon/internal/infra/agentrun/agentrun.go           | daemon/internal/infra/agentrun/agentrunimpl/           | defines the provider-neutral contract for driving coding-agent processes                                 |
| daemon/infra/asyncjobqueue       | daemon/internal/infra/asyncjobqueue/asyncjobqueue.go | daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl/ | runs daemon jobs in order per key, with bounded global concurrency                                       |
| daemon/infra/cloudresource       | daemon/internal/infra/cloudresource/cloudresource.go | daemon/internal/infra/cloudresource/cloudresourceimpl/ | downloads cloud resource module files into a local verified cache                                        |
| daemon/infra/credential          | daemon/internal/infra/credential/credential.go       | daemon/internal/infra/credential/credentialimpl/       | defines signing, verification, and authenticated encryption with a daemon-local key                      |
| daemon/infra/executor            | daemon/internal/infra/executor/executor.go           | daemon/internal/infra/executor/executorimpl/           | provides stateless coding-agent execution, command deduplication, and event buffering                    |
| daemon/infra/filestore           | daemon/internal/infra/filestore/filestore.go         | daemon/internal/infra/filestore/filestoreimpl/         | stores local file content by digest and tracks transactional owner references                            |
| daemon/infra/github              | daemon/internal/infra/github/github.go               | daemon/internal/infra/github/githubimpl/               | defines passive GitHub CLI authentication and GitHub REST/GraphQL API access                             |
| daemon/infra/httpserver          | daemon/internal/infra/httpserver/httpserver.go       | daemon/internal/infra/httpserver/httpserverimpl/       | defines the daemon's HTTP listener on loopback HTTPS or an inherited connection                          |
| daemon/infra/native              | daemon/internal/infra/native/native.go               | daemon/internal/infra/native/nativeimpl/               | lets daemon modules request typed operating-system actions from Electron                                 |
| daemon/infra/process             | daemon/internal/infra/process/process.go             | daemon/internal/infra/process/processimpl/             | provides daemon-owned execution and exit callbacks                                                       |
| daemon/infra/providerauth        | daemon/internal/infra/providerauth/providerauth.go   | daemon/internal/infra/providerauth/providerauthimpl/   | manages in-sandbox coding-agent CLI authentication sessions                                              |
| daemon/infra/scheduler           | daemon/internal/infra/scheduler/scheduler.go         | daemon/internal/infra/scheduler/schedulerimpl/         | runs registered daemon maintenance jobs on a daily local schedule with startup catch-up                  |
| daemon/infra/store               | daemon/internal/infra/store/store.go                 | daemon/internal/infra/store/storeimpl/                 | provides the daemon transaction boundary and context-bound SQL execution                                 |
| daemon/infra/stream              | daemon/internal/infra/stream/stream.go               | daemon/internal/infra/stream/streamimpl/               | defines subscriptions, transient replay, and delivery of local daemon events                             |
| daemon/infra/ticket              | daemon/internal/infra/ticket/ticket.go               | daemon/internal/infra/ticket/ticketimpl/               | defines one-time renderer WebSocket credentials                                                          |
| daemon/infra/worktree            | daemon/internal/infra/worktree/worktree.go           | daemon/internal/infra/worktree/worktreeimpl/           | provides isolated local Git worktree management for task execution                                       |
| daemon/modules/agent             | daemon/internal/modules/agent/contract/              | daemon/internal/modules/agent/internal/                | owns user-created agent definitions, the built-in router assistant, skills, and launch hooks             |
| daemon/modules/agentconversation | daemon/internal/modules/agentconversation/contract/  | daemon/internal/modules/agentconversation/internal/    | owns all business sessions, turns, items, messages, interactions, queues, main list, and turn hooks      |
| daemon/modules/delegation        | daemon/internal/modules/delegation/contract/         | daemon/internal/modules/delegation/internal/           | defines delegated tasks, model tools, and committed card state                                           |
| daemon/modules/example           | daemon/internal/modules/example/contract/            | daemon/internal/modules/example/internal/              | defines a storage example with a commit-ordered change signal                                            |
| daemon/modules/file              | daemon/internal/modules/file/contract/               | daemon/internal/modules/file/internal/                 | defines the user-facing daemon file operations and size limits                                           |
| daemon/modules/github            | daemon/internal/modules/github/contract/             | daemon/internal/modules/github/internal/               | defines the public types, business error codes, stream topics, and service interfaces for modules/github |
| daemon/modules/memory            | daemon/internal/modules/memory/contract/             | daemon/internal/modules/memory/internal/               | defines per-agent persistent memory types, error codes, and MemoryService                                |
| daemon/modules/provider          | daemon/internal/modules/provider/contract/           | daemon/internal/modules/provider/internal/             | defines the catalog of provider runtimes and model capabilities                                          |
<!-- module-index:end -->
