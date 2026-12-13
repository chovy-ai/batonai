# Step 4 (`modules/memory` + `infra/agentmemory`) — Progress Log

Spec: [steps345-brief.md](steps345-brief.md) §B.

## Progress log

- **Infra restoration**: Restored `daemon/internal/infra/agentmemory/` from `c40b4650^` and updated `DeleteSnapshot` to remove the now-empty `data/agents/<agentID>/sessions/<sessionID>/` directory after removing `memory_snapshot.json`.
- **Proto**: Deleted dreaming `proto/batonai/daemon/v1/memory.proto` (and generated outputs), restored `agent_memory.proto` from `c40b4650^` with `agent_session_id` renamed to `session_id`, updated `packages/proto/package.json` (`./daemon/v1/agent-memory`), and ran `pnpm gen:proto`.
- **Contract & status codes**: Created `daemon/internal/modules/memory/contract/{memory.go,memory.md}` using prefix `216` (`216002`, `216003`, `216005`, `216007`–`216011`; retired `216001`, `216004`, `216006`), regenerated `docs/status-codes.md` and `packages/infra/src/daemon-transport/status-codes.interface.ts`.
- **Module implementation**:
  - `biz/memory/{memory,document,context}.go` + unit tests: access control, path/body/size validation, document editing, frozen first-turn index, incremental `<system-reminder>` diffs, compaction skip (instructions only, no reminder, does not advance `told`), and `(unavailable)` fallback on read error.
  - `data/memory/store.go` + `data/downstream/{agent_acl,conversation_acl}.go`: maps `agentmemory` errors to `216xxx`, checks agent existence/archival (`206001`/`206002`), verifies unified session tokens via `agentconversation.Sessions.VerifyToken`, registers `SlotMemory` TurnSource and `BeforeDelete` post-commit snapshot cleanup.
  - `service/{memory_service,memory_tool_service,memory_view}.go`, `service/memorymcp/`, `mcp.go`, `module.go`.
- **Wiring & adapters**:
  - Wired `agentmemoryimpl.ProviderSet`, `provideMemoryModule`, `memories.ConnectRoutes`, `memories.ToolRoutes`, `infra/agentmemory` lifecycle unit, `mcp memory` subcommand (reading `BATONAI_ENDPOINT`, `BATONAI_CERT_SHA256`, `BATONAI_SESSION`, `BATONAI_TOKEN`), and dev reflection in `daemon/cmd/daemon/`.
  - Fixed `storeimpl/migrations_test.go` to compare schema version against `migrate.Latest(files)` instead of hardcoded `100`.
  - Updated `sandboxes/` (`monitor.go`, `proxy.go`, `proxy_test.go`), `devtools/internal/sandboxserver/e2e_test.go`, and temporarily stubbed `packages/data-service/src/memory-data/` until Step 6 rebuilds the memory UI.
- **Tests & verification**: Replaced legacy `daemon/cmd/daemon/memory_module_test.go` covering document editing, conflicts, validation, trash/restore, archived writes (`206002`), unified tool token auth, generic worker rejection (`216005`), frozen index + reminders, compaction skip, and post-delete snapshot removal + token revocation (`216011`). Verified with `make check`, `go test -tags dev -race ./cmd/daemon`, `pnpm lint / typecheck / test / test:boundaries`, `pnpm breaking:proto`, and `batonctl` E2E verification.
