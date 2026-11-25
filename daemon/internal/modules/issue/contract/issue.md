# issue

`daemon/internal/modules/issue` owns the task-board issues, status catalog, labels, threaded comments, file attachments, activity audit log, Multica-aligned automatic execution triggers, worktree-isolated agent runs, and the `batonai_issue` MCP tool surface.

## Vocabulary

- **Status categories** (`issue_status.category`): `unstarted`, `started`, `done`, `closed`.
- **Built-in status keys**: `backlog`, `todo`, `in_progress`, `in_review`, `blocked`, `done`, `cancelled`.
- **Priorities** (`issue.priority`): `urgent`, `high`, `medium`, `low`, `none`.
- **Actor / author kinds**: `user`, `agent`, `system`; **assignee kinds**: `user`, `agent`.
- **Task statuses** (`issue_task.status`): `queued`, `preparing`, `running`, `completed`, `failed`, `cancelled`.
- **Trigger kinds** (`issue_task.trigger_kind`): `assign`, `status`, `comment`, `manual`, `rerun`.
- **Stream topics**:
  - `issues`: `issue.summaries`, `issue.deleted`
  - `issue:<issue_id>`: `issue.updated`, `issue_comment.created`, `issue_comment.updated`, `issue_comment.deleted`, `issue_activity.created`, `issue_task.updated`
  - `issue_task:<task_id>`: `issue_task.events`

## Error codes (`207xxx`)

- `207001`–`207020`: see constants in `issue.go`.

## Key invariants

- `backlog` is parked: assigning an agent or creating an issue in `backlog` does not auto-enqueue a task; moving out of `backlog` into a non-terminal status enqueues one.
- Comments on an agent-assigned issue always wake the agent (steer if running with enqueue fallback on turn race, coalesce if queued, enqueue to resume session if idle).
- Moving to `done`/`cancelled`/`backlog` or archiving cancels queued/preparing tasks and interrupts running tasks unless initiated by the running task itself (`callerTaskID`).
- `status_revision` increments only on status changes so editing title/description/labels/files never suppresses the automatic `in_progress -> in_review` completion transition.
- Attachments use `infra/filestore` inside the same SQLite transaction (`Release` + `Retain` on replace, immediate `Release` on comment soft-delete or issue delete).
