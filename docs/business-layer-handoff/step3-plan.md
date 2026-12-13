# Step 3 (`modules/agent`) — Progress Log

Spec: [steps345-brief.md](steps345-brief.md) §A.

## Progress log

- **Migration & schema**: Added `daemon/internal/infra/store/migrations/0101_agent_router.sql` seeding the built-in `router` definition (`provider = NULL`). Updated `daemon/sqlc.yaml` and `modules/agent/internal/data/persistence/queries.sql` for the baseline `agent`, `skill`, `skill_file`, and `agent_skill` tables (dropped `permission_mode`, `conversation_starters`, `max_concurrent_tasks`, `agent_skill.created_at`, `skill_file.{created_at,updated_at}`, and old `agent_session` queries).
- **Contract & status codes**: Created `modules/agent/contract/{agent.go,agent.md}` with `RouterID = "router"`, `DefinitionService`, `SkillService`, `206001`–`206011` and `206024`, retiring `206012`–`206023` and `206025`–`206029`. Regenerated `docs/status-codes.md` and `packages/infra/src/daemon-transport/status-codes.interface.ts`.
- **Proto**: Updated `proto/batonai/daemon/v1/agent.proto` (removed `permission_mode`, `conversation_starters`, `max_concurrent_tasks`, `ConversationStarter(s)`, reserved field numbers/names, made `Agent.provider` `optional string`) and ran `pnpm gen:proto`.
- **Biz & data layers**:
  - `biz/definition`: full CRUD, router guards (`instructions`-only edits, reject other fields / archive / restore / skill mutations with `100002`), reserved MCP names (`batonai_memory`, `batonai_delegation`), `RestoreAgent` post-commit `HeldDispatcher.DispatchHeld`.
  - `biz/skill`: reusable skill catalog, supporting file diffing, runtime skill discovery, `SkillsForLaunch`.
  - `biz/launch`: deterministic `OnCreate` (`routerHome = false`, `Home(agentID, provider) = <data>/agents/<agentID>/home/<provider>`) and `PrepareTurn` (`SlotDefinition`).
  - `data/{persistence,runtime,storage,downstream}`: SQLite repos, `agentrun` adapter, `filestore` avatar adapter, and `ConversationACL` registering `CreationHook` and `SlotDefinition` on `agentconversation/contract.Sessions`.
  - `service/{agent_service,skill_service,mapping}.go` + `module.go`.
- **Deviations / notes for later steps**:
  - Because `agentconversation`'s `open.go` runs `TurnSource` before `chooseNative()` creates Turn 1's `native_session` row, `TurnInput.Session.Home` is empty on a preset worker's first turn. `biz/launch.PrepareTurn` resolves `effectiveHome = p.Home(def.ID, in.Provider)` when `in.FirstTurn && in.Home == ""` for preset workers so Turn 1 receives enabled skills immediately.
- **Wiring & tests**: Wired `provideAgentModule` in `cmd/daemon/{composition.go,wire.go,wire_gen.go,dev_enabled.go}` so hooks register before `Recovery` starts. Deleted `agent_starters_test.go` and `agent_sessions_test.go`; rewrote and re-enabled `agent_definitions_test.go` (dropped `legacy` tag) covering skills, avatar rollback, seeded `router` + Connect RPC, and full conversation hook integration (router instructions, preset worker `Home` + skills + sorted MCP + env/args, archived hold, restore re-dispatch).
- **Verification**: `make gen-index`, `make fmt`, `pnpm format`, `make check`, `go test -tags dev -race ./cmd/daemon`, `pnpm lint / typecheck / test / test:boundaries`, `pnpm breaking:proto`, and `batonctl` E2E verification all passed.
