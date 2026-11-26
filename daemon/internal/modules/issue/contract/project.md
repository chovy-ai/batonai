# project (embedded in `modules/issue`)

Task-board projects and their bound local directory resources live as a sub-domain inside `daemon/internal/modules/issue` (separate from `agentconversation`'s `conversation_project` folder bookmarks).

## Vocabulary

- **Statuses** (`project.status`): `backlog`, `planned`, `active`, `paused`, `completed`, `cancelled`.
- **Priorities** (`project.priority`): `urgent`, `high`, `medium`, `low`, `none`.
- **Lead kinds** (`lead_kind`): `user`, `agent`.
- **Resource kinds** (`project_resource.kind`): `local_directory`.
- **Execution modes** (`project_resource.execution_mode`): `worktree`, `in_place`.
- **Stream topic**: `projects` (`project.summaries`, `project.deleted`).

## Error codes (`208xxx`)

- `208001 project_not_found`
- `208002 project_archived`
- `208003 invalid_project_title`
- `208004 invalid_project_status`
- `208005 project_resource_not_found`
- `208006 project_resource_path_used`
- `208007 invalid_project_resource_path`
- `208008 invalid_project_execution_mode`
- `208009 project_worktree_requires_git`
- `208010 invalid_project_priority`
- `208011 project_lead_unavailable`
