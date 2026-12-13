# Step 2 plan: rebuild `daemon/internal/modules/agentconversation`

Worktree: `/Users/vision004/batonai-business-layer`, branch `codex/bl-step2-conversation` (stacked on
`codex/bl-step1-foundation`, PR #123). Do all work there. Never touch `/Users/vision004/batonai`.

The full spec is `step2-brief.md` in this directory (read the sections your phase needs). Rules of the
repo are in `/Users/vision004/batonai-business-layer/AGENTS.md` (read it first). Old code is at commit
`787a1bb6` (`git show 787a1bb6:<path>`, `git ls-tree -r 787a1bb6 --name-only <dir>`). Do NOT read
`docs/business-layer-design.md` in full; the brief already distils it.

## Decisions (final; do not reopen)

- Every item marked PROPOSED in `step2-brief.md` is accepted, except where this list says otherwise.
- Brief §9 gaps: (1) capacity admission counts running turns in the write tx (old `queue-capacity.go`)
  and refills on every turn end, delete and unarchive; (2) this module fails the running turn on
  `session.failed`; (3) the event purge never deletes a session's `completion_seq` event; (4)
  `WritableDirs`/`DisableNativeMemory` are not added to `LaunchPart` (step 4 decides); (5) adapt TS
  mappers so `pnpm typecheck` passes; (6) child writes never push list summaries.
- `VerifyToken` failure: register a new code `201017 invalid_session_token`; 201015 stays registered
  and unused. Token subject `"session/"+id`, one token per session.
- Approval scope word `parent_session` becomes `root_session` (affects delegation in step 5; if any
  type here carries the scope, use `root_session`).
- Extra contract needs from steps 3–5 (build them now):
  - `BeforeDelete(fn func(ctx context.Context, s Session) error)`: hooks get the full `Session` row
    (with `AgentID`), read before the delete.
  - TurnSource merge order is explicit: `RegisterTurnSource(slot TurnSlot, src TurnSource)` with fixed
    slots `SlotDefinition`, `SlotMemory`, `SlotDelegation`, merged in that order whatever the
    registration order; one source per slot (a second registration panics).
  - `TurnInput.Submission` exposes the dispatched submission including the raw `mentions` JSON.
  - `RecentChildCwds(ctx context.Context, limit int) ([]string, error)`: distinct cwds of child
    sessions, newest first.
  - `GetMany(ctx, ids []string) ([]Session, error)` and
    `ListInteractions(ctx, sessionID string, pendingOnly bool) ([]Interaction, error)` on `Sessions`.
  - `DispatchHeld(ctx context.Context, agentID string) error`: after commit, try to dispatch queued
    items of every session with that `agent_id` (agent calls it on RestoreAgent; the user chose
    "re-dispatch on restore"). Unarchive does the same for the root and its descendants.
  - `CreationHook` registered with `RegisterCreation`; with no hook the input `AgentID` is used and
    Home is "".
- Status codes: brief §8 exactly, plus 201017. Move 202017–202021 out of `infra/agentrun/agentrun.go`
  into this contract (same numbers and reasons), update `shared/errs/prefixes.json` (`202` gains the
  contract path, `215` points to this contract), then `make gen-codes`.
- Words: add new words to `docs/architecture.md` §9.8 and to `contract/agentconversation.md`.

## Phases (each is one subagent; each leaves the tree compiling and its own tests green)

1. **Contract + persistence + pure biz.** `contract/` (types, services, `Sessions`, hooks, codes,
   `agentconversation.md`, package doc), check `0100_baseline.sql` columns and indexes against brief
   §2 and fix them (the file is not on main yet, so editing it is allowed), `internal/data/persistence/
   queries.sql` + sqlc (register in `daemon/sqlc.yaml`), and the pure `internal/biz/*` packages with
   in-memory tests: item validation (`DecodeUserItem`, references), settings merge/patch, title
   preview, queue state machine (admission, actions, priority, system submissions, hold), interaction
   answer validation (secret strip, detached), turn status selection, B17 native-session choice,
   prepareTurn merge (slots, env collision, LaunchTool expansion inputs), list cursors.
2. **Data layer and runtime.** Unit of work (`change`: session row, seq allocation, events, post-commit
   publish/observers/followups/AfterCommit/refill), stream publisher (256 KiB rule, summaries,
   `conversation.deleted`), agentrun ACL (handle map, sink bound to native session, launch build with
   credential + listener cert + executable), submit/dispatch/send/capacity/refill, event ingestion
   (items upsert, delta coalescing + live push, images, interactions, background tasks, turn
   completion, `session.failed`, `recoverCallback`), interrupt/steer/answer/detached resume.
3. **Remaining use cases.** Create (receipt, first message, hook), list/search (segments, keyset),
   get/turns/events/navigation/resources/ReadChange/usage, compaction, update/archive/pin/title,
   mark read, settings, provider permission, delete (hooks, recursion, file release, close handles),
   tree ops (CreateChild, AddChildEntry, CancelChild, DeleteChild, ChildSessions, State, GetMany,
   RecentChildCwds, DispatchHeld), model-facing reads (ReadResult/ListSteps/ReadStep/ReadTurnMessages),
   VerifyToken, title job, startup recovery (lifecycle Starter), event purge. Integration tests
   against a real store per brief §5 behaviour.
4. **Proto, service, wiring, legacy tests, verification, PR.** Proto changes (brief §6), `pnpm gen:proto`,
   `internal/service` + mapping, `module.go`, composition/wire (`make wire` or the repo's target),
   TS mapper fixes, rewrite and re-enable `daemon/cmd/daemon/conversation_*_test.go` and
   `agent_runtime_mock_test.go` (drop `//go:build legacy`; delete fork/side/workspace/import tests
   whose capability is gone), `make gen-index`, `make check`, `pnpm lint typecheck test test:boundaries`,
   `pnpm breaking:proto` (intentional break: record it), batonctl check (a main session holds a full
   conversation with the scripted provider and resumes its native session after a restart), commit.

## Progress log (each phase appends what it did, deviations, and what the next phase must know)

### Phase 1

Nothing is committed. Everything below is in `/Users/vision004/batonai-business-layer`, on branch `codex/bl-step2-conversation`.

**Files created** (under `daemon/internal/modules/agentconversation/`):

- `contract/`: `agentconversation.go` (package doc, agentrun aliases, constants, shared types), `conversation.go` (ConversationService), `queue.go` (QueueService), `sessions.go` (Sessions), `turn.go` (hook types: CreationHook, TurnSource/TurnInput/TurnPart/LaunchPart/LaunchTool, TurnSlot), `errors.go`, `agentconversation.md` (vocabulary).
- `internal/data/persistence/`: `queries.sql` plus the sqlc output (`db.go`, `models.go`, `querier.go`, `queries.sql.go`) and `queries_test.go`. The test prepares every query against `0100_baseline.sql`. The package is registered in `daemon/sqlc.yaml`.
- `internal/biz/` packages, each with a pure in-memory `*_test.go`:
  - `session/`: `settings.go`, `title.go`, `receipt.go`, `patch.go`, `tree.go`
  - `queue/`: `item.go`, `queue.go`
  - `interaction/`: `interaction.go`
  - `turn/`: `completion.go`, `native.go`, `prepare.go`, `input.go`, `steps.go`, `history.go`
  - `list/`: `list.go`

**Files changed elsewhere:**

- `daemon/internal/infra/store/migrations/0100_baseline.sql`:
  - new column `message.seq` and index `message_seq`
  - new indexes `session_agent`, `session_item_seq` and `session_submission_waiting`
- `shared/errs/prefixes.json`: "202" gains the contract path; "215" now points to this contract.
- `make gen-codes` regenerated `docs/status-codes.md` and `packages/infra/src/daemon-transport/status-codes.interface.ts`.
- `docs/architecture.md` §9.8: the approval scope `parent_session` becomes `root_session`, and 5 vocabulary rows were added (root_session, native_session, system submission, turn hooks, the repurposed session.updated).
- `devtools/internal/archcheck/rules_sql.go`, `ownedTables()`: the 12 module tables now belong to `modules/agentconversation`. The stale `infra/agentrun` entry and the old conversation_* tables were removed. Without this, GO-SQL-OWNER rejects every query. The parent should confirm this is acceptable; it is registration data, not a looser rule.
- `contract/errors.go` also re-exports `ErrResumeRejected` (202001) and `ErrUnavailable`.

**Deviations from the brief and why:**

1. **Column `message.seq`** (the seq of its `message.created` event) and **field `Message.Seq`**. Without them a turn's messages and items cannot be ordered, and resources cannot be paged by seq. `SessionItem.Seq` plays the same role for items.
2. **`SessionItem.Payload` is raw JSON**, not an `agentrun.Item`. A delegation entry needs `session_id` and `provider`, which agentrun.Item lacks; `contract.DelegationEntry` is its payload shape. `Event.FirstSeq` is kept (omitempty) as the brief proposed.
3. **Title search does not use LIKE.** It uses `instr(lower(title), lower(?)) > 0`, because the sqlc sqlite parser rejects `LIKE ... ESCAPE`. This also removes wildcard escaping.
4. **`Submission` has no MessageID.** `queue.ItemPatch` returns 202009 for an invalid permission without wrapping it in 201003 (as the old code did). `DecodeItem` rejects any kind other than "" or delegation (201003).
5. **202017–202021 were already gone from `agentrun.go`** after step 1, so nothing was moved. They are defined in this contract.
6. **Lost native sessions need no new column.** A native session is "lost" when it is still `active_native_session_id` but its status is `retired`. On session.failed with resume_rejected, phase 2 sets the status to retired and keeps the pointer. `turn.ChooseNative` then opens a new one with reason recovery and a handoff. At startup, `StaleAfterRestart` (pending with no ref) retires it the same way.
7. **Reference prefix JSON key:** referenced sessions use `"session_id"` instead of the old `"conversation_id"`. The prefix text is otherwise the old text.
8. **`Host.Open` returns `(contract.Turn, opened bool, error)`** instead of a nil turn, to satisfy the nilnil lint.
9. **On Hold, `turn.Prepare` drops the sources' AfterCommit callbacks**, so a held turn commits nothing for memory and similar sources. A LaunchTool with no Tooling configured is an error (`errs.ErrInternal`) rather than being skipped silently.

**Open issues:**

- **GO-MIGRATE.** `make lint` reports it for `0100_baseline.sql` only while the edit is uncommitted: archcheck diffs the working tree against HEAD, where step 1 committed the baseline. It clears once phase 1 is committed on top, because against the merge base the file counts as added and the check filters with DMRT. Every other part of lint is clean.
- deadcode runs in report mode, so the queries and helpers that are not yet used do not fail.
- **The queries are only checked to prepare** against the schema. Phase 3's integration tests must exercise their semantics, especially:
  - the ListSegment and SearchSessions keyset
  - the NavigationBefore and NavigationAfter previews
  - PurgeEvents keeping the completion_seq event
  - the SessionActivity counts
- The handoff text in `turn.HandoffContext` is new wording, since the old code had no equivalent. Its code path is dead in phase 1.

**What phase 2 must know:**

- **Queue (`biz/queue`).**
  - `queue.New(store Store, host Host, ids idgen.Generator, now time.Time, state State) *Queue` builds one queue per write transaction for one session.
  - `State{Revision, Paused, Reason *contract.Reason, PriorityTarget, PriorityTurn, PriorityReady, PriorityResume}` maps to `session_queue`.
  - `Row{ID, Position, Item, Context, System, Status, RequestID, Fingerprint, CreatedAt}` maps to `session_submission`.
  - Store methods:
    - `Queued`, `Submission(id)`, `SubmissionForRequest(reqID)`: return `(Row, bool, error)`, except `Queued`, which returns all rows
    - `InsertSubmission`, `SetStatus`, `SetItem(id, item, ctx) (bool, error)`, `SetPosition`, `SaveState`
    - `RetainFiles(files) ([]FileRef, error)`: retains under owner `session/<id>`, verifies existence and returns refs with name, mime and size
    - `Emit(ctx, typ, payload any)`: appends a session event
  - Host methods:
    - `RunningTurnID()`, `Archived()`
    - `SlotAvailable(ctx)`: counts running turns of other sessions against MaxRunningTurns
    - `Open(ctx, row, trigger, resumes) (Turn, opened, error)`: runs `turn.Prepare`, applies settings, chooses the native session, starts the turn, inserts the message, and records the after-commit send
    - `Interrupt(ctx, turnID, priorityTarget)`
  - Queue methods: `Submit(*Submit)`, `Hold(reason)`, `DispatchNext`, `Refill`, `AfterTurn(turnID, status)`, `Interrupt(turnID)`, `Update(*QueueAction)`, `Resume`, `Reorder`, `AcknowledgePriority(target, turnID, deliveryErr)`, `Recover`, `RecoverCallback`, `Amend`, `Withdraw`, `Content`, `State`.
  - Item helpers: `DecodeUserItem`, `DecodeItem`, `ValidateReferences`, `CheckReferenceScope`, `ItemPatch`, `EncodeItem`, `SystemItem(*SendInput)`, `IsSystem`, `CheckUserItem`, `Normalize`.
- **Turn (`biz/turn`).**
  - `Prepare(ctx, *Request{Input TurnInput, Archived, Context, Tools Tooling{Executable, Endpoint (full https URL), CertSHA256, Sign func(subject) string}}, map[TurnSlot]TurnSource) (Prepared{Hold, Context, Launch, Settings, Reset, Event *session.SettingsEvent, AfterCommit []func()}, error)`
  - `ChooseNative(active *Native, Want{Provider, Home *string}) NativeChoice{Keep, Retire, Reason, Handoff}`, plus `LostOn(err)` and `StaleAfterRestart(*Native)`
  - `Complete(Running{InterruptRequested, InterruptCode}, Completion{Status, Failure}, restart) Completion`, plus `ProviderCompletion(status, failure)`, `Restarted()`, `CallbackFailed()` and `ReasonOf`
  - `InputText(prefix, text, context)`, `NeedsDefaults(reset, prefs)` and `RestoreDefaults(Run, provider, reset, models)`
  - `Bounded`, `IsStep`, `StepOf`, `StepDetailOf`, `StepPage(items, after, limit)` and `ResultOf`
  - `BuildHistory([]Line{Seq, Role, Text})` (feed it from the RecentMessages and RecentAssistantTexts queries with page_size 21), `ReferenceTargets`, `ReferencePrefix([]Referenced)` and `HandoffContext(*History)`
- **Session (`biz/session`).**
  - Settings: `SettingsUpdate`, `MergeSettings`, `DefaultSettings`, `EncodeJSON`
  - Titles: `Preview`, `InitialTitle(title, state, text)`, `TitleEligible(TitleCheck)`, `GeneratedTitle`
  - Receipts: `NewReceipt(id, payload)` and `Receipt.Verify`, with `CreatePayload` for CreateConversation
  - Patches: `ApplyPatch(*Summary, patch) PatchResult{Event, Unarchived}` and `MarkRead(*Summary, shown, *CompletionEvent)`
  - Session tree: `KindOf`, `Depth`, `Root`, `CheckChild(*Parent, *ChildInput, providers)`, `ChildSettings`, `EntryTitle`, `ValidProvider`
- **Interaction (`biz/interaction`).**
  - `Record{... Detached, Payload, Answer}`
  - `Request(req, turnID, now)`, `Respond(status, answerJSON, now)` (201008, 201009; strips secrets), `Resolve`
  - `Cancellable(pending, turnID, detached)`, `AnsweredDetached`, `ResumeText`, `IDs`
- **List (`biz/list`).**
  - `SegmentOf(name) Segment{Archived, Pinned}`, `SegmentFor`, `Limit(n)` (0 gives 50, capped at 200, negative gives 100002)
  - `Decode(scope, cursor)`: "" gives `First()` = {MaxInt64, ""}; `Encode(scope, Cursor{SentAt, ID})`
  - `Page(rows, limit, scope, key)`: read limit+1 rows; ScopeSearch is used for search, and segment names for segment pages
- **sqlc queries** (package `persistence`, methods on `*Queries`):
  - Session: InsertSession, GetSession, GetSessions, SessionForRequest, SaveSession, DeleteSession, ChildSessions, DescendantSessionIDs, SessionIDsByAgent, RecentChildCwds, SessionActivity, CompletionTurnID, ListSegment, SearchSessions, RecoverableSessionIDs
  - Native session: InsertNativeSession, GetNativeSession, SaveNativeSession, NativeSessions, OpenNativeSessions
  - Turn: NextTurnSeq, InsertTurn, GetTurn(session_id, id), RunningTurn, LatestTurn, TurnForRequest, SaveTurn, ListTurnsBefore, TurnSeqBounds, NavigationBefore, NavigationAfter, CountOtherRunningTurns, LatestContextUsage, NativeSessionTurns
  - Item: InsertItem, UpsertItem, GetItem, TurnItems, ItemsOfTurns, ResourceItems, IncompleteChanges, TurnSteps, LastAssistantText, RecentAssistantTexts
  - Event: InsertEvent, ListEvents, GetEvent, FirstRetainedSeq, PurgeEvents
  - Message: InsertMessage (with seq), InsertMessageFile, TurnMessages, MessagesOfTurns, MessageFiles, FirstUserMessage, RecentMessages, ResourceMessageFiles, SessionFileIDs
  - Interaction: InsertInteraction, GetInteraction, SaveInteraction, PendingInteractions, TurnInteractions, InteractionsOfTurns, ListInteractions(pending_only)
  - Queue: GetQueue, UpsertQueue, QueuedSubmissions, GetSubmission, SubmissionForRequest, InsertSubmission, SetSubmissionStatus, SetSubmissionPosition, SetQueuedItem, WaitingQueues
  - Background task and permission: GetBackgroundTask, UpsertBackgroundTask, OpenBackgroundTasks, ListProviderPermissions, UpsertProviderPermission
- **Rules for writing new code.**
  - Lint enforces `funcorder`: exported methods come before unexported ones.
  - In tests, use `t.Context()`, never `context.Background()`.
  - Check every error in tests; `_ =` is flagged.
  - Package-level vars are not allowed in tests (gochecknoglobals).
  - Never call `errs.New` outside a contract, including in tests.

**Verification run:**

- `make fmt` ok
- `make sqlc` and `make sqlc-check` ok
- `make gen-codes` ok; `make codes-check index-check` ok
- `cd daemon && go build ./... && go vet ./internal/modules/agentconversation/...` ok
- `go test ./internal/modules/agentconversation/... ./internal/infra/store/... ./internal/infra/agentrun/...`: all ok
- `devtools go test ./internal/archcheck/` ok
- `golangci-lint` reports 0 issues for daemon (with and without `-tags dev`), devtools and shared.
- `goarch` reports only the transient GO-MIGRATE.

### Phase 2

Phase 2 is the WIP commit 3a3e39af; the layering refactor below is uncommitted on top of it. Phase 1 files (queries.sql, generated code, the pure biz packages) are unchanged.

**Files** (refactored after phase 2 so the use-case orchestration lives in biz; the old `internal/data/sessions/` package is gone)

- `contract/provider.go` (new): agentrun runtime types re-exported for biz, which may not import infra. `ProviderSpec`, `ProviderInput`, `ProviderAttachment`, `ProviderEvent`, `ProviderEventType`, `ProviderDelta`, `DeltaField`, `ProviderFailureError`; constants `ProviderSessionUpdated` … `ProviderSessionFailed`, `DeltaText`, `DeltaOutput`; `ErrUnknownProviderSession` (= `agentrun.ErrUnknownSession`). Not part of the service surface.
- `internal/biz/conversation/` (package `conversation`, imports only contract, sibling biz, shared/{clock,idgen,trace,safego}):
  - `ports.go`: the interfaces biz needs. `Transaction{InTx, InReadTx, AfterCommit, WithoutTx, RequireNoWriteTx}`, `Runtime` (Tooling, ValidateLaunch, Handle, Open(…, sink Sink), Forget, Close, CloseHandle, Send, Steer, Respond, SetPermissionMode, Interrupt, StopBackgroundTasks, Models), `Sink func(ctx, *contract.ProviderEvent) error`, `Publisher{Events, Summaries, Deleted, Delta}`, `Files{Put(PutFile), Get, Retain(fileID, sessionID), Release(sessionID)}` with `File`/`PutFile`, `Jobs{Enqueue}` (asyncjobqueue.Service satisfies it directly), `CommandTimeout = 10s`.
  - `repository.go`: biz row types (no sql types; "" and 0 mean NULL; times are Unix ms as stored): `SessionRow` (comparable; `Settings contract.Settings`), `Activity`, `NativeRow`, `TurnRow` (`Reason *contract.Reason`, `InterruptRequestedAt`/`InterruptCode`/`EndedAt` 0 = none, `Usage *contract.Usage` holding only stored fields), `ItemRow`, `TaskRow`, `MessageLine`, `ItemLine`; and `Repository`, composed of `SessionRepository`, `NativeRepository`, `TurnRepository`, `ContentRepository` (events, items, messages, history), `InteractionRepository` (uses `interaction.Record`), `QueueRepository` (uses `queue.State`/`queue.Row`), `TaskRepository`. Single-row reads return `(row, ok, err)`; a missing row is never an error.
  - `resources.go`: `TurnRow.Resource()` (was `TurnOf`), `SessionRow.Main()`, `storedUsage`, and engine helpers `readSession` (missing → `contract.ErrNotFound`), `rootArchived`, `sessionOf` (was `SessionOf`), `summaryOf` (was `SummaryOf`).
  - `engine.go` (Engine, Deps, New, registration, Creation, enqueue), `unit.go` (unit of work), `host.go` (queue.Store/queue.Host over the unit, retainFiles), `open.go`, `native.go` (B17, history, reference prefix, checkReferences), `send.go`, `deltas.go`, `ingest.go`, `turnend.go`, `tasks.go` (background tasks, keepStreamed), `commands.go`, `interact.go`. Behaviour is unchanged from phase 2; only the storage and provider calls go through the interfaces.
  - `resources_test.go`: pure tests for `storedUsage`, `TurnRow.Resource` and `affectsSummary`.
- `internal/data/repository/` (package `repository`): `Repo` implements both `conversation.Repository` and `conversation.Transaction` over `store.Store` and the sqlc `persistence` package (`New(store)`); all row ↔ biz mapping (old `rows.go`) is here: `repository.go` (tx methods, null/flag/reason helpers, `found`), `session.go` (sessions, activity, completion turn, waiting queues, native sessions), `turn.go`, `content.go` (events, items, messages + files, recent history), `interaction.go`, `queue.go`, `task.go`.
- `internal/data/runtime/`: `runtime.go` (agentrun ACL, now `var _ conversation.Runtime`; `Open` takes a `conversation.Sink` and wraps it in `agentrun.SinkFunc`; uses `conversation.CommandTimeout`), `publisher.go` (`var _ conversation.Publisher`), `files.go` (new: `Files` adapter over filestore, `NewFiles`, `FileOwner(sessionID)` = owner `session/<id>`).
- Tests: the phase 2 integration tests moved unchanged (all 22 cases) to `internal/data/repository/` (`harness_test.go`, `queue_test.go`, `interact_test.go`, `ingest_test.go`, internal package `repository`). The harness wires `conversation.New` with `repository.New(testStore)` as Tx and Repo, `runtime.New`, `runtime.NewPublisher`, `runtime.NewFiles(fakeFiles)` and `fakeJobs`.

**Deviations and why**

- (Superseded by the layering refactor.) Phase 2 first put the orchestration in `internal/data/sessions`, importing sqlc directly; that broke the AGENTS.md layering rule. It now lives in `internal/biz/conversation` behind the Transaction, Repository, Runtime, Publisher, Files and Jobs interfaces, with sqlc confined to `internal/data/{persistence,repository}`. Behaviour and all tests are unchanged. Error messages gained one wrap level from the adapters (codes and `errors.Is` chains are unchanged).
- `contract/provider.go` re-exports the agentrun runtime types biz needs (biz may import only its own contract, sibling biz and non-rpc shared). `store.ErrInWriteTx` reaches biz only through `Transaction.RequireNoWriteTx`; `agentrun.ErrUnknownSession` as `contract.ErrUnknownProviderSession`.
- Two delivery modes after commit:
  - Direct calls run synchronously in AfterCommit, and their error is returned to the command that owns the tx: stopTurn for interrupt and send-now, `Respond`, the priority acknowledgement.
  - Session jobs run on key `session/<id>`: send, finishInterrupt, native close, delta flush.
  - When `change` joins an outer tx, the direct error is only logged (`u.report` is set by the outermost command).
- The live `item.delta` push carries `after_seq` (the last committed seq when the delta arrived) so clients can order it.
- `Steer` has no request ID (commands are not idempotent). It delivers first and writes the steered message only on success.
- Added `GetQueue` and `DispatchNext` (needed by the service and the refill).
- `acknowledgePriority` failure calls `recoverCallback(ctx, id, "", err)`. An empty nativeID means: do not forget a handle.
- A lost native session (resume_rejected) is retired but stays the active pointer (phase 1 convention). The next turn's `ChooseNative` opens a `recovery` native session with a handoff built from history (tested).
- `resume_turn_id` is not written. The 0100 baseline dropped the column, and the old code only wrote it.
- `CancelChild` does not pause the queue itself (unlike interrupt). When the child turn then ends interrupted, `q.AfterTurn` holds the queue with 202021, exactly as the old `advanceQueue` did for any non-completed turn.
- The tests use their own SQLite `testStore`: archcheck GO-IMPORT forbids `storeimpl` even in tests. It applies `migrations.Files` through `migrate` and mirrors InTx/InReadTx/AfterCommit/WithWriteTxMarker.

**Open issues**

- Detaching pending interactions on restart is startup recovery (phase 3). The tests simulate it with `UPDATE interaction SET detached = 1`.
- `Runtime` needs real `credential.Service` and `httpserver.Server` for `Tooling()`. The tests pass nil and use no LaunchTool. Phase 3 wiring must pass the real ones and the daemon executable path.
- `e.change` has no per-session serialization beyond SQLite's single writer. Provider callbacks hold the per-session ingestion mutex; commands do not need it.

**What phase 3 must know**

- Construction (module.go):

  ```go
  repo := repository.New(store)
  engine := conversation.New(&conversation.Deps{
      Tx: repo, Repo: repo, Clock, IDs,
      Runtime: runtime.New(agents, credentials, listener, executable),
      Publisher: runtime.NewPublisher(hub, logger), Files: runtime.NewFiles(filestore), Jobs: jobs,
      MaxRunningTurns, Logger,
  })
  ```
- New use cases go in `internal/biz/conversation` (split files by concern; funlen 80 lines / 50 statements, gocognit 20). biz may import only its contract, sibling biz packages and non-rpc `daemon/internal/shared/*` (archcheck GO-LAYER-04); no `database/sql`, no `time.Now`. Anything new it needs from storage becomes a method on one of the repository interfaces in `biz/conversation/repository.go` (expressed in biz/contract types), implemented in `internal/data/repository` with its mapping. Phase 3's remaining queries (list/search segments, navigation, resources, purge, receipts, child/tree, recovery) need such methods.
- Engine entry points already done:
  - Queue: `Submit`, `Send`, `Amend`, `Withdraw`, `GetQueue`, `UpdateQueue`, `ResumeQueue`, `DispatchNext`.
  - Turn and interaction commands: `InterruptTurn`, `CancelChild`, `Steer`, `AnswerInteraction`.
  - Provider callbacks: `OnEvent(ctx, sessionID, nativeID, *contract.ProviderEvent)`.
  - Registration: `RegisterCreation`, `RegisterTurnSource`, `ObserveEvents`, `BeforeDelete`/`BeforeDeleteHooks`, `SetTitleScheduler`, `Creation`.
  - `Forget`.
- For new write commands, use `e.change(ctx, id, func(u *unit) error {...})`:
  - `u.repo` (the Repository), `u.row` (a `SessionRow`; mutate it, it is saved when it differs), `u.now`, `u.ms()`, `u.emit(turnID, itemID, type, firstSeq, payload)`.
  - Set `u.summary = true` when the summary changes without an emit.
  - `u.queueOf()` for queue ops, `u.deliver(fn)` or `u.later(what, fn)` for IO after commit, `e.runtime.Close/CloseHandle` inside a job.
  - Reads outside a unit: `e.tx.InReadTx(ctx, fn)` with `e.repo`; post-commit contexts come from `e.detached(ctx)`.
- Mappers: `e.sessionOf(ctx, &row)`, `e.summaryOf(ctx, &row)`, `turnRow.Resource()`, `e.readSession` (missing → `contract.ErrNotFound`). Interaction records come back from the repository as `interaction.Record`.
- Delete must:
  - run the `BeforeDeleteHooks`;
  - close native handles (`e.runtime.Close`);
  - call `e.Forget(id)` for delta state;
  - release files (`e.files.Release(ctx, sessionID)`; the owner mapping is `runtime.FileOwner`);
  - publish `e.publisher.Deleted`.
- Test harness (`internal/data/repository/harness_test.go`, package `repository`):
  - `newHarness(t, maxRunning)` with `h.store`, `h.clock` (Manual), `h.agents`, `h.files`, `h.jobs`, `h.hub`, `h.runtime` (the `*runtime.Runtime`, for `Handle`), `h.engine` (`*conversation.Engine`, public methods only).
  - Fakes:
    - `fakeAgents`: `sendErr`, `steerErr`, `interrupt` hook, `models`, `lastSend`, `sendCount`, `sink`.
    - `fakeFiles` (a `filestore.Service`): `add`, `isRetained`, `putInTx`.
    - `fakeJobs`: `drain`.
    - `fakeHub`: `check`, `all`.
  - Session and data helpers: `mainSession()`, `insertSession(parent, root)`, `exec(sql, ...)`, `q()` (raw sqlc reads).
  - Turn helpers: `item(text)`, `submit`, `start(id, text)` (returns the turn ID), `drain()`.
  - Read helpers: `session`, `turn`, `queue`, `eventTypes`, `interaction`, `h.item(session, itemID)`.
  - Event helpers: `emit`/`mustEmit` (through the active native session's sink), `completed(status)`, `approval(id)`, `question(id, secret)`.
  - Unexported engine internals are not reachable from these tests; add pure tests in `biz/conversation` (with in-memory fakes of the interfaces) when a rule needs direct coverage.

### Phase 3

Done: the rest of `ConversationService`, `QueueService` and `Sessions` in biz and data, plus `module.go`. `var _ contract.ConversationService/QueueService/Sessions = (*Engine)(nil)` compiles (`internal/biz/conversation/services.go`). Nothing is committed (still on the WIP commit 2258ec1f).

Files (all under `daemon/internal/modules/agentconversation/`):

- biz, new (`internal/biz/conversation/`):
  - `create.go`: CreateConversation with receipt, creation hook, default workspace, first message.
  - `listing.go`: ListConversations and SearchConversations.
  - `reads.go`: GetConversation, ListTurns, GetTurnNavigation, ListEvents with Expired, ListInteractions.
  - `panel.go`: ListResources, ReadChange, ReadUsage, StopBackgroundTasks.
  - `summary.go`: UpdateConversation, MarkCompletionRead, UpdateSettings, SaveProviderPermission.
  - `compact.go`: CompactConversation.
  - `delete.go`: DeleteConversation and DeleteChild.
  - `tree.go`: CreateChild, AddChildEntry, Get, GetMany, ChildSessions, RecentChildCwds, State, DispatchHeld, VerifyToken.
  - `model.go`: ReadResult, ListSteps, ReadStep, ReadTurnMessages.
  - `title.go`: the title job on key `title`.
  - `recovery.go`: Recover, PurgeEvents, SchedulePurge on key `event-purge`.
  - `services.go`: the interface assertions.
- biz, edited:
  - `repository.go`: new repository methods; see the files of the same names in data.
  - `ports.go`: Runtime gained ReadUsage, GenerateTitle, VerifyToken.
  - `engine.go`: `Deps.Providers` and `Deps.Workspace`; the default title scheduler; the job keys.
  - `open.go`: `startTurn(seq, requestID)` stores the compaction receipt on the turn.
  - `unit.go`: `u.now` is UTC.
- data:
  - `internal/data/repository/tree.go`: sessions, tree, list, search, recovery IDs, provider permissions, native sessions.
  - `internal/data/repository/reads.go`: events, purge, items, steps, resources, messages, interactions.
  - `internal/data/repository/turn.go`: request receipts, paging, bounds, navigation, latest context.
  - `internal/data/runtime/runtime.go`: ReadUsage, GenerateTitle and VerifyToken. The first two refuse to run inside a write tx.
  - No `queries.sql` change was needed, so sqlc was not regenerated; `make sqlc-check` is clean.
- `contract/provider.go`: the alias `UsageScope = agentrun.UsageScope`.
- `contract/agentconversation.md`: one sentence on 24 h event retention and `Expired`.
- `module.go`: new, the module's self-assembly.
- Tests (`internal/data/repository/`):
  - `harness_test.go`, extended:
    - fakeAgents gained title, titleErr, titles, usage, usageErr, scopes and modes.
    - fakeFiles gained `released`; Release must run inside the write tx.
    - New `fakeCredentials` (`"sig:"+subject`).
    - `testWorkspace`.
  - `create_test.go`: receipt, first message, creation hook, segments, keyset paging, search, send-time order.
  - `summary_test.go`: archive rules, manual rename, title generated/failed/not while reopening/not when archived, mark-read verification, permission before persist plus SaveProviderPermission rules, compaction receipt plus 201011 plus 201002.
  - `tree_test.go`: CreateChild under a depth-1 parent (202011 cases), AddChildEntry, reads, delete cascade with hook order and file release plus 201016 plus 201013, DispatchHeld, VerifyToken (201017).
  - `recovery_test.go`:
    - recovery: 202014 on turn and queue, no dispatch, background task cancelled, interaction detached and then answerable with a resume, 202016 survives, idle session untouched;
    - purge keeps the completion event, with `Expired` across a purged gap;
    - bounded model-facing reads, with 215001 and 215002.
  - `reads_test.go`: snapshot, turn paging, navigation, resources paging, ReadChange, ReadUsage scope/limit fallback/unavailable, StopBackgroundTasks orphan cancel.

Deviations and why:

- **Purge trigger.** module.go calls `scheduler.Service.RegisterDaily("agentconversation-event-purge", nil, engine.SchedulePurge)`. SchedulePurge only enqueues on asyncjobqueue key `event-purge`. biz starts no goroutine; infra/scheduler owns the timer. The purge deletes `created_at < now-24h`, except the event whose seq equals `session.completion_seq`.
- **Recovery** is `lifecycle.StarterFunc(engine.Recover)`.
  - Each session gets its own transaction; failures are logged and joined.
  - Detaching an interaction emits no event, as in the old code.
  - A pending native session without a native_ref is retired, so the next turn opens one with reason `recovery`.
- **Injected deps.** Registered providers and the default workspace are injected (`Deps.Providers`, `Deps.Workspace`) rather than read from config inside biz.
- **Compaction errors.**
  - Archived → 201002.
  - Running, priority target, no or empty native ref, retired native or provider mismatch → 201011.
  - The receipt is the turn's `client_request_id`; a replay returns the same turn ID.
  - Compaction does not bump `last_turn_sent_at`.
- **DeleteChild** maps a missing child, or a main session given as a child, to 201013. DeleteConversation on a child → 201016. Close failures of deleted provider sessions are returned only when the caller owns the transaction; under an outer tx they are only logged.
- **ListEvents.Expired** is true when afterSeq < last_seq and (no retained non-completion event, or afterSeq+1 < first retained non-completion seq). The kept completion event alone never makes a gap readable.
- **ListResources** limit counts sources (one message with attachments, or one item), not entries. NextBefore is the seq of the last kept source, so a page can hold more entries than `limit`.
- **UTC time.** `unit.now` is now UTC. Before, a fresh submission payload carried the local zone while every read-back time was UTC.
- **Title generation.** It requires main, `initial`, not archived, and settled activity/queue (`TitleEligible`), and it re-checks inside the write. An empty or failed result sets `title_state=failed` with no event. Success emits `conversation.updated {"title":…}`.
- **UpdateSettings and permissions.**
  - UpdateSettings calls `SetPermissionMode` on the live handle before the transaction. "No running session" is ignored and other errors abort.
  - SaveProviderPermission rejects an unregistered provider or invalid mode with 100002. It applies to the given session only when it is idle, of the same provider, with no priority target and its root is not archived (201002); otherwise 100002.

Open issues:

- **Recovery ordering.** Recovery relies on running before any provider work. If the composition root starts the HTTP/WS gateway before it, a client submit could race recovery. Phase 4 must order the units.
- **Purge schedule.** The scheduler runs the purge once at startup (catch-up) and then daily at 03:00 local (hour nil). The catch-up may enqueue while Recovery is still running. Both go through `e.tx`, so this is safe, but the order is not guaranteed.
- **Exported engine methods.** `Engine.GenerateTitle`, `PurgeEvents`, `SchedulePurge` and `Recover` are exported but are not part of the contracts. They are used only by module.go and tests.

What phase 4 must know:

- **Constructor:** `agentconversation.New(deps *agentconversation.Deps) *agentconversation.Module`, with no IO in the constructor.
  - `Deps{Store store.Store, Clock, IDs idgen.Generator, Agents agentrun.Service, Files filestore.Service, Stream stream.Hub, Jobs asyncjobqueue.Service, Scheduler scheduler.Service, Credentials credential.Service, Listener httpserver.Server, Executable string, Paths home.Paths, Providers []contract.Provider, MaxRunningTurns int, Logger *slog.Logger}`.
  - `Module{Conversations contract.ConversationService, Queue contract.QueueService, Sessions contract.Sessions, Recovery lifecycle.Unit}`; all three services are the same `*conversation.Engine`.
- **Lifecycle units:** `Module.Recovery` (name `agentconversation-recovery`, a Starter). Register it before the gateway and before delegation/agent units that send provider work.
- **Real infra:**
  - credential.Service: tool tokens, `TokenSubject(id)`.
  - httpserver.Server and the executable path: MCP tool-server launch specs.
  - scheduler.Service: daily purge.
  - asyncjobqueue.Service: keys `queue-capacity`, `title`, `event-purge` plus the per-session keys from phase 2.
  - home.Paths: `DefaultWorkspace`.
  - stream.Hub.
  - filestore.Service: Release runs inside the delete tx.
  - Config: the Providers list and `agents.max_running_turns`.
- **Not done:** proto, the Connect service layer (DTO mapping, `reply`/`errmap` codes) and the cmd/daemon wiring (wire_gen). Delegation, agent and memory must register `RegisterCreation`, `RegisterTurnSource`, `BeforeDelete` and `ObserveEvents` at composition time, before Recovery starts.

Verification (all passed):

- `cd daemon && go build ./... && go vet ./internal/modules/agentconversation/... && go test -race -count=1 ./internal/modules/agentconversation/...`
- `make fmt`, `make sqlc-check`, `make goarch-check`
- `cd daemon && ../.tools/bin/golangci-lint run --enable gochecknoglobals ./...` → 0 issues; the same with `--build-tags dev` → 0 issues.

### Phase 4

Done: proto update + regeneration, Connect service + DTO mapping, protocol samples, `cmd/daemon` wiring, TS data-service adaptation, `sandboxes`/`devtools` proto callers, legacy `conversation_*_test.go` + `dev_enabled_test.go` rewrite and re-enable, full checks, and `batonctl` E2E verification.

**Files created / updated:**

- Proto & generated code:
  - `proto/batonai/daemon/v1/agent_conversation.proto`: updated per brief §6 (`ListConversations` segmented cursor + `provider_permissions`, added `SearchConversations`, `CreateConversation` drops `cwd` and adds optional `item` + `submission`/`queue`/`turn`, `ReadChange` uses `item_id`, `ConversationResource` adds `item_id`, `ListEvents` adds `expired`, `Conversation` replaces `list_seq` with `version` and adds `agent_id` while dropping `last_message_preview`/`updated_at`/`side`/`fork`/`project_id`, `TurnContent` replaces `events` with `repeated string items`, `Message` drops `role` and adds `seq`, `ConversationEvent` drops `turn_seq`/`final`/`first_at`, `Submission` drops `message_id`; removed the 10 dropped RPCs and their messages, reserving removed field numbers and names; kept `Interaction`, `Reason`, `PathRef` compatible for `delegation.proto`).
  - Deleted `proto/batonai/daemon/v1/agent_session.proto`, its generated Go/TS files, and the `./daemon/v1/agent-session` export in `packages/proto/package.json`.
  - Regenerated Go (`shared/gen/...`) and TS (`packages/proto/src/...`) with `pnpm gen:proto`.
- Service layer & samples (`daemon/internal/modules/agentconversation/`):
  - `internal/service/conversation_service.go`, `mapping.go`, `samples_test.go`: Connect service (`AgentConversationServiceHandler`) using `reply.Of` (`{code, msg, trace_id, data}`) and DTO mapping.
  - `module.go`: constructs `service.NewConversationService(engine)` and exposes `ConnectRoutes`.
  - `contract/agentconversation.go`: single-line package summary sentence so `make gen-index` registers `daemon/modules/agentconversation` in `AGENTS.md`.
  - Updated `samples/agent-conversation/*.json`.
- Composition root (`daemon/cmd/daemon/`):
  - `composition.go`, `wire.go`, `wire_gen.go`: wired `agentconversation`, `asyncjobqueue`, `credential`, `scheduler`, real `httpserver` and `executable`, registered providers from `adapters`, and `MaxRunningTurns` from config. Unit order: `store` → `process` → `stream` → `agentrun` → `infra/asyncjobqueue` → `infra/credential` → `agentconversation-recovery` → `httpserver` → `infra/scheduler` (Recovery completes before gateway accepts requests and before scheduler catch-up runs).
  - `dev_enabled.go`: added `batonai.daemon.v1.AgentConversationService` to dev reflection.
- Bug fixes found by the re-enabled legacy tests (`internal/biz/conversation/`):
  - `unit.go`: truncate `u.now` to millisecond precision (`Truncate(time.Millisecond)`) so returned timestamps match SQLite Unix-millisecond reads.
  - `delete.go`: wrap provider `Close` delivery failures with `contract.FailureCode(err)` so callers receive `agentrun.ErrTransport` instead of internal.
  - `send.go`: after `runtime.Open` creates a new handle, re-check `snapshot`; if the session was deleted (or turn ended) while `Start` was in flight, immediately close the newly opened handle instead of leaking it.
- Other Go callers updated for the proto break:
  - `sandboxes/internal/agent/agentimpl/monitor.go`: dropped removed `AgentSessionService` sync and paginated `ListConversations` by segment (`pinned`, `recent`, `archived`).
  - `sandboxes/internal/agent/daemonproxy/daemonproxyimpl/proxy.go`: dropped removed procedures from `isTurnCreatingProcedure`.
  - `devtools/internal/sandboxserver/e2e_test.go`: dropped `Cwd` from `CreateConversationRequest`.
- TS data-service (`packages/data-service/`):
  - Adapted mappers, schemas, `AgentConversationDataService` and `agent-conversation-mapper.test.ts` to the updated proto and samples while keeping existing feature interfaces compiling until step 6.
- Legacy tests (`daemon/cmd/daemon/`):
  - Deleted `conversation_fork_test.go`, `conversation_side_test.go`, `conversation_workspace_test.go`, and `agent_runtime_mock_test.go` (replaced by `agentruntest.NewMockService`).
  - Rewrote and re-enabled (dropped `legacy` build tag) `conversation_test.go`, `conversation_baseline_test.go`, `conversation_compact_test.go`, `conversation_permission_test.go`, `conversation_queue_priority_test.go`, `conversation_queue_replace_test.go`, `conversation_receipt_test.go`, `conversation_recovery_test.go`, `conversation_session_test.go`, and `dev_enabled_test.go`.
  - Updated `testdata/*-pushes.jsonl` golden push baselines.

**Deviations and why:**

- `agent_runtime_mock_test.go` was deleted instead of kept as a duplicate local mock because `agentrunimpl.Runtime` was removed in step 1 and `daemon/internal/infra/agentrun/agentruntest.MockService` is already the canonical generated mock for `agentrun.Service`.
- `ConversationResource` gained `string item_id = 5` and `Message` gained `int64 seq = 11` so clients have the `item_id` needed for `ReadChange` and the `seq` needed to interleave messages and items within a turn.
- `TurnContent.items` carries JSON-encoded `contract.SessionItem` (preserving `seq`, `kind`, `status`, `payload`, `updated_at`).
- `infra/scheduler` is started after `agentconversation-recovery` and `httpserver`, eliminating the startup catch-up race noted in phase 3.

**Verification:**

- `make gen-index`, `make fmt`, `pnpm format` ok (`AGENTS.md` now lists `daemon/modules/agentconversation`).
- `make check` (`wire-check`, `sqlc-check`, `goarch-check`, `arch-check`, `index-check`, `codes-check`, `golangci-lint` across all modules with and without `-tags dev`, `go test -race` across `shared`, `daemon`, `server`, `sandboxes`, `devtools`, `go test -race -tags dev -run TestDevBuild ./daemon/cmd/daemon`, `make deadcode`): all passed (note: on hosts whose `~/.gitconfig` rewrites `git@github.com:` via `insteadOf`, `worktreeimpl/TestServiceProbeBranchAndRemotes` requires an isolated `HOME`).
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:boundaries`, `pnpm breaking:proto` (server proto clean; daemon proto breaking changes are intentional and listed in the PR): all passed.
- `batonctl` E2E (`bin/daemon` + `bin/batonctl` with `scripted` provider): created main session with first message, completed turn 1 (`native_ref=scripted:native-1`), restarted daemon on the same home with a different `start.native_ref`, submitted turn 2, verified turn 2 completed on the same resumed `native_session` row without creating a new native session, checked `logs --trace` and `db`, and shut down cleanly.
