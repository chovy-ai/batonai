# Memory Module Contract (`daemon/internal/modules/memory/contract`)

Implements the local memory architecture specified in `docs/memory-design.md`.

## Vocabulary

- `memory_store`: one plain-file directory under `<data>/<owner>/memory/` with sibling platform metadata in `<data>/<owner>/.memory/`.
- `owner_kind`: `user` | `repository` | `agent`.
- `owner_id`:
  - `user`: `local` in single-user local mode.
  - `agent`: preset agent definition ID.
  - `repository`: normalized GitHub repository address `github.com/<owner>/<repo>` (lowercase, without `.git`).
- `attach`: exposing a memory store's directory to a session and recording `<owner>/.memory/sessions/<session_id>.json`.
- `MEMORY.md`: entry file maintained by dreaming, injected (bounded) at session start.
- `notes/`: immediate user guidance written by sessions, injected in full at start and via `<system-reminder>` on subsequent turns.
- `marks/`: daily files `marks/<YYYY-MM-DD>.md` appended by `memory_mark` and consumed by dreaming.
- `seen`: per-session map of relative file paths to SHA-256 digests in `<data>/sessions/<session_id>/memory_state.json`.
- `dreaming`: scheduled daily consolidation run serialized globally via `asyncjobqueue`.
