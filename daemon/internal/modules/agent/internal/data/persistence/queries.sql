-- name: CreateAgent :one
INSERT INTO agent (
    id, name, description, avatar, provider, instructions, model, reasoning_effort,
    service_tier, permission_mode, custom_env, custom_args, mcp_config, conversation_starters,
    max_concurrent_tasks, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(name) DO NOTHING
RETURNING *;

-- name: GetAgent :one
SELECT * FROM agent WHERE id = ?;

-- name: ListAgents :many
SELECT * FROM agent WHERE (archived_at IS NOT NULL) = sqlc.arg(archived)
ORDER BY name, id;

-- name: AgentNameUsed :one
SELECT EXISTS(SELECT 1 FROM agent WHERE name = sqlc.arg(name) AND id <> sqlc.arg(id));

-- name: UpdateAgent :one
UPDATE agent SET name = ?, description = ?, avatar = ?, provider = ?, instructions = ?,
    model = ?, reasoning_effort = ?, service_tier = ?, permission_mode = ?, custom_env = ?,
    custom_args = ?, mcp_config = ?, conversation_starters = ?, max_concurrent_tasks = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: SetAgentArchivedAt :one
UPDATE agent SET archived_at = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: SetDisabledRuntimeSkills :one
UPDATE agent SET disabled_runtime_skills = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: CreateSkill :one
INSERT INTO skill (id, name, description, created_at, updated_at)
VALUES (?, ?, ?, ?, ?)
ON CONFLICT(name) DO NOTHING
RETURNING *;

-- name: GetSkill :one
SELECT * FROM skill WHERE id = ?;

-- name: ListSkills :many
SELECT * FROM skill ORDER BY name, id;

-- name: SkillNameUsed :one
SELECT EXISTS(SELECT 1 FROM skill WHERE name = sqlc.arg(name) AND id <> sqlc.arg(id));

-- name: UpdateSkill :one
UPDATE skill SET name = ?, description = ?, content = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: DeleteSkill :execrows
DELETE FROM skill WHERE id = ?;

-- name: ListSkillFiles :many
SELECT * FROM skill_file WHERE skill_id = ? ORDER BY path;

-- name: CreateSkillFile :exec
INSERT INTO skill_file (id, skill_id, path, content, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?);

-- name: UpdateSkillFile :exec
UPDATE skill_file SET content = ?, updated_at = ? WHERE id = ?;

-- name: DeleteSkillFile :exec
DELETE FROM skill_file WHERE id = ?;

-- name: ListAgentSkills :many
SELECT * FROM agent_skill WHERE agent_id = ? ORDER BY skill_id;

-- name: ListAgentSkillsByArchived :many
SELECT agent_skill.* FROM agent_skill JOIN agent ON agent.id = agent_skill.agent_id
WHERE (agent.archived_at IS NOT NULL) = sqlc.arg(archived)
ORDER BY agent_skill.agent_id, agent_skill.skill_id;

-- name: ListSkillAgents :many
SELECT agent_skill.skill_id, agent.id, agent.name
FROM agent_skill JOIN agent ON agent.id = agent_skill.agent_id
ORDER BY agent.name, agent.id;

-- name: AttachSkill :exec
INSERT INTO agent_skill (agent_id, skill_id, created_at) VALUES (?, ?, ?);

-- name: DetachSkill :exec
DELETE FROM agent_skill WHERE agent_id = ? AND skill_id = ?;

-- name: SetAgentSkillEnabled :execrows
UPDATE agent_skill SET enabled = ? WHERE agent_id = ? AND skill_id = ?;

-- name: ListEnabledSkills :many
SELECT skill.* FROM agent_skill JOIN skill ON skill.id = agent_skill.skill_id
WHERE agent_skill.agent_id = ? AND agent_skill.enabled = 1
ORDER BY skill.name, skill.id;

-- name: ListEnabledSkillFiles :many
SELECT skill_file.* FROM agent_skill JOIN skill_file ON skill_file.skill_id = agent_skill.skill_id
WHERE agent_skill.agent_id = ? AND agent_skill.enabled = 1
ORDER BY skill_file.skill_id, skill_file.path;

-- name: TouchAgent :one
UPDATE agent SET updated_at = ? WHERE id = ?
RETURNING *;

-- name: CreateAgentSession :one
INSERT INTO agent_session (id, agent_id, session_id, created_at, updated_at, list_seq, source)
VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *;

-- name: GetAgentSession :one
SELECT * FROM agent_session WHERE id = ? AND agent_id = ?;

-- name: GetAgentSessionByID :one
SELECT * FROM agent_session WHERE id = ?;

-- name: ListAgentSessions :many
SELECT * FROM agent_session WHERE agent_id = ? AND archived = ? AND source = 'chat'
  AND list_seq > sqlc.arg(after_seq)
ORDER BY list_seq DESC;

-- name: AgentSessionListSeq :one
SELECT last_seq FROM agent_session_list_counter WHERE id = 1;

-- name: NextAgentSessionListSeq :one
UPDATE agent_session_list_counter SET last_seq = last_seq + 1 WHERE id = 1 RETURNING last_seq;

-- name: SaveAgentSession :exec
UPDATE agent_session SET title = ?, archived = ?, last_message_preview = ?, updated_at = ?, list_seq = ?
WHERE id = ?;

-- name: DeleteAgentSession :exec
DELETE FROM agent_session WHERE id = ?;

-- name: GetAgentSessionByRuntimeID :one
SELECT * FROM agent_session WHERE session_id = ?;
