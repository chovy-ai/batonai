# Step 2 brief: `daemon/internal/modules/agentconversation` from scratch

Sources: `docs/business-layer-design.md` (branch `codex/t3-design-lessons`, §11 items 1, 2, 4 and 13 decided), `docs/product-shape.md`, step-1 worktree `codex/bl-step1-foundation` (PR #123), old code at commit `787a1bb6`. Paths below are repo-relative. Shorthand: **OLD-AR** = `daemon/internal/infra/agentrun/agentrunimpl/` @787a1bb6, **OLD-AC** = `daemon/internal/modules/agentconversation/` @787a1bb6, **OLD-SC** = `daemon/internal/infra/sessioncontext/` @787a1bb6. Read old files with `git show 787a1bb6:<path>`.

The design pins anything not marked PROPOSED. Items marked PROPOSED are my suggestions, and each stays consistent with the design. §9 of this brief lists the gaps I found while reading.

Step 2 is done when every applicable §9 item has a test, the `legacy`-tagged RPC tests in `daemon/cmd/daemon/conversation_*_test.go` (and `agent_runtime_mock_test.go`) are rewritten and re-enabled, `make check` passes, and in a `batonctl` instance a main session holds a full conversation and resumes its native session after a restart (design §10).

---

## 1. Constraining decisions and module boundaries

### 1.1 Decisions (design §2)

- **B1**: rewrite from zero. The old code's correct behaviours become a checklist (§5 of this brief).
- **B2/B12**: no data is kept. The new baseline is `daemon/internal/infra/store/migrations/0100_baseline.sql` (already in step 1). There is nothing to migrate.
- **B3** ("agentrun changes five places"; under B19 all of them land **in this module**): (1) and (2) `CreateChild` and the child entry no longer require the parent to be a main session; any session with a running turn can be a parent, and `delegation` enforces the depth limit. (3) `Create`/`CreateChild` accept a caller-supplied session ID. (4) "list direct children" (`ChildSessions`) is a contract method, used for cascading delete and per-root usage. (5) Reading a session returns the visible queue count, counted from `session_submission` and not stored.
- **B4/B5**: router and worker are the same session structure in one module. Generic and preset workers differ only in whether `agent_id` is NULL.
- **B6/P25**: the main session's cwd is fixed to `home.Paths.DefaultWorkspace()` (`~/.baton/workspace`). The frontend does not pass it and cannot change it. A child's cwd comes from `delegation`. Main sessions have a single list with pin and archive, and no projects.
- **B7**: in phase 1 the main session has **no `Home`**; it runs in the user's own provider directory. Whether a `Home` is used is decided only by the creation hook (§5), which `agent` registers in step 3. This module never decides it.
- **B9/P28**: keep conversation references (main→main only) and context compaction. Workspace preview, fork, side conversations and native-history import are dropped.
- **B10**: Submit keeps accepting model and permission changes for preset workers; only the UI hides them.
- **B13**: the work happens on the integration branch `codex/business-layer`. Rewrite the old tests and drop their `legacy` tag in the step that rebuilds the capability.
- **B14**: router restrictions are prompt-only; nothing changes in this module.
- **B15**: the main list is paginated into three segments (pinned, recent, archived), sorted on the server with keyset cursors. Changes arrive as pushes carrying the whole summary, versioned by `session.last_seq`. There is no "read everything, then deltas" API and no `conversation_list_counter`. Search is server-side, by title (`LIKE`), and paginated.
- **B16**: three commands are exactly-once: send message, create main session (optionally with its first message, in one transaction and one request ID), and compaction. The daemon dedups by request ID plus a content hash, in the same transaction, and keeps the record forever. Same ID and same hash returns the previous result; same ID and a different hash returns `100002 invalid_argument`. Steer has no request ID (§11 item 9, still open).
- **B17**: business session vs native session. `session` holds "how we want to run" (provider, cwd, model, effort, permission). `native_session` holds "where it is actually bound" (provider, Home, native_ref, status, reason). `session.active_native_session_id` points to the current one, and `turn.native_session_id` records where each turn ran. **At the start of every turn this module decides:** open a new native session if none is usable, if the provider or Home differs, or if the adapter reported it lost; keep using it when only the model, effort or permission changed. When a provider changes, the handoff is built from our stored messages. Retiring a native session ends its background tasks. Phase 1 never changes the provider. "What it last saw" is computed from the turns under it that actually reached the provider.
- **B18**: there are no business shadow tables. The old `conversation` columns live on `session`; the creation receipt lives on `session`; the compaction receipt lives on `turn`. There is no `delegation_task`: the tree is `parent_session_id` plus an immutable `root_session_id`, and depth is derived (no parent = 0; parent is the root = 1; otherwise 2).
- **B19**: `infra/agentrun` only schedules providers and stores nothing. **All session storage lives here**: queue and priority, the native-session choice, turn preparation, event persistence and push, interaction state, background tasks, list and titles, dedup and startup recovery. `infra/sessioncontext` merges into this module's contract. Table renames: `session_queue`, `session_submission`, `session_background_task`. Split the internals into packages by session, queue, turn, interaction and list.
- **B20**: columns removed. `session` has no owner, kind, instructions, active_turn_id (replaced by the unique index `turn_running`), pending or background counters (counted at query time), completed_turn_id (read it from the `completion_seq` event) or updated_at. There is no `native_session.handle` (handles live only in memory) and no `turn.native_turn_ref`. `message.submission_id` is nullable and indexed, and `session_submission.message_id` is gone. `message_file` has no mime or size (read `file`). `session_queue` has no counters, and `session_submission.system` was added. The provider-permission CHECK is gone; validate in code against registered providers.
- **B21**: `session_item` is one row per item, updated in place, and is **what every read uses** (turn content, resources panel, delegation result and steps). `event` is a **short-lived change log** used for push ordering, gap catch-up and post-commit notification, kept for about a day. Streaming deltas are not stored; they are pushed live, and the item snapshot is written coalesced (every few hundred ms). Sequence numbers are per session, not global. There is no generic command-receipt table and no outbox.
- **B22**: `message` holds only user-sent messages, including system wake and continue messages, and has no `role`. Assistant replies live only in `session_item` (`assistant_text`). Naming: `native_session`, `native_session_id`, `active_native_session_id`, `task_ref`.
- **§11 item 4 (decided)**: the new words are accepted as listed, including `native_session.status` `pending|active|retired` and `reason` `initial|fresh_context|recovery|config_change`, `session_submission.system`, and the hook type names `TurnSource`, `TurnInput`, `TurnPart`, `LaunchPart` and `LaunchTool`. **`session.updated` is repurposed** to mean "session summary changed" (for example mark-read). Native-ref changes now arrive on agentrun's own stream. Add these words to `docs/architecture.md` §9.8 and the module's `.md` as you go.
- **§11 item 13 (decided)**: `infra/providers/*` and `infra/agentrun/adapterkit` stay as they are.

### 1.2 Responsibilities (design §3)

`agentconversation` owns **all sessions**:

- create, create child and delete
- submit and validate, queue, answer, stop, read, push
- titles and read marks
- the main list (pin and archive)
- references and compaction
- turn preparation (merging the parts other modules provide)
- event hooks and before-delete hooks
- startup recovery

It owns 12 tables and knows nothing about definition content, memory, depth or delegation rules. Its callers are the frontend (through the gateway), `delegation` and `memory`.

Dependency directions (arrows point to the dependency):

```
agentconversation ─► agentrun (commands + Sink events; never reads or writes its state), store, stream, filestore,
                     credential, httpserver (tool endpoint+cert), asyncjobqueue, clock, idgen
agent      ─► agentconversation   (registers creation hook + "definition" TurnSource)          [step 3]
memory     ─► agentconversation, agent (registers "memory" TurnSource, ObserveEvents, BeforeDelete) [step 4]
delegation ─► agentconversation, agent, provider                                                [step 5]
```

`agentconversation` depends on **no** business module. `delegation` reads sessions and submits wakes **only** through this contract, never through `agentrun`.

Hook semantics (design §6):

| Hook                        | When it runs                           | What it may do                                                                                                                              |
| --------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Creation hook, `TurnSource` | Inside this module's write transaction | Read the DB and local files only. A failure fails the create or the turn. Post-commit work goes in `TurnPart.AfterCommit`.                  |
| `ObserveEvents`             | After commit                           | Delivery may be lost, so the receiver must reconcile at startup. `delegation` handles it on `asyncjobqueue` keyed by the parent session ID. |
| `BeforeDelete`              | Inside the delete transaction          | Write only its own tables and delete children through this module. Disk cleanup is registered for after commit.                             |

`last_turn_sent_at`, `completion_seq` and the title are written by this module when it persists events. They are not exposed as hooks.

---

## 2. The 12 tables (baseline `0100_baseline.sql`)

All times are Unix milliseconds. Foreign keys cascade inside the module; nothing has a foreign key to `file` or `agent`.

### 2.1 `session`: one row per business session (main or child)

| Column                                      | Meaning                                                                                                                                                                         | Written by / when                                                                                                                                                                                                          | Values                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `id`                                        | The only session ID; on the wire this is `conversation_id` (and delegation's `task_id`).                                                                                        | Create: generated by this module (`idgen`). CreateChild: generated by `delegation` and passed in. Immutable.                                                                                                               | UUIDv7 string                                                                            |
| `parent_session_id`                         | Direct parent. NULL means a main session. FK to `session(id)` ON DELETE CASCADE.                                                                                                | CreateChild. Immutable.                                                                                                                                                                                                    | NULL / session id                                                                        |
| `root_session_id`                           | Root main session. NULL for a main session; layers 1 and 2 point to the main session.                                                                                           | CreateChild, from `delegation`. Immutable. PROPOSED: verify that it equals `coalesce(parent.root_session_id, parent.id)`.                                                                                                  | NULL / id                                                                                |
| `parent_item_id`                            | The entry item (kind `delegation`) in the parent's `session_item`.                                                                                                              | CreateChild (this module generates the item ID).                                                                                                                                                                           | NULL / item id                                                                           |
| `agent_id`                                  | Which definition: `router` for the assistant, a definition ID for a preset worker, NULL for a generic worker. Decides the instructions, skills and memory. Cross-module, no FK. | Create/CreateChild, **from the creation hook output**. Immutable. With no hook registered (step 2), use the input as given (NULL for main).                                                                                | NULL / `router` / agent id                                                               |
| `provider`                                  | Provider wanted for the next turn.                                                                                                                                              | Create input. Phase 1: never changes.                                                                                                                                                                                      | `claude`, `codex`, `antigravity`, `scripted` (dev); validate against registered adapters |
| `cwd`                                       | Working directory.                                                                                                                                                              | Create (main = default workspace); CreateChild (from delegation). Immutable.                                                                                                                                               | absolute path                                                                            |
| `model`, `reasoning_effort`, `service_tier` | Current settings; NULL means the provider default.                                                                                                                              | Create (settings patch), `UpdateSettings`, and a per-message patch applied when the turn opens (old `dispatchQueued`).                                                                                                     | strings                                                                                  |
| `permission_mode`                           | Permission level. Children take the parent's.                                                                                                                                   | Same writers as above, plus `SaveProviderPermission` with a session ID.                                                                                                                                                    | `default`, `auto`, `full_access`                                                         |
| `active_native_session_id`                  | Current `native_session`.                                                                                                                                                       | Turn start, when a native session is opened or switched (B17).                                                                                                                                                             | NULL until the first turn                                                                |
| `last_seq`                                  | Event sequence allocator (`event.seq = ++last_seq` in the same transaction) and summary version.                                                                                | Every event write. Monotonic.                                                                                                                                                                                              | ≥0                                                                                       |
| `title`                                     | Title. `''` means none.                                                                                                                                                         | Turn 1 opens (`initial`), title job (`generated`), user rename (`manual`), CreateChild (title from the parent).                                                                                                            | text                                                                                     |
| `title_state`                               | Title source; decides automatic generation.                                                                                                                                     | `''` none → `initial` (first 60 runes of the first message, at turn 1) → `generated` or `failed` (job after the first successful turn); `manual` from a user edit (no further auto changes). Children are always `manual`. | `''`, `initial`, `generated`, `failed`, `manual`                                         |
| `pinned`                                    | Pinned segment. Main sessions only.                                                                                                                                             | `UpdateConversation`; **cleared on archive**.                                                                                                                                                                              | 0/1                                                                                      |
| `archived`                                  | Archived segment. Main only; children read the root's value. Archived means: Submit rejects (201002), turn preparation holds, no title, no wakes.                               | `UpdateConversation` (main only; a child gets 201016).                                                                                                                                                                     | 0/1                                                                                      |
| `last_turn_sent_at`                         | List sort key: the time of the message that last opened a turn; the creation time until then.                                                                                   | Create; every turn opened by a user or system message (not compaction). Written for children too, but unused.                                                                                                              | ms                                                                                       |
| `completion_seq`                            | Seq of the `turn.completed` event of the last turn that ended **completed** (failed and interrupted turns do not count). The turn ID is read from that event.                   | In the event transaction when a turn completes successfully. Main only; children stay 0.                                                                                                                                   | ≥0                                                                                       |
| `read_completion_seq`                       | The completion the user has seen. Unread when it is less than `completion_seq`.                                                                                                 | `MarkCompletionRead` (main only, monotonic), which also writes a `session.updated` event.                                                                                                                                  | ≥0                                                                                       |
| `client_request_id`, `request_fingerprint`  | Create receipt (B16). Globally unique index `session_request`.                                                                                                                  | CreateConversation (main) only. Immutable.                                                                                                                                                                                 | ≤128 chars / sha256 hex                                                                  |
| `created_at`                                | Creation time.                                                                                                                                                                  | Create.                                                                                                                                                                                                                    | ms                                                                                       |

Indexes: `session_parent` (children by creation time), `session_root`, `session_request`, and `session_list (archived, pinned, last_turn_sent_at DESC, id DESC) WHERE parent_session_id IS NULL`, which serves all three segments.

### 2.2 `native_session`: where a session is actually bound (B17)

| Column       | Meaning                                                                                                  | Written by / when                                                                                                                                                                                                                                                                                                                      | Values                         |
| ------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `id`         | Native-session record ID.                                                                                | Generated when opened at turn start.                                                                                                                                                                                                                                                                                                   | id                             |
| `session_id` | Owning session. FK cascade.                                                                              | Insert.                                                                                                                                                                                                                                                                                                                                |                                |
| `provider`   | Provider it was opened with.                                                                             | Insert. Immutable.                                                                                                                                                                                                                                                                                                                     | provider                       |
| `home`       | Provider config dir; NULL means the user's own. Owned by this native session and never changed.          | Insert, from the creation hook's Home (called again on every new open).                                                                                                                                                                                                                                                                | NULL / path                    |
| `native_ref` | The adapter's opaque reference, used to resume after a restart. NULL before the first `session.updated`. | On an agentrun `session.updated` event (`Event.NativeRef`).                                                                                                                                                                                                                                                                            | opaque                         |
| `status`     | Lifecycle.                                                                                               | `pending` at insert; `active` once `native_ref` is known (or the first turn reaches the provider); `retired` when replaced. Retiring also stops its background tasks. A future "idle" value is reserved for provider switching.                                                                                                        | `pending`, `active`, `retired` |
| `reason`     | Why it was opened.                                                                                       | Insert. `initial` = the session's first; `config_change` = provider or Home differs; `recovery` (PROPOSED) = the adapter reported it lost or rejected resume (`FailureResumeRejected` / 202001); `fresh_context` (PROPOSED) = deliberately opened clean (reserved; candidate trigger is `FailureContextExhausted`; unused in phase 1). | as listed                      |
| `created_at` |                                                                                                          | Insert.                                                                                                                                                                                                                                                                                                                                | ms                             |

The runtime handle returned by `agentrun.Start` is **not stored**. Keep it in an in-memory map `native_session_id → handle` (and close or forget it on retire, delete and Stopping).

### 2.3 `turn`

| Column                                             | Meaning                                                                                  | Written by / when                                                                                                                                                                                                                                      | Values                                          |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `id`                                               | Turn ID.                                                                                 | Turn open (`startTurn`).                                                                                                                                                                                                                               | id                                              |
| `session_id`                                       | FK cascade.                                                                              |                                                                                                                                                                                                                                                        |                                                 |
| `seq`                                              | 1-based turn index within the session (wire `index`). `UNIQUE(session_id, seq)`.         | `max(seq)+1` at open.                                                                                                                                                                                                                                  | ≥1                                              |
| `native_session_id`                                | Native session it runs in.                                                               | Turn open, after the B17 choice.                                                                                                                                                                                                                       | id                                              |
| `status`                                           |                                                                                          | `running` at open. It becomes `completed`, `failed` or `interrupted` on `turn.completed`, a send failure, a callback failure, recovery or a finished interrupt. **At most one running turn per session**, enforced by the unique index `turn_running`. | `running`, `completed`, `interrupted`, `failed` |
| `error_code`, `error_msg`                          | Status code and message of a failed or interrupted turn.                                 | Turn end: 202013 (interrupted), 202014 (daemon restarted), 202016 (cancelled by parent), 202001–202010 from `agentrun.FailureCode`, 100001 on a callback failure.                                                                                      |                                                 |
| `interrupt_requested_at`                           | Interrupt intent, recorded before delivery.                                              | `InterruptTurn`, `CancelChild`, send-now.                                                                                                                                                                                                              | ms / NULL                                       |
| `interrupt_code`                                   | Specific interrupt reason.                                                               | `CancelChild` sets 202016; it overrides the generic 202013 at completion (old `interruptReason`).                                                                                                                                                      | NULL / 202016                                   |
| `input_tokens` … `cost_usd`                        | Billing usage.                                                                           | `turn.completed.Usage`.                                                                                                                                                                                                                                |                                                 |
| `context_tokens`, `context_limit`, `context_model` | Latest context measurement (limit only if >0).                                           | `turn.completed.Usage.Context`. `ReadUsage` reads the latest non-NULL row.                                                                                                                                                                             |                                                 |
| `client_request_id`                                | Compaction request ID (B16), unique per session (`turn_request`). NULL for normal turns. | `CompactConversation`.                                                                                                                                                                                                                                 |                                                 |
| `started_at`, `ended_at`                           |                                                                                          | open / end                                                                                                                                                                                                                                             | ms                                              |

### 2.4 `session_item`: current state of every item (B21)

| Column                  | Meaning                                                                                                                                           | Written by / when                                                           | Values                                                                                                                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session_id`, `item_id` | PK. `item_id` is `agentrun.Item.ID` (adapter-generated and unique) or a daemon-generated ID for `delegation` entries and `background_task` items. |                                                                             |                                                                                                                                                                                                                                                           |
| `turn_id`               | Owning turn. FK cascade.                                                                                                                          | First appearance: the running turn; for a background task, its origin turn. |                                                                                                                                                                                                                                                           |
| `seq`                   | Event seq at first appearance; the sort key (replaces old `first_seq`).                                                                           | Insert only.                                                                |                                                                                                                                                                                                                                                           |
| `kind`                  | Item kind.                                                                                                                                        | Insert.                                                                     | agentrun kinds: `assistant_text`, `reasoning`, `command`, `file_change`, `tool_call`, `image`, `compaction`, `background_task`, `error`. Business kind: `delegation` (PROPOSED: define the constant in this contract; agentrun dropped `ItemDelegation`). |
| `status`                | Progress.                                                                                                                                         | Every upsert.                                                               | `in_progress`, `completed`, `failed`, `declined`, `cancelled`                                                                                                                                                                                             |
| `payload`               | Full current `agentrun.Item` JSON (image bytes replaced by `file_id`). Deltas are appended in memory and flushed coalesced.                       | `item.started`, `item.updated`, `item.completed`; delta flush.              | JSON                                                                                                                                                                                                                                                      |
| `updated_at`            |                                                                                                                                                   | every write                                                                 | ms                                                                                                                                                                                                                                                        |

### 2.5 `event`: short-lived change log (B21)

| Column              | Meaning                                                                                                                                                                                                                                                                                                                                                               | Written by / when                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `session_id`, `seq` | PK; `seq = ++session.last_seq`.                                                                                                                                                                                                                                                                                                                                       | Every persisted change, in the same transaction as the change. |
| `turn_id`           | NULL for session-level events (queue, settings, title, read mark). FK cascade.                                                                                                                                                                                                                                                                                        |                                                                |
| `item_id`           | For item events.                                                                                                                                                                                                                                                                                                                                                      |                                                                |
| `type`              | `turn.started`, `turn.completed`, `item.started`, `item.updated`, `item.completed` (full item snapshot; **never `item.delta`**), `interaction.requested`, `interaction.resolved`, `message.created`, `queue.updated`, `submission.updated`, `conversation.updated` (title, pin, archive, settings patch), `session.updated` (summary changed, for example mark-read). |                                                                |
| `payload`           | Resource JSON (a turn, item, interaction, message, queue, submission or patch).                                                                                                                                                                                                                                                                                       |                                                                |
| `created_at`        | Retention key (`event_created`). A periodic purge keeps about one day.                                                                                                                                                                                                                                                                                                |                                                                |

### 2.6 `message`: user-sent messages only (B22)

| Column                        | Meaning                                                                                            | Written by / when                                                             | Values             |
| ----------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------ |
| `id`, `session_id`, `turn_id` |                                                                                                    | Turn open (the submission's message) or Steer (appended to the running turn). |                    |
| `kind`                        | `''` for user input; `delegation` for a system wake or continue message submitted by `delegation`. |                                                                               | `''`, `delegation` |
| `text`                        | Visible text (never the provider-only context).                                                    |                                                                               |                    |
| `paths`                       | JSON array of `{path, kind}` (`file`/`directory`, absolute).                                       |                                                                               | default `[]`       |
| `steered`                     | 1 when added by Steer.                                                                             |                                                                               | 0/1                |
| `submission_id`               | Queued submission that opened the turn. NULL for steered messages. Indexed (`message_submission`). |                                                                               |                    |
| `created_at`                  | Also feeds `last_turn_sent_at`.                                                                    |                                                                               | ms                 |

### 2.7 `message_file`

`message_id` (FK cascade), `file_id` (a `file` row, no FK), `name` (name as attached), `position` (order). Written with the message. Mime type and size are read from `filestore.Get`. Files are retained under filestore owner `{Kind:"session", ID:<session_id>}` and released on delete.

### 2.8 `interaction`

| Column                             | Meaning                                                                                                                                                                 | Written by / when                                                        | Values                 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------- |
| `id`                               | Adapter interaction ID.                                                                                                                                                 | `interaction.requested`.                                                 |                        |
| `session_id`, `turn_id`, `item_id` | Owner, turn and related item.                                                                                                                                           |                                                                          |                        |
| `kind`                             |                                                                                                                                                                         |                                                                          | `approval`, `question` |
| `payload`                          | `Approval` JSON (`paths` never null) or `{"questions":[…]}` (`options` never null).                                                                                     |                                                                          |                        |
| `status`                           | `pending` at request. Approvals resolve to `approved`/`declined`, questions to `answered`/`cancelled`. A provider withdrawal or the turn's end resolves to `cancelled`. | `AnswerInteraction`, `interaction.resolved`, turn end (`cancelPending`). | as listed              |
| `detached`                         | The native process went away (restart), but the user can still answer; the answer resumes as a new turn.                                                                | Startup recovery.                                                        | 0/1                    |
| `answer`                           | JSON `Response` with **secret answers stripped**.                                                                                                                       | Answer.                                                                  |                        |
| `created_at`, `resolved_at`        |                                                                                                                                                                         |                                                                          |                        |

### 2.9 `session_queue`: one row per session, created lazily on first queue write

| Column                    | Meaning                                                                                                                                                                                                                                                                                                 | Values                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `revision`                | Incremented on every queue change (`changed()`); optimistic concurrency for `UpdateQueue`.                                                                                                                                                                                                              |                                                                         |
| `paused`                  | Queue will not auto-dispatch. Set by the user (pause), `InterruptTurn` (pause with no reason), a turn ending without completing (202021), restart (202014) and `HoldReason`. Cleared by resume, by a successful send-now when `priority_resume=1`, and by removing the last item while a reason is set. | 0/1                                                                     |
| `error_code`, `error_msg` | Pause reason.                                                                                                                                                                                                                                                                                           | NULL, 202021, 202014, a HoldReason code, or a send-now delivery failure |
| `priority_target`         | Submission selected by `send_now`. While it is set, other queue mutations get 202020.                                                                                                                                                                                                                   |                                                                         |
| `priority_turn`           | Running turn being interrupted for that target.                                                                                                                                                                                                                                                         |                                                                         |
| `priority_ready`          | The interrupt was delivered but the turn is still running; dispatch the target when that turn completes.                                                                                                                                                                                                | 0/1                                                                     |
| `priority_resume`         | The queue was not paused before send-now, so unpause after the target dispatches.                                                                                                                                                                                                                       | 0/1                                                                     |

### 2.10 `session_submission`

| Column                                     | Meaning                                                                                                                                                          | Values                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `id`, `session_id`                         |                                                                                                                                                                  |                                 |
| `position`                                 | Order: `revision+1` at insert; reorder sets it to 0..n-1; read `ORDER BY position, id`.                                                                          |                                 |
| `item`                                     | Normalized `SubmitItem` JSON. Key order and unknown fields are preserved, and `files`/`paths` are canonicalized (old `encodeQueuedFields`).                      | ≤2 MiB                          |
| `context`                                  | Provider-only private context from system senders (delegation); **never emitted**.                                                                               |                                 |
| `system`                                   | 1 for `kind=delegation` (wake or continue). It does not count toward the visible queue count or `MaxQueued`, and the user cannot remove, replace or send-now it. | 0/1                             |
| `status`                                   | `queued` → `attached` (its turn opened; `message.submission_id` points back) or `removed` (user remove, or system withdraw).                                     | `queued`, `attached`, `removed` |
| `client_request_id`, `request_fingerprint` | Submit receipt (B16), unique per session; fingerprint is sha256 of the raw item.                                                                                 |                                 |
| `created_at`                               |                                                                                                                                                                  |                                 |

Visible queue count = `COUNT(*) WHERE status='queued' AND system=0`; hidden count = the same with `system=1`.

### 2.11 `session_background_task`

| Column                                  | Meaning                                                                                                                                                                 | Written by / when                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `session_id`, `task_ref`                | PK; `task_ref` = `agentrun.BackgroundTask.NativeID`, stored and passed back unchanged.                                                                                  | First `background_task.changed` with `Started=true`. |
| `turn_id`                               | Origin turn: the running turn, else the latest turn (old `taskOriginTurn`).                                                                                             | Insert.                                              |
| `item_id`                               | Daemon-generated ID of the `background_task` session_item mirroring it.                                                                                                 | Insert.                                              |
| `description` (≤500), `summary` (≤2000) | Truncated text.                                                                                                                                                         | Updates while `in_progress`.                         |
| `status`                                | `in_progress` → `completed`, `failed` or `cancelled`. Everything still in progress becomes `cancelled` on `session.failed`, restart recovery and native-session retire. |                                                      |

### 2.12 `conversation_provider_permission`

`provider` (PK, validated in code against registered providers), `permission_mode` (`default`, `auto`, `full_access`). Written by `SaveProviderPermission`; listed with the conversation list.

---

## 3. Contract (`modules/agentconversation/contract/`)

Keep the existing words. Types that the old contract aliased from `agentrun` and that **no longer exist there** (`Settings`, `SettingsPatch` with `WithPatch`, `FileRef`, `PathRef`, `Message`, `Turn`, `Reason`, `Submission`, `Queue`, `QueueContent`, `QueueAction`, `TurnPage`, `TurnNavigation*`, `EventPage`, `ResourcePage`) must be **defined here**. Copy the shapes from old `agentrun.go` lines 905–1300 @787a1bb6 with the changes below. Still alias from the new `agentrun`: `Provider`, `PermissionMode`, `Item`, `ItemKind`, `ItemStatus`, `InteractionKind`/`Status`, `Response`, `FileEdit`, `Usage`, `ContextUsage`, `ProviderUsage`, `Model`, `Skill`, `MCPServer`.

### 3.1 Core types

```go
type Kind string // derived: parent_session_id NULL → main
const (KindMain Kind = "main"; KindDelegation Kind = "delegation")
const ItemDelegation agentrun.ItemKind = "delegation" // PROPOSED: business-owned entry item

// Session is the authoritative read model given to hooks and other modules.
type Session struct {
    ID, ParentSessionID, RootSessionID, ParentItemID, AgentID string
    Kind  Kind
    Depth int                // derived 0/1/2 (PROPOSED convenience)
    Provider agentrun.Provider
    Cwd   string
    Home  string             // active native session's home; "" = user's dir
    Settings Settings        // model, reasoning_effort, service_tier, permission_mode
    Title, TitleState string
    Pinned, Archived bool    // Archived for a child = root's archived (PROPOSED: resolved on read)
    RunningTurnID string
    LastSeq int64
    QueueCount, HiddenCount, PendingInteractions, BackgroundTasks int32 // counted on read (B3 #5, B20)
    CreatedAt time.Time
}

// Conversation is the list/push summary (B15). Version replaces list_seq.
type Conversation struct {
    ID string; Version int64 /* = last_seq */; Provider agentrun.Provider; AgentID string
    Title, Cwd, Status /* idle|running */ string; Archived, Pinned bool
    QueueCount, PendingInteractionCount, BackgroundTasks int32
    CreatedAt, LastTurnSentAt time.Time
    Completion *CompletionPosition /* {TurnID, Seq} when completion_seq>0 */; ReadCompletionSeq int64
    ParentSessionID string
}
type Message struct { ID, TurnID, SubmissionID, Kind, Text string; Files []FileRef; Paths []PathRef; Steered bool; CreatedAt time.Time } // no Role (B22)
type TurnContent struct { Turn Turn; Messages []Message; Items []Item /* session_item rows in seq order */; Interactions []Interaction }
type Event struct { Seq int64; TurnID, ItemID, Type string; CreatedAt time.Time; Payload json.RawMessage } // no turn_seq (B17), no final
type SubmitItem struct { Text string; Files []FileRef; Paths []PathRef; References []Reference;
    Model, ReasoningEffort, ServiceTier, PermissionMode json.RawMessage; Kind string; Mentions json.RawMessage } // as old queue.go
```

### 3.2 Gateway-facing services (back the proto, §6)

```go
type ConversationService interface {
    ListConversations(ctx, ListQuery{Segment string /* pinned|recent|archived */; Cursor string; Limit int32 /* default 50 */}) (ConversationPage{Conversations []Conversation; NextCursor string; ProviderPermissions []ProviderPermission /* PROPOSED: on every page */}, error)
    SearchConversations(ctx, SearchQuery{Query, Cursor string; Limit int32}) (ConversationPage, error)  // title LIKE, main only
    GetConversation(ctx, id string, turnLimit int32) (Snapshot{Conversation; Settings; Turns TurnPage; Queue QueueContent; LastSeq int64}, error)
    ListTurns(ctx, id string, beforeIndex int64, limit int32) (TurnPage{Turns []TurnContent; HasOlderTurns bool}, error)
    GetTurnNavigation(ctx, id string, q TurnNavigationQuery) (TurnNavigationPage, error) // as old turn-navigation.go
    ListEvents(ctx, id string, afterSeq int64, limit int32) (EventPage{Events []Event; LastSeq int64; Expired bool /* PROPOSED: afterSeq older than retention → client rereads first page */}, error)
    CreateConversation(ctx, *CreateInput{Provider; Settings SettingsPatch; RequestID string; First *string /* SubmitItem JSON, optional (B16) */}) (CreateResult{Conversation Conversation; Submit *SubmitResult}, error)
    UpdateConversation(ctx, id string, ConversationPatch{Title *string; Archived, Pinned *bool}) error
    MarkCompletionRead(ctx, id string, shown CompletionPosition) error
    UpdateSettings(ctx, id string, SettingsPatch) error
    DeleteConversation(ctx, id string) error                       // main only, otherwise 201016
    ListResources(ctx, id string, beforeSeq int64, limit int32) (ResourcePage, error) // from session_item + message_file
    ReadUsage(ctx, provider agentrun.Provider, id string, force bool) (agentrun.ProviderUsage, error)
    StopBackgroundTasks(ctx, id string) error
    ReadChange(ctx, id, itemID string, index int32) (agentrun.FileEdit, error) // PROPOSED: keyed by item_id (was event seq)
    CompactConversation(ctx, id, requestID string) (turnID string, err error)
    SaveProviderPermission(ctx, conversationID string, p ProviderPermission{Provider; Mode}) error
}
type QueueService interface {
    GetQueue(ctx, id string) (QueueContent{Queue{Revision; Paused; Reason *Reason; SubmissionIDs []string; PrioritySubmissionID string; HiddenCount int64}; Submissions []Submission}, error)
    Submit(ctx, id string, SubmitInput{Item, RequestID string}) (SubmitResult{Submission; Queue; Turn *Turn}, error)
    Steer(ctx, id, item string) (Message, error)
    InterruptTurn(ctx, id, turnID string) error
    AnswerInteraction(ctx, id, interactionID string, status InteractionStatus, answerJSON string) error
    UpdateQueue(ctx, id string, *QueueAction{Type /* pause|resume|remove|replace|reorder|send_now */; SubmissionID string; Revision int64; SubmissionIDs []string; ExpectedTurnID, Item string}) (Queue, error)
}
```

### 3.3 For other modules (formerly sessioncontext, plus tree operations)

```go
// Sessions is what delegation and memory use. Reads have no side effects. Writes join the
// caller's transaction (store.InTx), and provider IO happens only after commit.
type Sessions interface {
    Get(ctx, id string) (Session, error)                        // PROPOSED; 201001 when missing
    ChildSessions(ctx, id string) ([]Session, error)            // B3 #4, direct children by created_at
    State(ctx, id string) (State, error)
    // former sessioncontext reads, rewritten on session_item (limits MaxResultBytes=64KiB, MaxDetailBytes=16KiB, MaxSteps=50)
    ReadResult(ctx, sessionID, turnID string) (Result{Status TurnStatus; Error *Reason; Text string}, error) // last non-empty assistant_text item
    ListSteps(ctx, sessionID, turnID, after string, limit int32) (StepPage{Steps []Step; NextAfter string}, error) // top-level command|file_change|tool_call items
    ReadStep(ctx, sessionID, itemID string) (StepDetail, error)
    ReadTurnMessages(ctx, sessionID, turnID string) ([]Message, error) // PROPOSED: card preview (design §4.3 "委派卡片上的预览")
    // former sessioncontext writes
    Send(ctx, sessionID string, *SendInput{Text string; Files []FileRef; Paths []PathRef; Kind string /* "" | "delegation" */; Context string; PermissionMode string; HoldReason *errs.Error}) (SendResult{SubmissionID, TurnID string}, error)
    Amend(ctx, sessionID, submissionID string, *SendInput) (bool, error)   // still-queued system submissions only
    Withdraw(ctx, sessionID, submissionID string) (bool, error)            // still-queued system submissions only
    ResumeQueue(ctx, sessionID string) error  // PROPOSED: delegation un-pauses a child's queue (old used GetQueue+UpdateQueue{resume,revision})
    // tree
    CreateChild(ctx, *ChildInput) (Child, error)
    AddChildEntry(ctx, parentID, childID string) (itemID string, err error) // PROPOSED: new immutable entry per re-dispatch (old AddChildEntry)
    CancelChild(ctx, parentID, childID, turnID string) error
    DeleteChild(ctx, childID string) error
    VerifyToken(ctx, sessionID, token string) (TokenIdentity{SessionID string; Kind Kind; AgentID string}, error)
    // registration (composition time only)
    ObserveEvents(fn func(ctx context.Context, sessionID string, events []Event)) // post-commit
    BeforeDelete(fn func(ctx context.Context, sessionID string) error)            // in delete tx
    RegisterCreation(hook CreationHook)                                         // at most one (agent)
    RegisterTurnSource(slot TurnSlot, src TurnSource)                           // PROPOSED fixed slots: SlotDefinition, SlotMemory, SlotDelegation
}

// State is what delegation needs to decide whether to wake a parent and where a question goes.
type State struct {
    SessionID, ParentSessionID, RootSessionID string; Depth int
    RootArchived bool                  // read through root_session_id
    Running bool; RunningTurnID string
    QueuePaused bool; PauseCode int32  // 202014 means interrupted by restart
    InterruptedByRestart bool          // queue paused with 202014, or last turn ended with 202014
}

// ChildInput: delegation has already resolved the spec (preset values from the definition, generic
// values from the caller, permission from the parent) and validated cwd outside the transaction.
type ChildInput struct {
    ID, ParentSessionID, RootSessionID, AgentID string
    Provider agentrun.Provider; Cwd, Title string
    Model, ReasoningEffort, ServiceTier string; PermissionMode agentrun.PermissionMode
}
type Child struct{ SessionID, ParentItemID string }
```

Errors for CreateChild and CancelChild: the parent has no running turn, or its turn has an interrupt request → `202011`. The child is not under that parent → `201013`.

### 3.4 Creation hook (design §5) and turn preparation (design §6)

```go
type CreationInput  struct { Kind Kind; AgentID string; Provider agentrun.Provider }
type CreationResult struct { AgentID string; Home string }
// CreationHook runs in the create transaction, and again whenever a native session is opened (to get Home).
// It reads only. agent's rules: main → (router, Home "" in phase 1, B7); preset → (definition, its Home);
// generic → ("", ""). With no hook (step 2): AgentID = input, Home = "".
type CreationHook func(ctx context.Context, in CreationInput) (CreationResult, error)

type TurnTrigger string // submit | next | priority | resume (old agentrun constants)
type TurnSource func(ctx context.Context, in TurnInput) (TurnPart, error)
type TurnInput struct {
    Session    Session    // authoritative; a hook must not read the session again
    FirstTurn  bool
    Submission Submission // the dispatched queue item (delegation reads @-mentions from Item)
    Trigger    TurnTrigger
    Compact    bool       // compaction, not a normal turn
}
type TurnPart struct {
    Hold        bool       // hold this turn (e.g. definition archived); ignored when Trigger == resume
    Context     string     // provider-only: memory reminder, @ targets
    Launch      LaunchPart
    AfterCommit func()     // run after the turn's tx commits (memory advances its "notified" position)
}
type LaunchPart struct {
    Instructions          string
    Skills                []agentrun.Skill
    DisabledRuntimeSkills []string
    MCPServers            []agentrun.MCPServer // external MCP from the definition
    Tools                 []LaunchTool         // daemon-owned tool servers
    Env                   map[string]string
    Args                  []string
}
type LaunchTool struct { Name string; Args []string; Tools []string /* auto-approved full names */ }
```

`prepareTurn` merges the parts. It is internal and also used by compaction with `Compact=true`.

- `Hold`: archived root (this module) OR any `part.Hold`. Hold is ignored for `resume`; `holdPreparedQueue` returns invalid for resume.
- `Settings`/`Events`: the per-message patch from `SubmitItem` fields is diffed against the session. Changed fields go into a `conversation.updated {"settings":{…}}` event (old `queue/prepare.go PrepareTurn`).
- `Launch`: merge the slots in the order definition, memory, delegation. Instructions are joined with a blank line, lists are appended, and on an `Env` key collision the later value wins. Each `LaunchTool` becomes an `agentrun.MCPServer{Name, Command: executable, Args, Env: {BATONAI_ENDPOINT: "https://"+listener.Addr(), BATONAI_CERT_SHA256: cert fingerprint, BATONAI_SESSION: id, BATONAI_TOKEN: credential.Sign(<subject>)}}` plus `AllowedTools += Tools`. **There is one token per session, shared by every tool server** (Codex merges MCP env vars and refuses conflicting values). PROPOSED subject: `"session/"+id`. Always set `DisableNativeSubagents: true`. `agentrun.ValidateLaunch(provider, launch)` runs before send.
- `Context`: memory then delegation, then the submission's private `context`, joined with `\n\n`. It is appended to the provider text only and never stored in `message`.
- `PromptPrefix`: references (§4.8).
- On compaction, memory adds no reminder and does not advance.

All hooks run inside the provider-callback transaction and the capacity-refill job too. A hook error pauses ordinary conversations (§5). Registrants must therefore only read, and must not return recoverable errors.

---

## 4. Main flows (design §7)

**Unit of work.** Port old `Sessions.change` (OLD-AR `sessions.go`) as the single transaction object. It reads the session row, collects events (which allocate `last_seq`), saves the row if it changed, and after commit: publishes events, publishes the summary if any summary-affecting event was written, calls `ObserveEvents` observers, runs the provider followup, runs `TurnPart.AfterCommit` functions, and schedules a refill if a turn ended. The old split between `agentrun.change` and `agentconversation.ChangeUnit` disappears, so `ApplyEvents` projection is just inline column writes. Provider IO never runs in the transaction (`store.InWriteTx` guard, `store.WithoutTx` after commit). Per-session provider work is serialized on `asyncjobqueue` key `session/<id>`.

**Summary-affecting events:**

- turn opened or ended
- interaction requested or resolved
- title, pin, archive or read mark changed
- queue count changed
- background task count changed
- a `delegation` entry item added

A plain message does not affect the summary.

### 4.1 Create a main session (B16, B18)

1. Validate: the provider is registered; the settings patch merges onto `{permission_mode: default}` (an invalid mode → 202009); `RequestID` ≤128 characters. If `First` is set, decode it with `DecodeUserItem` (§4.2 step 1).
2. Compute `fingerprint = sha256(json{provider, settings, first})` (PROPOSED payload).
3. In one `InTx`, if a row has the same `client_request_id`: a matching fingerprint returns that session's summary (and the original first submission via `session_submission.client_request_id`); a different fingerprint returns 100002.
4. Call the creation hook `{Kind: main, AgentID: "", Provider}`, which gives `agent_id` and Home (Home is not stored on `session`; it is used when the first native session opens).
5. Insert `session`: id from idgen, `cwd = DefaultWorkspace()`, settings, `last_turn_sent_at = created_at = now`, receipt columns.
6. If `First` is set, run the Submit flow (§4.2) inside the same transaction, reusing the request ID as the submission's `client_request_id` (PROPOSED).
7. After commit, push the summary and dispatch the first turn.

### 4.2 Submit (any session)

1. Run `DecodeUserItem` (OLD-AC `biz/queue/validation.go`): ≤2 MiB; valid JSON; ≤20 files; non-empty text, files or paths; unique non-empty file IDs; absolute paths of kind `file|directory`; references valid (`ValidateReferences`: kind `session`, ≤5 distinct, offset in range, label ≤256 runes); the settings patch is valid; `kind` must be empty. Any failure → 201003.
2. Main→main only: a session with a parent cannot carry `References` (P28) → 201003 (PROPOSED code). Reject references to child sessions too.
3. Look up an existing receipt (`session_id`, `client_request_id`). If it exists, compare fingerprints (a mismatch → 100002) and return the original submission **even if the session is now archived**. Otherwise, if the root is archived → 201002.
4. Admission: non-system and visible queued ≥ `MaxQueued` (100) → 202017. Resumes need no running turn (→ 202015) and no send-now target (→ 202020).
5. Insert `session_submission` with status `queued`, position `revision+1`, and the normalized item. Retain files under owner `session/<id>`; this also verifies they exist. Emit `submission.updated` and then `queue.updated` (revision++).
6. Apply `HoldReason` if given: pause with that reason when the queue is non-empty.
7. **Dispatch immediately** if there is no HoldReason, the item is not deferred, and either this is a resume, or the queue is unpaused, no turn is running and this is the only queued item. Dispatch goes through §4.3 with trigger `submit` (or `resume`).
8. Return the submission, queue and opened turn. Provider delivery happens after commit.

### 4.3 Queue dispatch (`dispatchQueued`, `dispatchNext`, `advanceQueue`, `refillQueues`)

1. **Admission for capacity.** The step-1 agentrun has a running-turn limit (`ErrTurnLimit` 202012) **but no "slot free" notification**. As in OLD-AR `queue-capacity.go`, count `turn.status='running'` for other sessions inside the write transaction (the transaction serializes admission) and compare with `config.AgentSettings().MaxRunningTurns`. When admitted, send with `Input.Queued=true` so agentrun skips its own check. If the turn is not admitted, leave it queued; a priority target is moved to the head and its reservation cleared (`deferPriority`). Resumes bypass capacity.
2. Call `prepareTurn` (§3.4). On `Hold`: keep the item queued, and clear any priority reservation.
3. Apply the settings patch to the `session` columns and write the settings event.
4. Choose the native session (§4.4) and `startTurn`: insert a `turn` (`running`, next seq, `native_session_id`). Insert the message (`message`, `message_file`, `submission_id`), emit `message.created`, then `turn.started`. Cancel still-pending **detached** interactions (`cancelPending(detached=true)`).
5. On the root main session: update `last_turn_sent_at = message.created_at`. On turn 1 with an empty title and title state: set `title = Preview(text, 60)`, `title_state = initial`, and emit `conversation.updated{title}` (old `applyOpenedTurn`).
6. Mark the submission `attached`, emit `submission.updated` and then `queue.updated`.
7. **After commit** (job key `session/<id>`), run `send` (old `session-dispatch.go`):
   1. Re-read the running turn. If `interrupt_requested_at` is set, finish it as interrupted (202013).
   2. Ensure a handle with `agentrun.Start(spec{Provider, Cwd, Home: ns.home, Launch, Model, ReasoningEffort, PermissionMode, NativeRef: ns.native_ref}, sink)`. The sink is bound to `(session_id, native_session_id)`; for an existing handle, call `SetPermissionMode`.
   3. Build `Input`: `Text = PromptPrefix + text + "\n\n" + Context`; attachments use filestore paths, and `paths` are passed as attachments; model, effort and tier come from the settings, with provider defaults restored when a patch cleared them (`restoreDefaults`; Claude effort falls back to `"default"`); `Launch`; `Queued: true`.
   4. Call `agentrun.Send`. On `ErrUnknownSession`, forget the handle and retry once. Any other error finishes the turn as failed with `FailureCode(err)`.
   5. After a successful send, if an interrupt was requested meanwhile, call `stopTurn`.
8. **On turn end** (§4.5), call `advanceQueue`. If a priority target is set and `priority_turn` is this turn with `priority_ready=1`, dispatch the target (trigger `priority`). Otherwise a `completed` turn dispatches the next queued item (trigger `next`), and a failed or interrupted turn pauses the queue with **202021**. Then, after commit, schedule `refillQueues` (job key `queue-capacity`). It finds the sessions with queued items, unpaused, with no priority target and no running turn, and tries `dispatchNext` on each one in turn, logging a failure without stopping. Ordering is still open (§11 item 12); FIFO by `session_submission.created_at` is PROPOSED.

### 4.4 B17: choose the native session for each turn

1. `ns = session.active_native_session_id` (a non-retired row).
2. No `ns`: call the creation hook for Home, then insert `native_session(provider, home, status=pending, reason=initial)`.
3. `ns.provider ≠ session.provider` (or Home differs, which is only possible after provider switching opens): retire `ns` (status `retired`, close its handle, cancel its background tasks), then insert a new one with reason `config_change`. Build **handoff content** from the stored `message` rows plus `assistant_text` items of the turns that reached providers, bounded like `ReferenceMessageLimit` (20 messages, 8000 chars each), and send it as provider-only context on the first turn. This code path is dead in phase 1, but write it.
4. `ns` was marked lost (resume rejected, or the adapter says gone): retire it, open a new one with reason `recovery` (PROPOSED), and send the same handoff.
5. A change of model, effort or permission only: keep `ns`. Pass the model and effort per `Input`, and the permission via `SetPermissionMode`.
6. Set `session.active_native_session_id = ns.id` and `turn.native_session_id = ns.id`.
7. On an agentrun `session.updated{NativeRef}`, set `native_session.native_ref` and `status=active`. This writes no business event.

### 4.5 Event ingestion (Sink `OnEvent`, old `session-callback.go`)

Every event runs in one `change` transaction for the session. Drop events whose `native_session_id` is not the active one; a panic or error triggers `recoverCallback`.

1. Images (`ImageData`) are stored **before** the transaction with `filestore.Put` (≤25 MiB, name = item ID), replaced by `file_id`, and retained under the session owner.
2. `turn.started`: no write (the business `turn.started` was already emitted at open). Ignore it.
3. `item.started`, `item.updated`, `item.completed`: upsert `session_item` (insert sets `seq` to the new event seq) and emit an event of the same type with the **full item snapshot**. If there is no running turn, log and drop.
4. `item.delta`: append to the in-memory pending item (`text` or `output`) and **push live** on `conversation/<id>` without allocating a seq (PROPOSED: tag it with the current `last_seq`). A per-session flush of a few hundred ms (§9.3.16-style) writes the coalesced `session_item` plus one `item.updated` snapshot event. Flush before writing `item.completed` and `turn.completed` (PROPOSED).
5. `interaction.requested`: insert `interaction` (pending, payload normalized) and emit `interaction.requested`.
6. `interaction.resolved` (provider withdrew): if it is still pending, resolve it and emit `interaction.resolved`.
7. `background_task.changed`: upsert `session_background_task` (insert only when `Started`; only while `in_progress`) and mirror it as a `background_task` session_item via started, updated or completed events.
8. `turn.completed` (`completeTurn`):
   - Store usage and context.
   - Pick the status: `interrupted` if `interrupt_requested_at` is set and the turn was interrupted or failed. The code is 202016 when `interrupt_code` says so, otherwise 202013. A failed turn gets `FailureCode(ev.Failure)` (default 202010).
   - Set `ended_at` and emit `turn.completed`.
   - Cancel pending, non-detached interactions of this turn.
   - If the turn completed on a main session, set `completion_seq` to this event's seq.
   - Schedule the title (§4.10) if completed and no new turn opened in the same batch.
   - Run `advanceQueue` (§4.3 step 8) and refill after commit.
9. `session.failed` (crash or open failure): cancel open background tasks, and **complete the running turn of this native session as failed with `FailureCode(ev.Failure)`**. The step-1 agentrun emits no `turn.completed` here; see §9. If the reason is `resume_rejected`, mark `ns` lost so the next turn applies §4.4 step 4. Forget the handle.
10. `recoverCallback` (any ingestion error): forget the handle, clear any priority reservation and pause with 202021, and finish the running turn as failed with 100001. Log the cause.

### 4.6 Interaction answer (`AnswerInteraction`)

1. Decode the answer JSON into `agentrun.Response{Status}` (a failure → 201009). The interaction must exist and be pending; otherwise → **201008** (first answer wins, a later one gets "closed").
2. Validate (`responseForHistory`): the kind accepts the status; an approval scope is `''`, `once` or `session`; question IDs exist; a single-select question has ≤1 value. **A secret answer to a detached interaction is rejected** (201009). Secret values are stripped from the stored `answer`.
3. Resolve it and emit `interaction.resolved`.
4. **Attached:** after commit, deliver it to the provider with `agentrun.Respond(handle, id, response)` (unstripped).
5. **Detached** (after a restart): when every detached interaction of that turn is answered, build `resumeText` (old `resume.go`) and Submit it with `Resumes=[ids]`, trigger `resume` (dispatches immediately and ignores Hold).

### 4.7 Steer

Validate the item with `DecodeUserItem`. A running turn and a handle must exist (→ 202011). Build the `PromptPrefix` from references, then call `agentrun.Steer(handle, input)` **before** writing. Steer cannot carry Launch or Context. Then, in a transaction, retain the files and insert a `message` (`steered=1`, no submission) in the running turn, emitting `message.created`. There is no request ID (§11 item 9).

### 4.8 References (main→main, P28)

When the turn opens, `ReferencePrefix` resolves up to 5 distinct referenced main sessions. For each it takes the title plus a bounded history (the last 20 entries, each ≤8000 chars, from `message` rows **merged with `assistant_text` session_items** ordered by turn seq; old `ReferenceMessages` read both roles from `message`) and formats them as JSON preceded by "The following local conversations were explicitly referenced…" and followed by "Current user request:". A session that does not exist gets `unavailable: true`. The result becomes the `PromptPrefix`.

### 4.9 Interrupt (`InterruptTurn`) and child cancel

1. A send-now target in progress → 202020. The turn must be the running one → 202011.
2. Set `interrupt_requested_at`, and **pause the queue with no reason** (`hold(nil)`).
3. After commit, `stopTurn`: call `agentrun.Interrupt(handle)`. If agentrun reports no running turn or an unknown session, enqueue `finishInterrupt` on `session/<id>`, which completes the turn as interrupted (202013) and forgets a missing handle.
4. `CancelChild(parent, child, turn)`: verify the parent, the child and the turn. Set `interrupt_requested_at` and `interrupt_code=202016`. **Do not** pause the child's queue. After commit, enqueue `finishInterrupt` on the child's key, so a delayed cancel can never hit a later user turn.
5. Stop only acts on the current session; children are unaffected (P13).

### 4.10 Title generation

The job runs on `asyncjobqueue` key `title`.

1. **Eligible** when: the session exists, `title_state=initial`, it is not archived, there is no running turn, and its queue is empty or paused.
2. Read the first non-steered user message (`message` ordered by turn seq, then created_at).
3. Call `agentrun.GenerateTitle(provider, model, text)`. An empty string or an error means `failed` (log the error and keep the initial title).
4. Otherwise write `title`, set `title_state=generated` and emit `conversation.updated{title}`. The summary is pushed, and `last_turn_sent_at` is left unchanged.

### 4.11 Compaction (`CompactConversation`, B16)

1. The request ID must be non-empty and ≤128 characters.
2. In one transaction: if `turn.client_request_id` already exists, return that turn ID.
3. Otherwise check: not archived (201002); the active native session has a `native_ref`; no running turn; no send-now target. Any failure → **201011**.
4. Run `prepareTurn(Compact=true)` for the Launch, then `startTurn` with no message and `client_request_id` set, and emit `turn.started`.
5. After commit, send `Input{Text:"/compact", Compact:true, Launch, Queued:true}`. `last_turn_sent_at` is not bumped.

### 4.12 Archive, pin, rename (`UpdateConversation`)

Main only (a child → 201016).

- **Title**: set `title_state=manual`, even when the value is unchanged.
- **Archive** (`archived=1`): clear `pinned`. It does not interrupt a running turn. After archiving, Submit rejects, preparation holds, no title is generated, and delegation will not wake.
- **Pin**: only when not archived. PROPOSED: pinning an archived session → 100002.

Each real change emits `conversation.updated{patch}` and pushes the summary. Children follow the root through `root_session_id`. PROPOSED: on unarchive, schedule a refill for the root and its descendants, because held queues have no other trigger.

### 4.13 Delete (`DeleteConversation`, `DeleteChild`)

1. Main only from the API (a child → 201016). `DeleteChild` takes the same path with the child flag set.
2. In one transaction, run `BeforeDelete` hooks in registration order (`delegation` deletes its rows and calls `DeleteChild` for each direct child; `memory` registers disk cleanup for after commit).
3. PROPOSED (robust without `delegation`): then, for each remaining row in `ChildSessions(id)`, recurse into the same delete.
4. Release files (`filestore.Release(owner session/<id>)`) and delete the `session` row; the module tables cascade.
5. After commit: push `conversation.deleted`, close all handles of its native sessions (`agentrun.Close`, with a timeout), and schedule a refill if a turn was running.

### 4.14 Mark read, settings, provider permission

- **`MarkCompletionRead(shown)`**: main only. `shown.seq` must be ≤ `completion_seq` and must point to a completed `turn.completed` event of `shown.turn_id`. Then `read_completion_seq = max`, and emit `session.updated`. The event table may have been purged; see §9.
- **`UpdateSettings`**: if the permission changes, call `agentrun.SetPermissionMode(handle)` **before** the transaction, then persist and emit `conversation.updated{settings}`.
- **`SaveProviderPermission(id?, {provider, mode})`**: the provider is valid and the mode is valid. In one transaction, optionally apply the mode to that session (it must be idle, not archived, of the same provider, with no send-now target; otherwise 100002 or 201002), then upsert `conversation_provider_permission`.

### 4.15 Startup recovery (lifecycle `Starter`)

1. List sessions with a running turn, an open background task, a pending interaction, or queued submissions.
2. For each one, in its own transaction (old `recoverSession` + `recoverQueue`):
   - Cancel open background tasks.
   - Mark pending interactions `detached=1`.
   - Complete the running turn as `interrupted` with **202014**, using the restart path: no `cancelPending`, no queue advance; a recorded 202016 survives.
   - Clear any priority reservation (and its pause).
   - If queued submissions exist, **pause the queue with 202014**, so a main session waits for the user's "continue". `delegation` resumes children's queues in step 5, after this unit.
   - Keep `native_session` rows. There are no handles after a restart, so the next turn resumes from `native_ref`; a `pending` native session without a ref is retired and replaced with reason `recovery` (PROPOSED).
3. Start the event purge (PROPOSED: events with `created_at` older than 24 h, except each session's `completion_seq` event) as a periodic job.

---

## 5. Existing behaviours to keep (design §9) and where they live today

| Behaviour                                                                              | Old implementation @787a1bb6                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content, size, files, paths, references and settings validation                        | OLD-AC `biz/queue/validation.go` `decodeItem`, `DecodeUserItem`, `itemPatch`; `biz/conversation/references.go` `ValidateReferences`; OLD-AR `queue.go` `normalizeQueued` (file existence via `retainFiles`, canonical files/paths, `encodeQueuedFields` key order)                                                                                                                                         |
| Duplicate attachments rejected                                                         | `validation.go decodeItem` (the `ids` map)                                                                                                                                                                                                                                                                                                                                                                 |
| Request receipts (Submit, Create, Compact)                                             | OLD-AR `queue.go` `acceptSubmission`, `queueChange.existing`, `SubmissionForRequest`; OLD-AC `biz/queue/queue.go Submit` (receipt checked **before** archive); `biz/conversation/references.go` `NewReceipt`/`Verify`, `manager.go` `CreateConversation`/`CreatedConversation`; `biz/branch/branch.go CompactConversation`                                                                                 |
| Send-now priority                                                                      | OLD-AR `queue-priority.go` `reservePriority`, `acknowledgePriority`; `queue-dispatch.go advanceQueue` (priority branch), `holdPreparedQueue`; `queue-capacity.go` `deferPriority`, `admitQueued`; `queue.go check` (202020 while a target is set)                                                                                                                                                          |
| Queue replace, remove, resume, reorder, pause                                          | OLD-AR `queue-actions.go` `applyQueueAction`, `remove`, `replaceQueued`, `reorder`, `TakeQueued`; `queue.go hold`/`clearPause`; OLD-AC `queue.go prepareQueueAction` (replace and send-now refuse archived)                                                                                                                                                                                                |
| System submissions (hidden; amend and withdraw only)                                   | OLD-AR `queue-system.go` `systemQueuedItem`, `userQueuedItem`, `AmendSubmission`, `WithdrawSubmission`; `queue.go content` (`HiddenCount`), `checkAdmission`                                                                                                                                                                                                                                               |
| Capacity and refill                                                                    | OLD-AR `queue-capacity.go` `queueSlotAvailable`, `refillAfterCommit`, `refillQueues`; `session-messages.go Send` (direct-send limit)                                                                                                                                                                                                                                                                       |
| First answer wins, a later one gets "closed"                                           | OLD-AR `session-interactions.go Answer` (`ErrInteractionClosed`); OLD-AC `data/runtime/runtime.go Gateway.Answer` (maps to 201008/201009)                                                                                                                                                                                                                                                                  |
| A detached question stays answerable after recovery                                    | OLD-AR `session-callback.go recoverSession` (`detachInteraction`); `session-interactions.go` `responseForHistory` (secret plus detached rejected), `answeredDetached`; `resume.go resumeText`; OLD-AC `queue.go continueDetached`; `session-messages.go sendInChange` (`cancelPending(detached)`)                                                                                                          |
| Pending interactions cancelled when a turn ends                                        | OLD-AR `session-interactions.go cancelPending`; `session-callback.go completeTurn`                                                                                                                                                                                                                                                                                                                         |
| Title generation rules                                                                 | OLD-AC `biz/queue/callback.go` `applyOpenedTurn` (60-rune initial on turn 1), `finishConversationTurn` (`GenerateTitle` when completed and nothing reopened); `biz/conversation/title.go` `ScheduleTitle` (Eligible/Complete), `AutomaticTitlePending`; OLD-AR `session-title.go generateSessionTitle` (first non-steered user message, skips a running session); `manager.go UpdateConversation` (manual) |
| Oversized batch → client catches up by cursor                                          | OLD-AC `data/runtime/publisher.go PublishEvents` (over 256 KiB → seq-only push with `to_seq`)                                                                                                                                                                                                                                                                                                              |
| Pushes only after commit                                                               | OLD-AC `biz/conversation/manager.go` `Commit` → `AfterCommit(publishChange)`; OLD-AR `sessions.go notifyChange` (`ObserveCommitted`, followups after commit)                                                                                                                                                                                                                                               |
| Archived: no submit, preparation holds, no title                                       | OLD-AC `queue.go Submit` (201002 after the receipt check); `biz/queue/prepare.go PrepareTurn` (Hold unless resume); `title.go AutomaticTitlePending`; `branch.go startCompaction`; `manager.go ApplyStoredPermission`; `prepareQueueAction`                                                                                                                                                                |
| Recovery: each interrupted session recovered at startup                                | OLD-AC `biz/queue/callback.go` `RecoverAll`, `recoveryIDs`, `recoverConversation`; OLD-AR `session-callback.go` `Recover`, `recoverSession`; `queue-dispatch.go recoverQueue`; query `ListRecoverable` in OLD-AR `persistence/queries.sql`                                                                                                                                                                 |
| A main session interrupted by restart waits for "continue"                             | OLD-AR `queue-dispatch.go recoverQueue` (pause with 202014)                                                                                                                                                                                                                                                                                                                                                |
| Hook failure scope (hooks run in the provider-callback transaction and the refill job) | OLD-AR `queue-dispatch.go dispatchQueued` (calls `PrepareTurn`) reached from `session-callback.go completeTurn` → `afterQueueTurn` → `advanceQueue`, and from `queue-capacity.go refillQueues`; failures handled by `session-callback.go recoverCallback`                                                                                                                                                  |
| A failed turn pauses the queue (202021)                                                | OLD-AR `queue-dispatch.go advanceQueue`                                                                                                                                                                                                                                                                                                                                                                    |
| Interrupt pauses the queue and records intent before delivery                          | OLD-AC `queue.go InterruptTurn` (`HoldQueue(nil)`); OLD-AR `session-commands.go` `Interrupt`, `stopTurn`, `finishInterrupt`; `session-dispatch.go` `deliver`/`afterSend` (an interrupt recorded mid-send)                                                                                                                                                                                                  |
| Child cancel: 202016, no queue pause, serialized on the job key                        | OLD-AR `children.go` `CancelChild`, `markChildStop`, `interruptReason`                                                                                                                                                                                                                                                                                                                                     |
| A child cannot be archived or deleted on its own (201016)                              | OLD-AC `manager.go` `checkArchivePatch`, `deleteInTx`                                                                                                                                                                                                                                                                                                                                                      |
| Mark read verifies a completed `turn.completed`                                        | OLD-AC `manager.go` `MarkCompletionRead`, `verifyCompletion`                                                                                                                                                                                                                                                                                                                                               |
| Permission applied to the live provider before persisting                              | OLD-AC `manager.go` `UpdateSettings`/`applyPermission`; OLD-AR `sessions.go ApplyPermission`                                                                                                                                                                                                                                                                                                               |
| Settings-change events and provider defaults restored                                  | OLD-AC `prepare.go PrepareTurn` (diff → `conversation.updated`); OLD-AR `session-dispatch.go` `needsDefaults`/`restoreDefaults`                                                                                                                                                                                                                                                                            |
| Background tasks                                                                       | OLD-AR `background-tasks.go` `recordBackgroundTask`, `taskOriginTurn`, `cancelBackgroundTasks`, `saveBackgroundTask`, `stopProviderTasks`                                                                                                                                                                                                                                                                  |
| Images stored before the transaction                                                   | OLD-AR `session-callback.go` `storeItemImage`, `recordItem` (retain)                                                                                                                                                                                                                                                                                                                                       |
| Steer delivers first, then records                                                     | OLD-AR `session-commands.go Steer`                                                                                                                                                                                                                                                                                                                                                                         |
| Usage (context plus account quota; limit fallback from `ModelLimits`)                  | OLD-AR `usage.go` `ReadUsage`, `latestContext`                                                                                                                                                                                                                                                                                                                                                             |
| Bounded model-facing reads                                                             | OLD-SC `sessioncontextimpl/read.go` `ReadResult`, `ListSteps`, `ReadStep`, `bounded`                                                                                                                                                                                                                                                                                                                       |
| Delegation entry item (immutable; new entry per re-dispatch)                           | OLD-AR `children.go` `writeChild`, `AddChildEntry`                                                                                                                                                                                                                                                                                                                                                         |
| Status codes 201xxx, 206xxx and 214xxx are never renumbered                            | `docs/status-codes.md` @787a1bb6                                                                                                                                                                                                                                                                                                                                                                           |

---

## 6. Proto (`proto/batonai/daemon/v1/agent_conversation.proto`)

Step 1 left the proto unchanged. Breaking changes are accepted ("no history kept, frontend changes in step"). Run `pnpm gen:proto` and handle `pnpm breaking:proto` as an intentional break. **`pnpm typecheck` must still pass**, so adapt the TS data-service mappers that compile against these messages (the frontend entry points are already blocked).

**Methods kept on `AgentConversationService`:**

- `ListConversations`: changed. The request becomes `{segment, cursor, limit}`. The response becomes `{conversations, next_cursor, provider_permissions}`, with `list_seq` and `projects` dropped.
- `GetConversation`, `ListTurns`, `GetTurnNavigation`, `ListResources`, `ReadUsage`.
- `ReadChange`: changed; PROPOSED `item_id` replaces `seq`.
- `ListEvents`: PROPOSED `expired` flag.
- `GetQueue`.
- `CreateConversation`: changed. Drop `cwd` and add an optional first `item` (SubmitItem JSON). The response adds the optional `submission`, `queue` and `turn`.
- `CompactConversation`, `UpdateConversation`, `MarkCompletionRead`, `UpdateSettings`, `SaveProviderPermission`, `DeleteConversation`, `Submit`, `Steer`, `InterruptTurn`, `StopBackgroundTasks`, `AnswerInteraction`, `UpdateQueue`.

**Method added:** `SearchConversations` (`{query, cursor, limit}` → `{conversations, next_cursor}`).

**Methods removed:** `AddFolderProject`, `ListWorkspaceDirectory`, `ReadWorkspaceFile`, `LocateWorkspaceResource`, `GrantWorkspacePreview`, `CreateSideConversation`, `ForkConversation`, `ListNativeHistory`, `ImportNativeHistory`, `SetDirectory` (design §12.5; `ToolLaunch` also leaves the Go contract). Delete their messages (`FolderProject`, `Workspace*`, `SideLineage`, `ForkLineage`, `SideQueueTransfer`, `NativeHistoryCandidate`, `ImportOutcome`, …) and reserve the field numbers and names.

**Messages changed:**

- `Conversation`: drop `list_seq` (add `version`), `last_message_preview`, `updated_at`, `side`, `fork` and `project_id`; add `agent_id`.
- `Message`: drop `role` (B22).
- `ConversationEvent`: drop `turn_seq` (B17) and `final`. PROPOSED: keep `first_seq` filled from `session_item.seq`.
- `TurnContent`: PROPOSED `repeated string items` (session_item JSON) replaces `events` (B21; events expire).

**Other proto touched:**

- `agent_session.proto` (`AgentSessionService`): delete it in this step (PROPOSED; §12.5 removes it). It imports `Settings`, `Message`, `Turn`, `Interaction`, `Queue` and `Submission` from this file, and its Go module was deleted in step 1.
- `delegation.proto` imports `Interaction`, `Reason` and `PathRef` from this file. Keep those messages compatible; delegation's service is rebuilt in step 5.
- The WebSocket push topics are JSON, not proto: `conversations` (`conversation.summaries` carrying `{conversations:[…]}` with each item's `version`, and `conversation.deleted`) and `conversation/<id>` (`conversation.events` `{from_seq, to_seq, events}`, plus PROPOSED live `item.delta`). Update `samples/agent-conversation` JSON samples.

---

## 7. Old code → new structure

New layout (design B19: packages by session, queue, turn, interaction, list):

- `contract/`
- `module.go` (Deps: Store, Clock, IDs, Runtime `agentrun.Service`, Files, Stream, Jobs, Credentials, Listener, Executable, Paths, Config, Logger)
- `internal/service/` (Connect service and mapping)
- `internal/biz/{session,queue,turn,interaction,list}/` (pure logic with in-memory tests)
- `internal/data/persistence/` (`queries.sql` + sqlc, one tx/change unit)
- `internal/data/runtime/` (agentrun ACL + handle map + sink, launch building with credential/listener, stream publisher)

Register in `daemon/sqlc.yaml`, wire it in `daemon/cmd/daemon/composition.go` / `wire.go`, run `make gen-index`, and add the module index row in AGENTS.md.

**Port almost as-is** (rename tables and columns; drop owner kinds, preparer and observer registries):

- OLD-AR `queue.go` (the whole `queueChange` machinery, `Submit`/accept/admission/insert/normalize/hold/`HoldQueue`/`encodeQueuedFields`; counters become COUNT queries).
- OLD-AR `queue-dispatch.go`, `queue-capacity.go`, `queue-priority.go`, `queue-system.go` and `queue-actions.go`. Replace `PrepareTurn` with the merge function; `QueueStates` becomes per-row counts.
- OLD-AR `session-interactions.go`, minus `linkResumedInteractions`/`resume_turn_id` and the `PendingInteractions` counter.
- OLD-AR `resume.go`.
- OLD-AR `session-commands.go`: `stopTurn`, `tryInterrupt`, `finishInterrupt`, `noRunning`, `Steer`, `Interrupt` (handle from the in-memory map).
- OLD-AR `children.go`: `CancelChild`, `markChildStop`, `interruptReason`.
- OLD-AR `session-dispatch.go`: `enqueueSend`, `send`, `deliver`, `afterSend`, `runningTurn`, `sendInput`, `input`, `needsDefaults`, `restoreDefaults`, `finish`. `sessionForTurn` is rewritten as §4.4.
- OLD-AR `session-messages.go`: `startTurn`, `saveMessage` (no role), `sendInChange`, `startRequestedTurn`, `retainFiles`, `snapshotLaunch`.
- OLD-AR `session-callback.go`: `storeItemImage`, `recordCompletion`, `completeTurn`, `recoverCallback`, `recoverSession`, `Recover`.
- OLD-AR `background-tasks.go`: `recordBackgroundTask`, `taskOriginTurn`, `cancelBackgroundTasks`, `saveBackgroundTask`, `StopBackgroundTasks` (now `agentrun.StopBackgroundTasks(handle, refs)`).
- OLD-AR `usage.go` `ReadUsage`/`latestContext` (scope `NativeRef` comes from the active native session).
- OLD-AR `turn-navigation.go` (preview = the first non-steered message).
- OLD-AR `sessions.go`: `change`/`finishChange`/`notifyChange` (they become the module's unit of work), plus the helpers.
- OLD-AC `biz/queue/validation.go`.
- OLD-AC `biz/conversation/references.go` (`Receipt`, `ValidateReferences`).
- OLD-AC `title.go`.
- OLD-AC `unit.go` helpers (`Preview`, `MergeSettings`, `ValidProvider` → registered providers, `Count32`), with `Settings.WithPatch` copied from old `agentrun.go`.
- OLD-AC `queue/queue.go`: `Submit`, `Steer`, `InterruptTurn`, `AnswerInteraction`, `UpdateQueue`, `continueDetached`, `prepareQueueAction` (the logic, with no projection).
- OLD-AC `prepare.go` (the settings diff part).
- OLD-AC `branch.go` `CompactConversation`/`startCompaction`.
- OLD-AC `workspace/project.go SaveProviderPermission` + `manager.go ApplyStoredPermission`.
- OLD-AC `manager.go`: `GetConversation`, `ListTurns`, `UpdateConversation`, `MarkCompletionRead`, `verifyCompletion`, `UpdateSettings`, `applyPermission`, `deleteConversation`/`deleteInTx`.
- OLD-AC `data/runtime/publisher.go`.
- OLD-AC `service/conversation_service.go`, `mapping.go`.
- OLD-SC `sessioncontextimpl/service.go` (`encodeInput`, `Send`, `Amend`, `Withdraw`) and `read.go bounded`.

**Rewrite:**

- Event ingestion (OLD-AR `onEvent`/`recordEvent`/`recordItem` → `session_item` upsert, delta coalescing, native-session routing).
- `sessionForTurn` → the B17 choice.
- `CreateChild`/`writeChild`/`AddChildEntry` (no main-only check; root and agent_id; a `delegation` session_item; caller-supplied ID).
- `CreateConversation` (default cwd, first message, hook, receipt on `session`).
- `ListConversations` (segments, keyset, counts) plus the new `SearchConversations`.
- Reads (`listTurns`/`readTurn`/`ListEvents` → turns from `session_item`; OLD-AR `session-read.go`).
- `ListResources`/`ReadChange` (OLD-AR `session-resources.go` → `session_item`/`message_file`).
- `ReferenceMessages` (OLD-AR `reference-history.go` → messages plus `assistant_text` items).
- OLD-SC `read.go` `ReadResult`/`ListSteps`/`ReadStep` (read items, not events).
- Launch building (OLD-AC `data/runtime/runtime.go buildLaunch`, `preparer.go` → merge function, `LaunchTool` expansion, single token).
- `VerifyToken`, `State`, `ChildSessions` (new).
- `RecoverAll`/`recoveryIDs` (no owner IDs).
- Event purge job (new).

**Drop:**

- OLD-AC `biz/branch` (fork and side), `biz/importer`, `biz/workspace` (explorer and projects except the permission code), `data/workspacefs`, `data/persistence/{workspace_repo,history_repo}`, `data/downstream/memory_acl.go` (memory becomes a TurnSource in step 4).
- The `ChangeUnit` projection (`callback.go applySessionEvent`, `ApplyEvents`; `last_message_preview`, `queue_count`, `list_seq`).
- `SetDirectory`/`SetCwd`, `contract/{import,workspace}.go`, `ToolLaunch`.
- OLD-AR `session-fork*.go`, `session-import.go`, `history.go`, `workspace-observation.go`, `workspacecapture/`.
- The owner/observer/preparer plumbing (`Prepare`, `Observe`, `ObserveCommitted`, `Owner`, `ListRecoverable(ownerKind)`), `SideReferencePrefix`/`ReferencePrefix`-for-new-session, `HasNativeState` (use `native_ref IS NOT NULL`), `instructions` storage, assistant `message` rows, `event.final`/`turn_seq`/`first_at`.

---

## 8. Status codes owned by the module

Define them with `errs.New` in `contract/`. They were removed from `docs/status-codes.md` in step 1, so redefine **the same numbers and reasons**, then run `make gen-codes` (regenerates `docs/status-codes.md`).

| Code   | Reason                          | Use in the new module                                                                                                                               |
| ------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 201001 | `conversation_not_found`        | Session missing                                                                                                                                     |
| 201002 | `conversation_archived`         | Submit, compact, replace, send-now or permission on an archived root                                                                                |
| 201003 | `invalid_submit_item`           | Invalid SubmitItem (also invalid queued input; old `queueError` mapped `agentrun.ErrInvalid` → 201003)                                              |
| 201007 | `conversation_directory_locked` | Unused (SetDirectory removed). Keep registered; never reuse                                                                                         |
| 201008 | `interaction_not_pending`       | Late or unknown answer                                                                                                                              |
| 201009 | `invalid_interaction_answer`    | Bad answer JSON, status, question or secret-on-detached                                                                                             |
| 201011 | `compaction_unavailable`        | No native ref, running, or send-now pending                                                                                                         |
| 201012 | `conversation_import_running`   | Unused (import dropped). Keep registered; never reuse                                                                                               |
| 201013 | `delegation_not_found`          | CreateChild, CancelChild or DeleteChild: child not under that parent                                                                                |
| 201014 | `delegation_not_allowed`        | Kept for parity; delegation (214xxx) owns the policy. PROPOSED: unused here                                                                         |
| 201015 | `invalid_delegation_token`      | PROPOSED: `VerifyToken` failure (the token is now per session; alternatively register a new `201017 invalid_session_token` and leave 201015 unused) |
| 201016 | `delegation_delete_not_allowed` | Archive or delete a child directly                                                                                                                  |
| 202017 | `agent_queue_full`              | More than `MaxQueued` (100) visible submissions                                                                                                     |
| 202018 | `agent_queue_revision_mismatch` | Stale revision, or a reorder list that does not match                                                                                               |
| 202019 | `agent_submission_not_queued`   | Target no longer queued                                                                                                                             |
| 202020 | `agent_queue_transition`        | A send-now target is pending                                                                                                                        |
| 202021 | `agent_queue_paused`            | A turn ended without completing (queue pause reason)                                                                                                |

Rules for these codes:

- 202017–202021 **move from agentrun to this contract with numbers and reasons unchanged** (the frontend relies on them). Add `"daemon/internal/modules/agentconversation/contract"` to the `"202"` entry in `shared/errs/prefixes.json`; `scripts/codes/main.go` rejects an unregistered prefix.
- **Never reuse 201004, 201005, 201006 or 201010.** They were the original queue codes before `510b7540` moved them to 202017–202020.
- Also move `215001 session_turn_not_found` and `215002 session_step_not_found` from the deleted `infra/sessioncontext` into this contract, and re-point the `"215"` entry in `prefixes.json` to this contract. This is needed because `ReadResult`/`ListSteps`/`ReadStep` merged here.
- Referenced but still owned by agentrun: 202001, 202004–202016.

---

## 9. Gaps found while reading (decide or confirm while implementing)

1. **No slot-free notification in agentrun.** §11 item 12 assumes agentrun notifies when a slot frees. The step-1 agentrun only has `ErrTurnLimit` and `Input.Queued`. Use the old DB-count admission (§4.3 step 1) and refill on every turn end and delete. Alternatively, add a callback to agentrun first.
2. **`session.failed` does not complete the turn.** The step-1 agentrun's `exitSession` releases the slot and emits only `session.failed`. Old code relied on the send job's error path, which does not cover a mid-turn crash. This module must fail the running turn itself (§4.5 step 9).
3. **Completion turn ID versus event retention.** B20 reads the completion turn ID from the `completion_seq` event, and `MarkCompletionRead` verifies against the `turn.completed` event, but B21 purges events after about a day. PROPOSED: the purge never deletes a session's `completion_seq` event.
4. **`LaunchPart` has no `WritableDirs` or `DisableNativeMemory`.** Old memory needed both (OLD-AC `runtime.go buildLaunch`). Decide in step 4 whether to add them; phase 1 keeps Claude's native memory on (B7).
5. **Proto break reaches TS.** `agent_session.proto` and `delegation.proto` import messages changed here. Plan the TS mapper edits so `pnpm typecheck` passes.
6. **Child archive state.** Pushes and summaries only exist for main sessions. Make sure title, completion and last-sent writes on children do not trigger list pushes (children are not in the list).
