# Step 6: Frontend Rework — Plan & Progress Log

## Scope

Align the desktop frontend (`packages/data-service`, `packages/ui`, `packages/features/{conversation-list,conversation,memory,settings}`, `apps/desktop`) with the rebuilt Steps 2–5 daemon business layer:

1. Single unified session data source (`AgentConversationService`) for main conversations, preset-agent subtasks, and depth-2 subtasks.
2. Segmented main conversation list (`pinned`, `recent`, `archived` with pagination) + server-side `SearchConversations` + per-conversation version-based push merging.
3. Atomic `CreateConversation` with first message `item` (B16).
4. 2-level delegation subtasks panel (`depth`, `runningChildren`, `root_session` approval scope).
5. Settings → Agents panel (`router` instructions-only editor + preset agent CRUD/archive/restore + skills binding).
6. Per-agent Markdown memory page over `AgentMemoryService` (agent selector starting with `router`, tree, search, document editing, create, trash & restore, clear; dreaming UI removed).

## Progress Log

- **`packages/data-service`**:
  - Added `agent-data/` (`IAgentDataService`, `AgentDataService`, mapper + tests) over `AgentService` and `SkillService` agent-skill bindings; registered in `register.ts` and exported from `index.ts`.
  - Rebuilt `memory-data/` (`IMemoryDataService`, `MemoryDataService`, mapper + tests) over `AgentMemoryService` (removed dreaming stubs/types).
  - Updated `agent-conversation-data/`: added `listConversationsSegment`, `searchConversations`, 3-segment `listConversations` with `nextCursors`, and atomic `createConversation` with optional `item?: SubmitItem`.
- **`packages/ui`**:
  - Extended `SubtaskItemView` and `SubtasksPanel` with `depth` indentation and `runningChildren` badge.
- **`packages/features/conversation-list`**:
  - Fixed `handleListPush` to merge per-conversation by `version` (`listSeq`) instead of dropping pushes with `listSeq: 0`.
  - Added `recentConversations`, `hasMoreRecent`, `hasMoreArchived`, `showMoreRecent()`, paginated `showMoreArchived()`, and server-side `searchConversations` merging.
  - Updated `ConversationSidebarSections` to render `Recent` directly when no folder projects exist (removed dead "Add project" fallback) and removed the dead `fork` action from `ConversationSidebarRows`.
- **`packages/features/conversation`**:
  - Updated `submitDraft` to pass `item` atomically to `createConversation`.
  - Removed the `ownerKind === 'agent'` unavailable guard in `EmbeddedThreadView` so all subtasks stream from `AgentConversationService`.
  - Subscribed to both depth-1 (`parent.id === conversationId`) and depth-2 (`rootSessionId === conversationId`) `delegation_task.updated` pushes and passed `depth` / `runningChildren` to `SubtasksPanel`.
- **`packages/features/memory`**:
  - Rebuilt `IMemoryModel`, `IMemoryService`, `MemoryService`, `MemoryPage`, and subviews on `IAgentDataService` + `IMemoryDataService`; deleted dreaming panels (`memory-dreaming-panel.tsx`, `memory-settings-dialog.tsx`).
- **`packages/features/settings`**:
  - Added `'agents'` section to `SettingsSectionId`, `SettingsService`, `SettingsModal`, `SettingsNav`, and built `SettingsAgentsPanel` (`router` instructions-only editor + preset agents + skills + archived restore).
- **Verification**:
  - `make gen-index`, `pnpm format`, `pnpm lint` (biome + arch-check + gen-index + gen-codes + check-fatal-reasons), `pnpm typecheck` (all 13 packages including `apps/desktop`), `pnpm test` (all 11 test packages), `pnpm test:boundaries` all passed.

## Notes for Step 7 (Switchover & Cleanup)

- Frontend is now completely aligned with Steps 2–5 protos and ready for Step 7 clean-start switchover, legacy test/proto cleanup, `docs/architecture.md` §9.8 glossary updates, and removal of `docs/business-layer-handoff/`.
