# Business-layer rewrite: implementation briefs for steps 3, 4, 5

Sources: `docs/business-layer-design.md` (BL) and `docs/delegation-tree-plan.md` (DT, 方案三) on
`codex/t3-design-lessons`; step 1 at `codex/bl-step1-foundation` (HEAD 6fc6e298); old code at 787a1bb6.
BL §11 items 1, 2, 4, 13 are taken as decided. Every step lands as one PR into `codex/business-layer`
(B13) and is done only when the matching legacy tests (`//go:build legacy` in `daemon/cmd/daemon`)
are rewritten and pass.

## 0. Findings to read first (they change what "port" means)

1. **`infra/agentmemory` exists neither at 787a1bb6 nor at HEAD.** Commit c40b4650 (2026-12-12,
   "local plain-file memory module and dreaming") deleted `infra/agentmemory` and
   `modules/agent/internal/{biz,data,service}/memory*`, and added a new `modules/memory` built on
   `docs/memory-design.md`: owner kinds `user`/`repository`/`agent`, `notes/`, `marks/`, the single
   tool `memory_mark`, daily dreaming, git remote resolution. Most of BL was written on 12-11, and the
   12-13 revisions did not reconcile memory. BL B8/P26 ("一期不改行为…每个会话只写自己那份记忆，dreaming
   不做") and BL §4.2/§12.5 ("条目、索引、回收站", "经 `infra/agentmemory`", `AgentMemoryService`,
   `MemoryToolService`) describe the **pre-dreaming** design, which lives at **`c40b4650^`** (and on
   the stale local `main` 8a74f9d4). Section B therefore ports from `c40b4650^`, not from 787a1bb6's
   `modules/memory`. **Ask the user to confirm this before step 4.**
2. Prefix `216` is still registered to `daemon/internal/modules/memory/contract` in
   `shared/errs/prefixes.json` at HEAD. c40b4650 removed `206012–206017` and `206020` (memory) from
   the agent contract. This bears on BL §11 item 7 (see B.8).
3. The `0100_baseline.sql` migration does **not** seed `router`, and committed migrations are never
   edited (`migrations/embed.go`). Step 3 adds `0101_agent_router.sql`, which is picked up by the
   `01*.sql` embed.
4. At HEAD the proto tree still has `agent_session.proto` (AgentSessionService) and the dreaming-era
   `memory.proto` (MemoryService + `MemoryToolService.MarkMemory`). `agent_memory.proto` is gone.
5. Dreaming-only leftovers at HEAD: `infra/scheduler` (no callers), and the `agentrun.Launch` fields
   `WritableDirs`, `ReadOnlyDirs`, `DisableNativeMemory`, `DisableNetwork`, `IsolateMCP` (only
   `IsolateMCP` is read, in `agentrunimpl/runtime-mcp.go`). Leave them alone in steps 3–5 and note them
   for a later cleanup.
6. The step-2 `agentconversation` contract does not exist yet. The "Needs from agentconversation"
   lists below are **requirements on step 2**, named after BL §12.5 and the old
   `sessioncontext`/`agentrun` calls they replace. Where a name is my proposal, it is marked (proposed).
7. Rules shared by all three TurnSources (BL §6, §9): they run inside the conversation module's
   transaction, only read SQLite and local files, never write, and never return a recoverable error
   (a failure pauses ordinary chats). Post-commit work goes into `TurnPart.AfterCommit`. BL says
   `Launch` parts are merged in the order **agent → memory → delegation**. Step 2 should make that
   order explicit (an order key, or the composition root registering in that order) rather than
   leave it to whichever `module.go` happens to run first.
8. One session token (BL §6): the conversation module signs it and fills `BATONAI_ENDPOINT`,
   `BATONAI_CERT_SHA256`, `BATONAI_SESSION` and `BATONAI_TOKEN` into every `LaunchTool`. Memory and
   delegation both authenticate through `VerifyToken`. The old `TokenPrefix = "delegation:"`, the
   unprefixed memory signature and `BATONAI_AGENT_SESSION`/`BATONAI_MEMORY_SESSION` all go away.

Build order (detail at the end of each section): step 2 → **3 agent** → then **4 memory** and
**5 delegation**. Memory and delegation do not depend on each other, so after step 3 they can be
built in parallel; BL §10 lists them serially.

---

## A. `modules/agent` (step 3)

### A.1 Responsibility (BL §3)

Agent definitions (including the built-in assistant `router`), skills, the `Home` of each
definition and provider, the creation hook, and the "definition" TurnSource. It owns no session data
and does not depend on `memory` or `delegation`. Its callers are the frontend (settings),
`delegation` (target list; provider/model/effort of a definition), the conversation module's
creation hook (`Home`) and `memory` (does the definition exist, is it archived).

### A.2 Tables (BL §4.4, §12.6; already in `0100_baseline.sql`)

`agent`

| column                                      | meaning                                                                                                                                                                     |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                        | definition ID; `router` for the assistant (ID constant, no "built-in" column)                                                                                               |
| `name` UNIQUE                               | display name; trimmed, valid UTF-8, no NUL (`206009`), unique (`206003`)                                                                                                    |
| `description` ≤255                          | "what to hand to me"; shown in `targets` (`206024`)                                                                                                                         |
| `avatar`                                    | `emoji:<one emoji>` or a file ID retained in filestore as owner `{Kind:"agent", ID}` in the same tx (`206010`)                                                              |
| `provider` NULL                             | runtime for preset workers; NULL **only** on `router` (B22)                                                                                                                 |
| `instructions`                              | the definition's prompt; `router`'s is user-editable                                                                                                                        |
| `model`, `reasoning_effort`, `service_tier` | fixed settings for preset workers (P16), copied into the child session at creation                                                                                          |
| `custom_env` JSON `{}`                      | env for launch; validated with `agentrun.ValidateLaunch` (`206008`)                                                                                                         |
| `custom_args` JSON `[]`                     | args for launch; applied **only when the session provider equals the definition provider** (old `commands.go` rule)                                                         |
| `mcp_config` JSON                           | `{"mcpServers":{name:{command,args,env,url}}}`; names `batonai_memory` and `batonai_delegation` are reserved (`206008`; old code reserved `batonai_issue`, which goes away) |
| `disabled_runtime_skills` JSON `[]`         | provider-installed skills hidden for this definition                                                                                                                        |
| `archived_at`                               | archive time; definitions can only be archived, never deleted                                                                                                               |
| `created_at`, `updated_at`                  | ms timestamps                                                                                                                                                               |

Removed: `conversation_starters`, `max_concurrent_tasks`, `permission_mode` (children take the
parent's current permission level, E9).

`skill(id, name UNIQUE, description, content, created_at, updated_at)`: reusable skill, Markdown body.
`skill_file(id, skill_id→skill CASCADE, path, content, UNIQUE(skill_id,path))`: supporting files; the
two timestamps were removed. `agent_skill(agent_id→agent CASCADE, skill_id→skill CASCADE, enabled,
PK(agent_id,skill_id))` plus index on `skill_id`: an attachment; `enabled=0` means paused and is kept
when the list is replaced. `created_at` was removed. `skill.config` was removed.

**New migration `0101_agent_router.sql`**: `INSERT INTO agent(id,name,description,provider,
instructions,created_at,updated_at) VALUES('router', '<name>', '<desc>', NULL, '<default role
prompt>', 0, 0)`. The default role text is the agent-owned part (identity and preferences). The
delegation usage text stays in delegation (DT §8). Pick a `name` that a user cannot easily collide
with, since `name` is UNIQUE.

### A.3 `router` rules (BL §5.1)

- It cannot be archived or restored: return `100002 invalid_argument` (no new code, following DT
  T8's spirit). It cannot be deleted, and nothing can delete a definition anyway.
- `UpdateAgent("router")` changes `instructions` only. Reject `provider`/`model`/`reasoning_effort`/
  `service_tier`/env/args/MCP/skills with `invalid_argument`. Whether name/description/avatar are
  editable is not specified; recommend instructions-only.
- `ListAgents` returns it so that settings can edit it, and the UI tells it apart by the exported
  ID constant. `delegation` filters it out of targets and rejects it as a `create` target
  (`214004`).
- Its memory is stored under ID `router` like any other definition's.

### A.4 `Home`, creation hook, archive

- `Home(agentID, provider) = <paths.Data()>/agents/<agentID>/home/<provider>` (old
  `data/runtime/runtime.go:75`). It is wiped by §12.4 together with `data/agents/*`.
- Creation hook (registered on agentconversation; in tx, read-only). Input `{Kind: main|delegation,
  AgentID, Provider}`, output `{AgentID, Home}`:
  - `main` → `{router, ""}`. In phase 1 the main session has no `Home` (B7). Keep that behind one
    constant in agent (for example `routerHome = false`), so that turning it on later changes only
    agent (B7: "切换时不用改会话模块").
  - `delegation` with AgentID → read the definition. Missing → `206001`, archived → `206002`
    (creation fails). Otherwise `{AgentID, Home(AgentID, Provider)}`.
  - `delegation` without AgentID (generic worker) → `{"", ""}`.
  - The conversation module calls the same hook whenever it opens a new native session (BL §5), so
    the hook must be deterministic for a given (AgentID, Provider).
- **Archiving a definition**: `archived_at` is set and the definition stays readable. Effects:
  (a) the definition TurnSource returns `Hold: true` for every session with that `agent_id`; the
  conversation module ignores Hold for `Trigger == resume`, and held submissions stay queued (old
  `holdPreparedQueue`: the queue is not paused, it simply does not dispatch); (b) `delegation`
  excludes it from `targets`, and `create` returns `214004`; (c) `memory` rejects writes with
  `206002` and still allows reads; (d) existing child sessions stay readable, answerable and
  deletable (legacy test `TestDevBuildArchivedAgentChildCanAnswerAndDelete`). **Open point:**
  `RestoreAgent` does not re-trigger held queues. They dispatch on the next queue trigger (a new
  submit or a user resume). Decide whether that is acceptable, or whether agent should publish a
  post-commit "definition restored" signal that agentconversation re-dispatches on, which would add
  a capability to step 2.

### A.5 Definition TurnSource (BL §6 table)

Input: `TurnInput.Session` (agent_id, provider, current native `Home`). Read the definition, its
enabled skills and their files from **one SQLite snapshot** (old `SkillsForLaunch`).

| session                                                                                              | output                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent_id` empty (generic worker)                                                                    | empty part                                                                                                                                                                                                                                          |
| `router`                                                                                             | `Launch.Instructions = router.instructions`. No skills, env, args or MCP, because Home is empty (B7)                                                                                                                                                |
| preset                                                                                               | `Hold = archived_at != nil`; `Instructions`; `Skills` (enabled attachments + files); `DisabledRuntimeSkills`; `MCPServers` from `mcp_config`, sorted by name; `Env = custom_env`; `Args = custom_args` only if `Session.Provider == agent.provider` |
| General rule: when `Session.Home == ""`, omit `Skills`, because providers reject skills without a    |
| `Home` (BL §5). The part never sets `Context`, `Tools` or `AfterCommit`. `DisableNativeSubagents` is |
| the conversation module's job, not agent's. Memory instructions are no longer concatenated here      |
| (the old `buildLaunch` did that): memory contributes its own part.                                   |

### A.6 Contract (BL §12.5)

Keep from `787a1bb6:contract/agent.go`: the `206xxx` errors listed below, `Provider` and its
constants (alias of `agentrun`), `SettingsPatch`, `RuntimeSkill`, `MCPServer`, `MCPConfig`,
`Config`/`Input`/`Agent`/`AttachedSkill`, `Skill`/`SkillFile`/`SkillInput`/`SkillUpdate`/`SkillAgent`/
`ListedSkill`, `DefinitionService` (Create/Update/Archive/Restore/Get/List, SetAgentSkills,
SetAgentSkillEnabled, SetDisabledRuntimeSkills), and `SkillService` (Create/Update/Delete/Get/List
skills, ListRuntimeSkills, SkillsForLaunch).
Remove: `ConversationStarter` and its fields in `Config`/`Input`; `MaxConcurrentTasks` and its three
constants; `PermissionModeDefault` and permission inside `Settings`; all of `contract/session.go`
(`SessionService`, `SessionKey`, `Session*`, `ChildSessionInput`, `ToolLaunch`, `SessionSnapshot`,
the `Source*` constants and the agentrun aliases); every memory interface and error (already gone
at 787; do not reintroduce them).
Add: `const RouterID = "router"`; `Home(agentID string, provider Provider) string` (or keep it
internal and expose it only through the hook, which is enough for BL; delegation never needs a
`Home`); a doc line that the module registers the creation hook and the definition TurnSource from
`module.go`. `Config.Provider` must accept empty (router). Rewrite `agent.md`, which at 787 still
describes memory and sessions. Run `make gen-index`.

### A.7 Proto

Keep `AgentService` (CreateAgent, UpdateAgent, ArchiveAgent, RestoreAgent, GetAgent, ListAgents) and
`SkillService` (CreateSkill, UpdateSkill, DeleteSkill, GetSkill, ListSkills, SetAgentSkills,
SetAgentSkillEnabled, SetDisabledRuntimeSkills, ListRuntimeSkills). In `agent.proto`, remove
`Agent.permission_mode=10`, `conversation_starters=14`, `max_concurrent_tasks=20` and the matching
`AgentInput` fields 9/13/14 (add `reserved`), plus the `ConversationStarter(s)` messages; make
`provider` optional. Delete `agent_session.proto` (`AgentSessionService`, 15 RPCs) if step 2 has not
already done so. Run `pnpm gen:proto` and `pnpm breaking:proto` (breaking on purpose, per BL §12.5).

### A.8 Status codes (`206`)

Keep: `206001 agent_not_found`, `206002 agent_archived`, `206003 agent_name_used`,
`206004 skill_not_found`, `206005 skill_name_used`, `206006 invalid_skill_name`,
`206007 invalid_skill_path`, `206008 invalid_agent_launch`, `206009 invalid_agent_name`,
`206010 invalid_agent_avatar`, `206011 agent_skill_not_found`, `206024 invalid_agent_description`.
Retired, never reuse: `206012–206017`, `206020` (memory); `206018`, `206019`, `206021`, `206022`,
`206025` (agent sessions); `206023` (conversation starters). Add a comment block listing the retired
numbers in `contract/agent.go`. `docs/status-codes.md` is generated and would otherwise forget them.
Run `make gen-codes`.

### A.9 Needs from step-2 agentconversation

- `RegisterCreateHook(func(ctx, CreateHookInput{Kind, AgentID, Provider}) (CreateHookResult{AgentID, Home}, error))`:
  called inside the create/CreateChild tx and whenever a new native session is opened.
- `RegisterTurnSource(TurnSource)`, with `TurnInput.Session` carrying `ID`, `ParentSessionID`,
  `RootSessionID`, `AgentID`, `Provider` and the current native `Home`, plus `Trigger`. `TurnPart`
  must have `Hold`, and `LaunchPart` must have `Instructions`, `Skills`, `DisabledRuntimeSkills`,
  `MCPServers`, `Env`, `Args`.
- Nothing else: agent does not observe events or read sessions.

### A.10 Old → new file map (787a1bb6 `daemon/internal/modules/agent/`)

| old                                                                                             | action                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contract/agent.go`                                                                             | port (A.6)                                                                                                                                                                                                              |
| `contract/agent.md`                                                                             | rewrite                                                                                                                                                                                                                 |
| `contract/session.go`                                                                           | drop                                                                                                                                                                                                                    |
| `internal/biz/definition/definition.go` (+`_test`)                                              | port; add router guards and nullable provider                                                                                                                                                                           |
| `internal/biz/definition/validation.go`                                                         | port; drop starters, max-concurrent and permission validation; reserved MCP names become `batonai_memory`, `batonai_delegation`                                                                                         |
| `internal/biz/skill/skill.go` (+`_test`)                                                        | port as is                                                                                                                                                                                                              |
| `internal/biz/session/*` (+`session_test`)                                                      | drop. Move two pieces into a new `biz/launch` (definition TurnSource + pure test): the `buildLaunch` rules (`commands.go:73-107`) and the archived→Hold rule (`queue.go:29-65`)                                         |
| `internal/data/downstream/memory_acl.go`                                                        | drop (agent no longer depends on memory)                                                                                                                                                                                |
| `internal/data/persistence/{agent_repo,skill_repo,tx,db,models,querier}.go`, `queries.sql(.go)` | port; delete the `*AgentSession*` queries (lines 109+) and the removed columns; regenerate sqlc                                                                                                                         |
| `internal/data/persistence/session_repo.go`                                                     | drop                                                                                                                                                                                                                    |
| `internal/data/runtime/runtime.go`                                                              | shrink to an adapter over `agentrun.Service` keeping only `ValidateLaunch` and `RuntimeSkills`; the rest is dropped                                                                                                     |
| `internal/data/runtime/{observer,publisher,queue}.go`                                           | drop                                                                                                                                                                                                                    |
| `internal/data/storage/avatar.go`                                                               | port                                                                                                                                                                                                                    |
| `internal/service/{agent_service,skill_service,mapping}.go`                                     | port; drop the removed fields in `mapping`                                                                                                                                                                              |
| `internal/service/{session_service,session_view}.go`                                            | drop                                                                                                                                                                                                                    |
| `module.go`                                                                                     | rewrite. Deps: Store, Clock, IDs, Files, Runtime (agentrun, for launch validation and skill discovery only), Paths, Conversations (registration contract), Logger. Expose `Definitions` and `Skills`; no lifecycle unit |
| `daemon/cmd/daemon/agent_definitions_test.go`                                                   | rewrite and enable                                                                                                                                                                                                      |
| `agent_starters_test.go`, `agent_sessions_test.go`                                              | drop; the session behaviours are step 2's                                                                                                                                                                               |

### A.11 Verification (BL §10 step 3)

The main session carries the router instructions. A preset worker session (created through a test
call to `CreateChild`, since delegation does not exist yet) carries the definition's skills. After
archiving, that session's next turn is held, and `resume` still dispatches. Add unit tests for the
TurnSource and hook tables; `make check`.

### A.12 Build order

Needs the step-2 hook and TurnSource registration. Blocks steps 4 and 5 (both read definitions).

---

## B. `modules/memory` (step 4)

### B.1 Responsibility (BL §3, §4.6, B8, P22, P26)

One memory per definition ID (each preset agent has one, `router` has one; a generic worker has
none). It owns entries, the derived `MEMORY.md` index, the trash, the model memory tool (MCP),
per-session memory state, the "memory" TurnSource and session cleanup before delete. Behaviour is
unchanged from the pre-dreaming design: the index is frozen on a session's first send, later
changes arrive as `<system-reminder>` diffs, and a session writes only the memory of its own
`agent_id`.

### B.2 Storage (files, no tables)

- `data/agents/<agentID>/memory/`: entries (`feedback/…`, `project/general/…`, `reference/…`)
  as Markdown with YAML frontmatter (title, description, created_at, updated_at, source); body ≤ 8 KB
  (`memoryLimit = 8192`); `MEMORY.md` is derived and repaired on read; there is a trash folder.
- `data/agents/<agentID>/sessions/<sessionID>/`: snapshot JSON `{index, told:{path:{title,
  description, updated_at}}}`. Here `index` is the frozen index (newest entries first, cut at
  8 KB on a whole line) and `told` is what the session has been told so far.
- Writes are serialized per agent and paths are checked against traversal and symlinks. Both
  behaviours are in the infra implementation.

### B.3 Relation to `infra/agentmemory`

BL keeps it as the file layer (§1 diagram, §4.2). **Restore `daemon/internal/infra/agentmemory/`
verbatim from `c40b4650^`**: `agentmemory.go` (Entry, Write, Hit, TrashEntry, the Service interface
with Root/ReadIndex/ParseDocument/List/Read/Search/Write/Delete/ListTrash/ReadTrash/Restore/Clear/
Read|Write|Replace|DeleteSnapshot, FormatIndex) and `agentmemoryimpl/{service,entries,index,document,
trash,snapshot}.go` plus `service_test.go`. `modules/memory` is its only caller. Folding it into
`modules/memory/internal/data` would also be valid, but it contradicts BL.

### B.4 Memory TurnSource

| session           | output                                                                                                                                                                                                                                                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent_id` empty  | empty part                                                                                                                                                                                                                                                                                                                                          |
| `router` / preset | `Launch.Instructions` = memory instructions (old `context.go` text, with the root path and the frozen index); `Launch.Tools = [{Name:"batonai_memory", Args:["mcp","memory"], Tools: mcp__batonai_memory__memory_{list,read,search,write,delete}}]`; `Context` = reminder; `AfterCommit` = on the first turn, freeze the snapshot, then save `told` |
- `FirstTurn`: build the index from the current entries and send no reminder. Freeze it after commit.
- Later turns: read the frozen snapshot, diff `told` against the current entries to build the
  reminder, and advance `told` after commit.
- `Compact`: instructions only. No reminder, and `told` does not advance (BL §6).
- A failure while reading memory gives instructions with `(unavailable)` and a log warning, never an
  error (old behaviour, BL §9). It never holds.
- Note B7: the main session has no `Home` in phase 1, so Claude's own auto-memory stays on beside
  ours. Do not set `Launch.DisableNativeMemory` (it is not in `LaunchPart` anyway).

### B.5 Memory tool and authentication

- The `batonai mcp memory` stdio subcommand (old `modules/agent/mcp.go` + `service/memorymcp`) reads
  `BATONAI_ENDPOINT`, `BATONAI_CERT_SHA256`, `BATONAI_SESSION`, `BATONAI_TOKEN` (renamed from
  `BATONAI_AGENT_SESSION`) and calls `MemoryToolService` over the pinned TLS endpoint.
- Server side: `VerifyToken(ctx, sessionID, token)` on agentconversation returns
  `{SessionID, Kind, AgentID}`, or an error if the signature is bad **or the session no longer
  exists**, so deleting a session revokes access. Then: empty `AgentID` → reject (a generic worker
  shares the same env and could call the RPC directly). `agent.GetAgent(AgentID)` → writes and
  deletes on an archived definition return `206002`; reads are allowed. An entry's `source` is the
  session ID for tool writes and `user` for UI writes.
- The UI path (`AgentMemoryService`) takes `agent_id` and checks that it exists (`206001`).

### B.6 Cleanup before session delete

Register `BeforeDelete` on agentconversation. Inside the delete tx, read nothing else and write
nothing. Register `AfterCommit(DeleteSnapshot(agentID, sessionID))`, which removes
`data/agents/<agentID>/sessions/<sessionID>/`. Log a warning on failure. This needs the session's
`agent_id` in the hook input (see B.9). Definitions are never deleted, so `memory/` directories
are never removed except by the §12.4 wipe.

### B.7 Contract and proto

Contract, rebuilt in `modules/memory/contract` from `c40b4650^:modules/agent/contract/memory.go`:
`MemoryEntry`/`MemoryHit`/`TrashEntry` (aliases of agentmemory), `MemoryIndex{Index, Root}`,
`MemoryWrite`, `MemoryAccess{AgentID, SessionID, Token, Tool}`, `FormatMemoryIndex`, and
`MemoryService` (GetMemoryIndex, WriteMemoryDocument, ListMemory, ReadMemory, SearchMemory,
WriteMemory, DeleteMemory, ListTrash, ReadTrash, RestoreMemory, ClearMemory). New per BL §12.5: the
TurnSource and the BeforeDelete cleanup are registered from `module.go`. They are not exported
methods unless a test needs them.
Proto: **restore `agent_memory.proto` from `c40b4650^`**: `AgentMemoryService` (GetMemoryIndex,
ListMemory, ReadMemory, SearchMemory, WriteMemory, WriteMemoryDocument, DeleteMemory, ListTrash,
ReadTrash, RestoreMemory, ClearMemory) and `MemoryToolService` (List, Read, Search, Write, Delete).
Rename the request field `agent_session_id` to `session_id` (the word `agent_session` is being
retired, BL §11 item 4). **Delete the dreaming `memory.proto`** (MemoryService with 7 RPCs, and
`MemoryToolService.MarkMemory`). Both services keep the names BL lists.

### B.8 Status codes: BL §11 item 7. Recommendation: use segment `216`, not `206`

Two options. (A) Reuse the `206` codes: add `modules/memory/contract` to `206` in
`prefixes.json` and re-declare `206012–206017` and `206020` with the same reasons. (B) Keep `216`,
which is already registered to `modules/memory/contract` at HEAD.
**Recommend B.** Reasons: (1) one prefix belongs to one module, so the generated doc's package column
and `errmap` stay unambiguous, and nobody has to coordinate the next free `206` number across two
modules. (2) `216` is already registered to exactly this package, so no registry change is needed.
(3) Under A, `216` would stay registered but empty forever, and `206012–206020` would be
re-registered after c40b4650 removed them, which is closer to "changing" a code than leaving them
retired. (4) The frontend's code table is rewritten in step 6 anyway (P27, no compatibility), so the
old numbers have no client to protect.
Concrete allocation under B, keeping the `216` meanings that were already registered:
`216002 memory_file_not_found` (an entry is a file; it replaces `memory_not_found`) and
`216003 memory_path_invalid` stay; `216005 memory_session_not_attached` is used for "this session
has no memory" (generic worker). Retired, never reuse: `216001` (store), `216004` (owner kind),
`216006` (dreaming). New codes: `216007 memory_exists`, `216008 memory_conflict` (stale
`expected_updated_at`), `216009 memory_too_large` (>8 KB), `216010 memory_invalid` (bad
frontmatter or body), `216011 memory_caller_invalid` (bad token or session gone; it mirrors
`214002`). Writes to an archived definition return agent's `206002`. New reason words need user
confirmation (AGENTS.md vocabulary rule). Run `make gen-codes`.

### B.9 Needs from step-2 agentconversation

- `RegisterTurnSource`, with `TurnInput{Session.ID, Session.AgentID, FirstTurn, Compact}` and
  `TurnPart.AfterCommit` (run after the turn's tx commits; must not run when the tx rolls back).
- `LaunchTool` fill-in of the four env vars (finding 8).
- `VerifyToken(ctx, sessionID, token) (TokenIdentity{SessionID, Kind, AgentID}, error)`. It fails for
  deleted sessions.
- `BeforeDelete(func(ctx, DeletedSession{ID, AgentID}) error)` (proposed: pass the row, or at least
  `agent_id`, because after the delete it can no longer be read), plus an `AfterCommit` scheduler on
  the same tx (`store` already offers it).
- No event subscription is needed in phase 1, although BL §3 mentions "订阅事件" for memory.

### B.10 Old → new file map

From `c40b4650^` (port):

| old                                                                                                | new                                                                                               |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `infra/agentmemory/**` (+test)                                                                     | `infra/agentmemory/**` verbatim                                                                   |
| `modules/agent/contract/memory.go`                                                                 | `modules/memory/contract/memory.go` (B.7; errors per B.8)                                         |
| `modules/agent/internal/biz/memory/{memory,document,context}.go` (+`memory_test`, `context_test`)  | `modules/memory/internal/biz/memory/` (access rules, document edit, index/snapshot/reminder)      |
| `modules/agent/internal/data/memory/store.go`                                                      | `modules/memory/internal/data/` (adapter over `infra/agentmemory`)                                |
| new                                                                                                | `modules/memory/internal/data/downstream/{conversation_acl,agent_acl}.go` (VerifyToken; GetAgent) |
| `modules/agent/internal/service/{memory_service,memory_tool_service,memory_view}.go`               | `modules/memory/internal/service/`                                                                |
| `modules/agent/internal/service/memorymcp/{tools,transport}.go`, `modules/agent/mcp.go`            | `modules/memory/internal/service/memorymcp/`, `modules/memory/mcp.go` (env renamed)               |
| `proto/.../agent_memory.proto`                                                                     | restore (B.7)                                                                                     |
| `daemon/cmd/daemon/agent_memory_document_test.go` (deleted in c40b4650)                            | restore and rewrite                                                                               |
| From 787a1bb6 `modules/memory/` (drop; only `module.go` serves as a template for wiring):          |
| `biz/dreaming/*` (+test), `biz/store/{manager,prompt,repo_id}.go` (+test), `data/fsstore/{fsstore, |
| gitremote}.go`(+test),`data/runtime/{runtime,usage}.go`, `service/memory_service.go`,              |
| `service/memory_tool_service.go` (memory_mark), `service/memorymcp/*`, `mcp.go`, `contract/*`      |
| (replace), and `daemon/cmd/daemon/memory_module_test.go` (dreaming RPCs; replace it with tests for |
| the restored services). Dropped concepts: owner kinds `user`/`repository`, `notes/`, `marks/`,     |
| `memory_mark`, daily dreaming and its settings and runs, redaction, git remote IDs, exported       |
| transcripts, and the `WritableDirs` mounting of memory. Leave `infra/scheduler` and the dreaming   |
| `Launch` fields untouched (finding 5).                                                             |

### B.11 Verification (BL §10 step 4)

The main session reads and writes the router's memory through the tool. A second session receives
the new entry as a reminder on its next turn. Compaction neither adds a reminder nor advances.
Deleting a session removes its snapshot directory after commit, and its token stops working. A
generic worker gets no memory part and is rejected by the tool RPCs. Writes on an archived
definition return `206002`.

### B.12 Build order

After step 2 (TurnSource, VerifyToken, BeforeDelete) and step 3 (definition lookup). Independent
of step 5.

---

## C. `modules/delegation` (step 5)

### C.1 Responsibility (BL §3, §8; DT)

The call tree: tasks and rounds, automatic report-back and wake-up, question forwarding up the tree,
grants, cards and summaries, the model delegation tools, the spec used to create child sessions,
and the per-depth "delegation" TurnSource. There is no `delegation_task` table. A task ID is the
child session ID (B18), and tree position comes from `session.parent_session_id`/`root_session_id`.
Depth is derived: no parent → 0; parent == root → 1; otherwise 2.

### C.2 Tables (BL §12.2; already in baseline, no FK to `session`)

`delegation_round` PK `(child_session_id, round)`: one row per round that delegation tracks.

| column                                                                                    | meaning                                                                                                                     |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `round`                                                                                   | from 1; `woken` rows continue numbering after the task's current maximum. Card `rounds` and "第 N 条" count `assigned` only |
| `origin`                                                                                  | `assigned` (a message from the parent) or `woken` (a depth-1 turn opened by a wake from its own child, P17)                 |
| `submission_id`                                                                           | the queue record that opened the round (for `woken`: the wake submission)                                                   |
| `turn_id`                                                                                 | the turn being tracked; NULL until it starts; after a continuation it is the continuation's turn                            |
| `cancelled`                                                                               | the parent stopped it with `cancel` (reason `202016`). Every other status is derived from the submission and turn           |
| `continue_submission_id`                                                                  | the automatic "上一轮被重启打断，请继续" after a restart; non-NULL means it already continued (only `assigned` continues)   |
| `wake_submission_id`                                                                      | the parent wake that carries this round's result (merge target)                                                             |
| `reported`                                                                                | the wake reached the parent: dispatched immediately, or its `message.created` seen in the parent                            |
| Indexes: `delegation_round_unreported` (startup reconciliation), `delegation_round_wake`. |

`delegation_question` PK `(child_session_id, interaction_id)`:

| column                                                                                              | meaning                                                                                             |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `route`                                                                                             | `parent` or `user`                                                                                  |
| `holder_session_id`                                                                                 | when `route='parent'`, the ancestor currently holding the question (T5); NULL for `user`            |
| `submission_id`, `parent_turn_id`                                                                   | the question message sent to the holder, and the turn it opened (used for the `no_answer` fallback) |
| `note`                                                                                              | handover notes, appended at each hop                                                                |
| `answered_by`                                                                                       | `parent` / `user` / NULL                                                                            |
| `reason` was dropped (B20). The reason for sending a question to the user (`secret`, `parent_busy`, |
| `queue_paused`, `archived`, `handed_over`, `no_answer`) goes only to the log and the question       |
| message, not to the card.                                                                           |
| Index `delegation_question_holder` (open questions per holder).                                     |

`delegation_grant` PK `(root_session_id, action, pattern)`: "allow this class for every sub-task" for
the whole tree (T6). `action ∈ {command, file_change, tool}`; `pattern` is the program plus
subcommand for `command`, the tool name for `tool`, and empty for `file_change`.
`delegation_grant_use` PK `(child_session_id, interaction_id)`: one row per automatic approval,
with `created_at` shown on the card.
Delete: in `BeforeDelete(child)` remove the round, question and grant_use rows for that child; when
the deleted session is a root, remove its `delegation_grant` rows.

### C.3 Plan: one level first, then the second (DT §10 sub-steps; BL §10 step 5)

1. **One level** (rebuild 方案二 on the new contracts): `targets` (+ reasoning efforts, recent
   directories), `create` (T7: an `agent` target with `model`/`reasoning_effort` → `invalid_argument`;
   a `provider` target validates effort against the model catalog outside the tx; optional `cwd`,
   absolute, existing and a directory, checked outside the tx; default is the default workspace for
   depth 0 and the caller's own cwd for depth 1), `send`, `read`, `cancel`, `answer`, report-back
   and wake-up, questions to parent or user, grants, cards and summaries, startup reconciliation.
   Spec (BL §5): a preset takes provider/model/effort/service_tier from the definition; a generic
   worker uses what the caller gave; permission is the parent's current one. The order inside one
   tx: generate the child ID → `CreateChild` (agent_id, title, root written at creation) → `Send`
   the task text → insert round 1 with that `submission_id`.
2. **Eligibility and depth** (DT §4.1–4.2): biz/tree; depth 1 can delegate, depth 2 cannot (no tool
   in its TurnSource, and a direct RPC returns `214002`); `owned`: the child's
   `parent_session_id == caller`, otherwise `214001` (no skipping levels, siblings or other trees).
3. **Report-back** (DT §5): `origin`. When a wake to a depth-1 parent opens a turn (seen as
   `message.created` with `submission_id == wake_submission_id` in that parent's notification, job
   key = the router), write a `woken` row. When that turn ends, report up. Restart: `assigned` →
   auto-continue; `woken` → treat as `interrupted` and still wake the parent. `HoldReason`
   (`202014`) applies only when the recipient is depth 0. Cancelled depth-1 tasks: `cancel`
   withdraws queued wakes addressed to the task (`Withdraw`) and those child rounds go back to
   unreported; while cancelled, child results update the card but do not wake; the next `send`
   attaches every unreported child result to that message's `Context` in the same tx and marks
   them reported. The user stopping a session is not a cancel.
4. **Question forwarding** (DT §6): the first hop goes to the user (secret; parent archived, busy,
   queue paused or interrupted by a restart) or to the parent (`holder` = parent); this includes
   `woken` rounds. `answer{answers}` writes back to the original child (`answered_by=parent`).
   `answer{handover}` goes to the holder's parent when the holder is depth 1 and its parent is
   available, otherwise to the user (`handed_over`). If the holder's turn ends without an answer →
   user (`no_answer`). Every update to `delegation_question` compares before it writes, inside the tx
   (holder and route must match what was read; on a mismatch, log and skip), because two job keys
   can touch the same row.
5. **Tree-wide grants, summaries, delete** (DT §7): grants by root; `ListSummaries` aggregates per
   root (`waiting` if any level waits on the user, else `running` if any runs), with
   `Summary.Parent` = the root; `TaskState.running_children`; delete cascades through
   `BeforeDelete` → `DeleteChild` → `BeforeDelete` again.

### C.4 Wake-up and report contents (DT §5.3; old `wake.go`)

Notifications are processed post-commit through `asyncjobqueue`, keyed by the **parent** session ID
(not the root). A wake reads the recipient's `State`: if its root is archived, do nothing. Collect
the unreported, finished rounds of the recipient's direct children (from `ChildSessions`) that are
not already in a still-queued wake. Merge into the pending wake with `Amend` when possible, otherwise
`Send` a new system submission (kind `delegation`, `Context` = reports). Report text keeps the old
five headings, with `assigned` ("这是你发的第 N 条消息之后的结果") and `woken` ("子任务处理了它的下级返回的结果")
variants. If the reported task has unfinished children, list their ID, title and status. The
closing prompt depends on depth (depth 0: "verify everything and summarise"; depth 1: "finish the
turn; it reports up automatically"). A result already `read` by the parent stays in the wake. After
a restart or an abnormal turn end, delegation resumes the paused queues of child-session parents
(BL §7.4), because no user will click "continue" there.

### C.5 Delegation TurnSource (DT §4.2, §8)

| depth                                                                                                 | `Launch.Tools`                                                       | `Launch.Instructions` | `Context`                                                                                                     |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------- |
| 0 (router)                                                                                            | `{Name:"batonai_delegation", Args:[mcp delegation], Tools: 6 names}` | router text (DT §8)   | targets the user @-mentioned in this submission (old `MentionsContext` over the submission item's `mentions`) |
| 1                                                                                                     | same                                                                 | depth-1 text          | same                                                                                                          |
| 2                                                                                                     | none                                                                 | depth-2 text          | empty                                                                                                         |
| Depth is computed only from `TurnInput.Session` (no reads of delegation's tables). Generic and preset |
| workers are treated alike. The prompt texts are internal (they replace the contract constants         |
| `MainInstructions`/`WorkerInstructions`) and are tuned during implementation. The tool list only      |
| marks the tools as needing no confirmation; authorization is the server-side check in DT §4.1.        |

### C.6 MCP tool surface (`batonai_delegation`, prefix `delegation_`)

`targets`: depths 0 and 1. Returns active presets (ID, name, description; `router` excluded),
installed providers with models and their efforts and defaults, and recently used directories
(child-session cwds, deduplicated; the count is decided during implementation).
`create`: depths 0 and 1. `target{kind: agent|provider, id}`, `title`, `task`, `paths`, `model?`,
`reasoning_effort?`, `cwd?` (new).
`send`: depths 0 and 1, on an owned child.
`read`: depths 0 and 1, on an owned child. `view` is result, steps or step, plus `round`, `step_id`
and an `after` cursor.
`cancel`: depths 0 and 1, on an owned child; acts on the latest `assigned` round only, skipping
`woken` rounds.
`answer`: depths 0 and 1; checked by `holder_session_id == caller` (T5). Takes `answers` or
`handover` plus `note`. Approvals never reach the model.
All tools require a valid token and the caller in a running turn (`214003` otherwise).

### C.7 Contract (BL §12.5; base `787a1bb6:contract/delegation.go`)

Keep: errors `214001–214005`; `Topic="delegation"`, `EventTaskUpdated="delegation_task.updated"`,
`ServerName="batonai_delegation"`; statuses `queued, running, waiting_approval, waiting_answer,
waiting_parent, completed, failed, interrupted, cancelled`; `TargetProvider`/`TargetAgent`;
`RouteParent`/`RouteUser`; `Target`, `Question{Route, Note, AnsweredBy}`, `TaskState`, `Summary`,
`GrantUse`, `Caller{SessionID, Token}`, `CreateInput`, `SendInput`, `ReadInput`, `ReadResult`,
`AnswerInput`; `Service` with Targets, ToolTargets, Create, Send, Read, Cancel, Answer, GetTasks,
ListSummaries, AnswerQuestion, AnswerApproval, ListGrantUses.
Change: `CreateInput.Cwd`; `TaskState` gains `Depth`, `RootSessionID`, `RunningChildren` (DT §9), and
`Parent` may be another child session; drop `Owner.Kind` branching (`agentconversation`/`agent`),
so a single owner shape remains (`Owner{ID, AgentID}`, or collapse it to IDs); `Summary.Parent` is
the root; add `OriginAssigned="assigned"`, `OriginWoken="woken"`; the approval scope value
`parent_session` is retired and its replacement word needs confirmation (proposed:
`root_session`); `LastMessagePreview` is computed from the round's messages.
Remove: `TokenPrefix`, `MainInstructions`, `WorkerInstructions`, `ToolNames()` and `MentionsContext`
(they move internal); the `sessioncontext` and `agentrun` aliases, which are replaced by
agentconversation contract types (`Result`, `StepPage`, `StepDetail`, `Interaction`, `Approval`,
`PathRef`, `Model` → provider). New: the TurnSource is registered in `module.go`. Rewrite
`delegation.md` (no `delegation_task` table; `task_id` = child session ID; `origin`; holder; root
scope). Update architecture.md §9.8 with the DT §11 words.
Proto: keep `DelegationToolService` (ListTargets, CreateDelegation, SendDelegation, ReadDelegation,
CancelDelegation, AnswerDelegation) and `DelegationService` (GetTasks, ListSummaries, ListTargets,
AnswerQuestion, AnswerApproval, ListGrantUses). Add `CreateDelegationRequest.cwd`; add `DelegationTask.depth`,
`root_session_id` and `running_children`; add per-model efforts in `DelegationTarget` if missing;
simplify `DelegationOwner`.

### C.8 Status codes (`214`)

Keep `214001 delegation_task_not_found`, `214002 delegation_caller_invalid`,
`214003 delegation_no_running_turn`, `214004 delegation_target_unavailable`,
`214005 delegation_interaction_closed`. No new codes (T8): bad parameters use `100002`. The messages
of 214001 and 214003 mention "main session". The reason and the number must stay; whether the
message text may be reworded to "parent session" is a small question for the user. Reads surface
the conversation module's turn-not-found and step-not-found codes (the old `215001`/`215002`,
re-homed by step 2). Cancel uses agentrun's `202016`. The restart hold reason is `202014`.

### C.9 Needs from step-2 agentconversation (concrete calls)

- `CreateChild(ctx, ChildInput{SessionID (delegation-generated), ParentSessionID, RootSessionID,
  AgentID, Provider, Model, ReasoningEffort, ServiceTier, PermissionMode, Cwd, Title, ParentItemID?})`
  joins delegation's tx. The parent may be a depth-1 child with a running turn (B3). The conversation
  module sets `title_state='manual'` and calls the creation hook.
- Reliable submission (ex-`sessioncontext`): `Send(ctx, sessionID, SendInput{Text, Files, Paths, Kind,
  Context, System, PermissionMode?, HoldReason?}) (SendResult{SubmissionID, TurnID}, error)`;
  `Amend(ctx, sessionID, submissionID, SendInput) (bool, error)`;
  `Withdraw(ctx, sessionID, submissionID) (bool, error)`. All join the tx and dispatch after commit.
- Reads: `ReadResult(ctx, sessionID, turnID)`, `ListSteps(ctx, sessionID, turnID, after, limit)`,
  `ReadStep(ctx, sessionID, stepID)` over `session_item` (64 KB result, 16 KB detail, 50 steps).
- `Get(ctx, id)` and a batch `GetMany(ctx, ids)` returning parent, root, agent_id, provider, cwd,
  model, effort, permission mode, title, the running turn and pending interactions (cards and
  summaries).
- `ListTurns`/`ReadTurn` (turn status, reason code, messages with `submission_id`), to bind a
  submission to its turn during recovery and to detect `202014`.
- `GetQueue(ctx, id)` (submissions, paused) and `UpdateQueue(ctx, id, resume)` for child queues.
- `State(ctx, id) → {RootArchived, Running, QueuePaused, RestartInterrupted}`.
- `CancelChild(ctx, childID, turnID)` (interrupt with `202016`, or remove the queued submission);
  `DeleteChild(ctx, childID)` (same path as a user delete, so it re-runs `BeforeDelete`).
- `ChildSessions(ctx, parentID)` (direct children: cascade, `running_children`, outstanding list).
- `AnswerInteraction(ctx, sessionID, interactionID, status, answer)` with first-answer-wins; a closed
  error maps to `214005`. `ListInteractions(ctx, sessionID, pendingOnly)` to route pending questions
  and approvals.
- `VerifyToken(ctx, sessionID, token)`. `ObserveEvents(func(ctx, sessionID, []Event))`
  post-commit, with `message.created{submission_id, turn_id}`, `turn.completed` (status, reason),
  `submission.updated{submission_id, status}`, and `interaction.requested`/`resolved`.
  `BeforeDelete(func(ctx, DeletedSession) error)`. `RegisterTurnSource` (with `TurnInput.Submission`
  so the source can read `mentions`).
- (proposed) `RecentChildCwds(ctx, limit)` for `targets`, or a generic
  "children ordered by created_at" list. Old code had no equivalent; decide in step 2.
  From **agent**: `ListAgents(false)` (minus `router`) and `GetAgent(id)` (provider, model, effort,
  service_tier, name, description, avatar, archived). From **provider**: `ListProviders` and
  `ListModels(provider)` (efforts) for `targets` and the T7 check. No dependency on `agentrun`,
  `sessioncontext` or `memory`.

### C.10 Internal packages (BL §8)

`biz/tree` (depth, root, eligibility, owned) ← `biz/task` (round state: assigned, woken, cancel,
results unreported while cancelled) ← `biz/report` (whom to wake, content, merge, HoldReason only at
depth 0); `biz/question` and `biz/grant` depend only on `tree`; `biz/delegation` orchestrates
(observe, recover, TurnSource). Each has pure in-memory tests. `data/downstream` has one
conversation ACL with no owner-kind branches.

### C.11 Old → new file map (787a1bb6 `daemon/internal/modules/delegation/`)

| old                                                                                         | action                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contract/delegation.go`, `.md`                                                             | port and rewrite (C.7)                                                                                                                                                                                                                                    |
| `biz/task/caller.go`                                                                        | rewrite → `biz/tree` (VerifyToken plus depth instead of `rt.Kind=="main"`)                                                                                                                                                                                |
| `biz/task/task.go`                                                                          | rewrite: Record and Round types without `delegation_task`; Create/Send → `biz/delegation`; ports reshaped to C.9                                                                                                                                          |
| `biz/task/events.go`                                                                        | port → `biz/delegation` (observe, recover, continue) + `biz/task` (derived status); add `woken` binding                                                                                                                                                   |
| `biz/task/wake.go`                                                                          | port → `biz/report` (wake, reports, writeReport, writeOutstanding, deliverWake, restarted); Cancel and BeforeDelete → orchestration with Withdraw and the cascade                                                                                         |
| `biz/task/questions.go`                                                                     | port → `biz/question` with holder, handover chain, compare-before-write                                                                                                                                                                                   |
| `biz/task/grants.go`                                                                        | port → `biz/grant` (keep `ApprovalClass`; scope = root; `applySiblingGrants` over the tree)                                                                                                                                                               |
| `biz/task/read.go`                                                                          | port: GetTasks/state (+depth, root, running_children), ListSummaries per root, Read, ListGrantUses                                                                                                                                                        |
| `biz/task/errors.go`, `*_test.go`                                                           | port and extend for DT §10                                                                                                                                                                                                                                |
| `data/downstream/owners.go`                                                                 | rewrite: one conversation ACL + agent ACL + provider ACL (no `Owner.Kind` switch)                                                                                                                                                                         |
| `data/downstream/{publisher,errors}.go`                                                     | port                                                                                                                                                                                                                                                      |
| `data/persistence/*` (`queries.sql` + sqlc)                                                 | rewrite for the four new tables; no `delegation_task`; add queries by root and for unreported rounds                                                                                                                                                      |
| `service/{delegation_service,delegation_tool_service,mapping,errors}.go`, `samples_test.go` | port; map the new fields                                                                                                                                                                                                                                  |
| `service/delegationmcp/*` (+test), `mcp.go`                                                 | port; add `cwd` to the create schema; one shared token env                                                                                                                                                                                                |
| `module.go`                                                                                 | rewrite: Deps = Store, Clock, IDs, Conversations, Agents, Providers, Jobs, Stream, Logger (no Runtime, no Credentials); register ObserveEvents, BeforeDelete, TurnSource; lifecycle unit `Recover` after the conversation module's own recovery (BL §7.7) |
| `cmd/daemon/delegation_{test,question_test,fixture_test}.go`                                | rewrite and enable                                                                                                                                                                                                                                        |

### C.12 Verification (DT §10)

1. Unit tests for parameter validation. In a `batonctl` instance, the router delegates to a generic
   worker with model and effort, and a preset agent with a model parameter errors.
2. Unit tests for depth. In the instance, depth 1 can delegate; depth 2 cannot (the tool is absent,
   and a direct RPC returns `214002`).
3. Unit tests: a wake that opens a turn writes a `woken` row; restart interruption; user-started
   turns are not recorded; a cancelled depth-1 task is not woken and the next `send` carries the
   results; `HoldReason` only at depth 0. In the instance: depth 1 delegates to depth 2 → depth 1
   reports → depth 2 returns → depth 1 wakes and finishes → the router wakes.
4. Unit tests for every route. In the instance: depth 2 asks, depth 1 hands over, the router hands
   over to the user, the user answers, depth 2 continues.
5. Unit tests. In the instance, deleting the top-level session empties all three levels and the
   delegation tables.
   Also re-run the old 方案二 cases (`TestDevBuildDelegationWakesParentWithResult`,
   `ParentStopLeavesChildRunningAndWakePaused`, `ContinuationMergesWake`,
   `ModelCancellationDoesNotWake`, `ArchivedAgentChildCanAnswerAndDelete`,
   `AnswersOriginalChildQuestion`).

### C.13 Build order

After step 2 (all of C.9, including depth-2 `CreateChild`, `State`, `ChildSessions`) and step 3
(definitions). Inside step 5, follow DT §10 sub-steps 1 → 5; sub-steps 2–5 could land as separate PRs
into the integration branch. It does not need step 4.

---

## D. Questions to settle before or during these steps

1. Confirm that step 4 ports the pre-dreaming memory from `c40b4650^` and deletes 787's dreaming
   `modules/memory` and `memory.proto` (finding 1).
2. Memory codes: confirm segment `216` and the new reason words (B.8).
3. `RestoreAgent` and held queues (A.4): accept "dispatch on the next trigger", or add a re-dispatch
   signal.
4. Router editability: instructions only? Name or avatar too? Does `ListAgents` include it (A.3)?
5. The replacement word for the approval scope `parent_session` (C.7), and whether the messages of
   214001/214003 may be reworded (C.8).
6. Step-2 additions this brief assumes: `BeforeDelete` receives `agent_id`, an explicit TurnSource
   merge order, `RecentChildCwds`, and `TurnInput.Submission` exposing `mentions`.
