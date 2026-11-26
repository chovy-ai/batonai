# infra/im

Platform-neutral transport and QR registration runtime for external IM bots.

## Vocabulary

- `platform`: `feishu`, `scripted` (dev builds only).
- `runtime_status`: `stopped`, `connecting`, `connected`, `reconnecting`, `failed`.
- `chat_type`: `p2p`, `group`.
- `message_kind`: `markdown_card`, `interaction_card`, `plain_text`.
- `media_kind`: `image`, `file`.

## Rules

- Zero business concepts: `infra/im` does not import `modules/*`, `agentrun`, or SQL tables.
- Per-bot `BotSink` and per-registration `RegistrationSink` are supplied by callers (§9.3.6).
- `Manager` implements `lifecycle.Runner` + `lifecycle.Stopper`. Calling `StartBot` before `Running` only records desired state without blocking daemon startup.
- Every network operation asserts `!store.InWriteTx(ctx)`.
