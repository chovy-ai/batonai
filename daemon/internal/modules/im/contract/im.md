# modules/im

`modules/im` owns external IM bot configuration, QR onboarding, and bidirectional chat-to-agent session bridging.

## Vocabulary

- `im_bot`: persistent IM bot record bound to an agent definition, with AES-256-GCM sealed credentials (`purpose = "im_bot:" + bot_id`).
- `im_binding`: mapping between `(bot_id, binding_key)` and an `agent_session_id`. `binding_key` is `chat_id` for direct messages and regular group chats, or `chat_id + ":" + thread_id` for topic threads.
- `im_inbound_dedup`: two-phase idempotency claim keyed by `(bot_id, external_message_id)`.
- `im_pending_message`: bounded per-binding FIFO queue (max 20) holding inbound messages received while the bound session is busy.
- `im_turn_delivery`: per-turn outbound state linking a `turn_id` to its originating IM message, active reply card `message_ref`, and terminal `phase` (`pending` / `streaming` / `settled`).
- `im_interaction_msg`: mapping between a pending `interaction_id` and its sent interactive card `message_ref` + `chat_id` for bidirectional desktop/IM resolution.

## Stream Events (`topic = "im"`)

- `im_bot.updated`
- `im_bot.deleted`
- `im_bot.status_updated`
- `im_binding.updated`
