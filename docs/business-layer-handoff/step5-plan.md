# Step 5: `modules/delegation` — Plan & Progress Log

## Scope

Rebuild `daemon/internal/modules/delegation` for the 2-level delegation tree (depth 0 → depth 1 → depth 2) over the four baseline tables (`delegation_round`, `delegation_question`, `delegation_grant`, `delegation_grant_use`), Connect `DelegationService`, `DelegationToolService`, MCP `mcp delegation` subcommand, startup recovery, `BeforeDelete` cascade, and `SlotDelegation` TurnSource.

## Key Decisions Applied

- Approval scope `parent_session` replaced by `root_session` (`ScopeRootSession`), matching and auto-approving across the entire tree under `root_session_id`.
- `DelegationOwner` drops `kind` (reserved 1 / `"kind"`).
- `DelegationTask` adds `depth = 13`, `root_session_id = 14`, `running_children = 15`.
- `ListTargetsData` adds `recent_cwds = 2`; `CreateDelegationRequest` adds `cwd = 8`.
- Status codes `214001`–`214005` kept with reworded `"parent session"` messages for `214001` and `214003`.
- `delegation/contract` defines self-contained value types (no cross-module `contract` imports) so `GO-LAYER-03` holds cleanly; mapping to/from `agentconversation/contract`, `agent/contract`, and `provider/contract` lives in `internal/data/downstream`.

## Progress Log

- **Proto & TS**: Updated `proto/batonai/daemon/v1/delegation.proto`, ran `pnpm gen:proto`, and updated `packages/data-service/src/delegation-data/*`, `packages/ui`, `packages/features/conversation`, and `samples/delegation/task-push.json`.
- **SQL & Persistence**: Added `daemon/internal/modules/delegation/internal/data/persistence/{queries.sql,tx.go,repo.go}` and sqlc config + generated code for the 4 delegation tables.
- **Pure Biz & Orchestrator**: Implemented `biz/tree`, `biz/task`, `biz/report`, `biz/question`, `biz/grant` with unit tests (`-race`) and `biz/delegation/{ports,manager,read,events,wake,questions,grants}.go`.
- **Downstream, Service, MCP & Daemon Wiring**: Implemented `data/downstream/{conversation_acl,agent_acl,provider_acl,publisher}.go`, `service/{delegation_service,delegation_tool_service,mapping}.go`, `service/delegationmcp`, `mcp.go`, `module.go`, wired `Delegation` routes/tool routes/recovery (right after `conversations.Recovery` and before `httpserver`) and `mcp delegation` in `daemon/cmd/daemon`, and regenerated `wire_gen.go`, `AGENTS.md`, and `docs/status-codes.md`.
- **Legacy Tests & Verification**: Removed obsolete legacy tests (`im_integration_test.go`, `task_board_test.go`, `delegation_fixture_test.go`, `delegation_question_test.go`), rewrote & re-enabled `daemon/cmd/daemon/delegation_test.go` covering parameter validation, depth limits, 2-level wake/woken rounds, double question handover, `root_session` tree grants, cascade delete, cancel & depth-1 buffering. Verified `make check`, `go test -tags dev -race ./cmd/daemon`, all `pnpm` checks, and `batonctl` E2E (`ListTargets` excludes `router` and includes active worker, `ListSummaries`, `GetTasks`, `ListGrantUses` `214001`, `daemon mcp delegation`).

## Notes for Step 6 (Frontend)

- `DelegationTask` now exposes `depth`, `rootSessionId`, and `runningChildren`; `DelegationOwner` no longer has `kind`; approval scope uses `root_session` instead of `parent_session`.
- All TS checks (`lint`, `typecheck`, `test`, `test:boundaries`) already pass against the new `delegation.proto`.
