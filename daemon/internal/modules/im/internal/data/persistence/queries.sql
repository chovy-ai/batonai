-- name: CreateIMBot :exec
INSERT INTO im_bot (
  id, agent_id, platform, name, enabled, app_key, bot_external_id,
  credentials_enc, default_cwd, group_trigger_mode, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: GetIMBot :one
SELECT id, agent_id, platform, name, enabled, app_key, bot_external_id,
       credentials_enc, default_cwd, group_trigger_mode, created_at, updated_at
FROM im_bot
WHERE id = ?;

-- name: ListIMBots :many
SELECT id, agent_id, platform, name, enabled, app_key, bot_external_id,
       credentials_enc, default_cwd, group_trigger_mode, created_at, updated_at
FROM im_bot
ORDER BY created_at DESC, id DESC;

-- name: ListIMBotsByAgent :many
SELECT id, agent_id, platform, name, enabled, app_key, bot_external_id,
       credentials_enc, default_cwd, group_trigger_mode, created_at, updated_at
FROM im_bot
WHERE agent_id = ?
ORDER BY created_at DESC, id DESC;

-- name: ListEnabledIMBots :many
SELECT id, agent_id, platform, name, enabled, app_key, bot_external_id,
       credentials_enc, default_cwd, group_trigger_mode, created_at, updated_at
FROM im_bot
WHERE enabled = 1
ORDER BY created_at ASC, id ASC;

-- name: UpdateIMBot :exec
UPDATE im_bot
SET agent_id = ?,
    name = ?,
    app_key = ?,
    bot_external_id = ?,
    credentials_enc = ?,
    default_cwd = ?,
    group_trigger_mode = ?,
    updated_at = ?
WHERE id = ?;

-- name: SetIMBotEnabled :exec
UPDATE im_bot
SET enabled = ?, updated_at = ?
WHERE id = ?;

-- name: UpdateIMBotExternalID :exec
UPDATE im_bot
SET bot_external_id = ?, updated_at = ?
WHERE id = ?;

-- name: DeleteIMBot :execrows
DELETE FROM im_bot WHERE id = ?;

-- name: CreateIMBinding :exec
INSERT INTO im_binding (
  id, bot_id, chat_type, binding_key, chat_id, session_id,
  delivered_seq, archived_at, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?);

-- name: GetIMBinding :one
SELECT id, bot_id, chat_type, binding_key, chat_id, session_id,
       delivered_seq, archived_at, created_at, updated_at
FROM im_binding
WHERE id = ?;

-- name: GetActiveIMBindingByRoute :one
SELECT id, bot_id, chat_type, binding_key, chat_id, session_id,
       delivered_seq, archived_at, created_at, updated_at
FROM im_binding
WHERE bot_id = ? AND binding_key = ? AND archived_at IS NULL;

-- name: GetIMBindingBySession :one
SELECT id, bot_id, chat_type, binding_key, chat_id, session_id,
       delivered_seq, archived_at, created_at, updated_at
FROM im_binding
WHERE session_id = ?;

-- name: ListIMBindingsByBot :many
SELECT id, bot_id, chat_type, binding_key, chat_id, session_id,
       delivered_seq, archived_at, created_at, updated_at
FROM im_binding
WHERE bot_id = ? AND (? = 1 OR archived_at IS NULL)
ORDER BY updated_at DESC, id DESC;

-- name: ListActiveIMBindings :many
SELECT id, bot_id, chat_type, binding_key, chat_id, session_id,
       delivered_seq, archived_at, created_at, updated_at
FROM im_binding
WHERE archived_at IS NULL
ORDER BY updated_at DESC, id DESC;

-- name: AdvanceIMBindingDeliveredSeq :exec
UPDATE im_binding
SET delivered_seq = CASE WHEN delivered_seq < ? THEN ? ELSE delivered_seq END,
    updated_at = ?
WHERE id = ?;

-- name: ArchiveIMBinding :execrows
UPDATE im_binding
SET archived_at = ?, updated_at = ?
WHERE id = ? AND archived_at IS NULL;

-- name: InsertIMInboundDedupIgnore :execrows
INSERT OR IGNORE INTO im_inbound_dedup (
  bot_id, external_message_id, claim_token, received_at, processed_at
) VALUES (?, ?, ?, ?, NULL);

-- name: TakeoverStaleIMInboundDedup :execrows
UPDATE im_inbound_dedup
SET claim_token = ?, received_at = ?
WHERE bot_id = ? AND external_message_id = ? AND processed_at IS NULL AND received_at <= ?;

-- name: MarkIMInboundDedupProcessed :exec
UPDATE im_inbound_dedup
SET processed_at = ?
WHERE bot_id = ? AND external_message_id = ? AND claim_token = ?;

-- name: ReleaseIMInboundDedup :exec
DELETE FROM im_inbound_dedup
WHERE bot_id = ? AND external_message_id = ? AND claim_token = ? AND processed_at IS NULL;

-- name: PruneIMInboundDedup :exec
DELETE FROM im_inbound_dedup
WHERE received_at < ?;

-- name: CountIMPendingMessages :one
SELECT COUNT(*) FROM im_pending_message WHERE binding_id = ?;

-- name: EnqueueIMPendingMessage :exec
INSERT INTO im_pending_message (id, binding_id, payload_json, created_at)
VALUES (?, ?, ?, ?);

-- name: PeekIMPendingMessage :one
SELECT id, binding_id, payload_json, created_at
FROM im_pending_message
WHERE binding_id = ?
ORDER BY created_at ASC, id ASC
LIMIT 1;

-- name: DeleteIMPendingMessage :exec
DELETE FROM im_pending_message WHERE id = ?;

-- name: ClearIMPendingMessages :exec
DELETE FROM im_pending_message WHERE binding_id = ?;

-- name: CreateIMTurnDelivery :exec
INSERT INTO im_turn_delivery (
  turn_id, binding_id, trigger_message_id, trigger_thread_id, trigger_sender_id,
  reply_message_ref, phase, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: GetIMTurnDelivery :one
SELECT turn_id, binding_id, trigger_message_id, trigger_thread_id, trigger_sender_id,
       reply_message_ref, phase, created_at, updated_at
FROM im_turn_delivery
WHERE turn_id = ?;

-- name: UpdateIMTurnDeliveryReply :exec
UPDATE im_turn_delivery
SET reply_message_ref = ?, phase = ?, updated_at = ?
WHERE turn_id = ?;

-- name: SettleIMTurnDelivery :exec
UPDATE im_turn_delivery
SET reply_message_ref = CASE WHEN ? <> '' THEN ? ELSE reply_message_ref END,
    phase = 'settled',
    updated_at = ?
WHERE turn_id = ?;

-- name: ListUnsettledIMTurnDeliveriesByBinding :many
SELECT turn_id, binding_id, trigger_message_id, trigger_thread_id, trigger_sender_id,
       reply_message_ref, phase, created_at, updated_at
FROM im_turn_delivery
WHERE binding_id = ? AND phase <> 'settled'
ORDER BY created_at ASC, turn_id ASC;

-- name: CreateIMInteractionMsg :exec
INSERT INTO im_interaction_msg (
  interaction_id, binding_id, external_message_ref, resolved_at, created_at
) VALUES (?, ?, ?, NULL, ?);

-- name: GetIMInteractionMsg :one
SELECT interaction_id, binding_id, external_message_ref, resolved_at, created_at
FROM im_interaction_msg
WHERE interaction_id = ?;

-- name: ResolveIMInteractionMsg :exec
UPDATE im_interaction_msg
SET resolved_at = ?
WHERE interaction_id = ? AND resolved_at IS NULL;

-- name: ListPendingIMInteractionMsgsByBinding :many
SELECT interaction_id, binding_id, external_message_ref, resolved_at, created_at
FROM im_interaction_msg
WHERE binding_id = ? AND resolved_at IS NULL
ORDER BY created_at ASC;
