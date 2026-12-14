# Documentation Index

Read the authoritative specs at the top level of `docs/` first. Do **not** treat `docs/archive/` as current implementation truth.

## Authoritative Specs

| Document                                             | Scope                                                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [architecture.md](architecture.md)                   | Overall architecture, global vocabulary (§9.8), daemon & frontend conventions, error/response/status-code rules                       |
| [server-design.md](server-design.md)                 | Authoritative cloud server architecture (Hertz gateway, Kitex services, Postgres, `GO-SRV-*` rules; overrides `architecture.md` §9.4) |
| [design.md](design.md)                               | UI/UX design system, shared compositions, tokens, Storybook and browser verification criteria                                         |
| [product-shape.md](product-shape.md)                 | Product shape, single-entry assistant, worker hierarchy, and session constraints                                                      |
| [business-layer-design.md](business-layer-design.md) | Local daemon business layer module boundaries and baseline schema                                                                     |
| [status-codes.md](status-codes.md)                   | Auto-generated business status code registry (`make gen-codes`)                                                                       |

## Subdirectories

- **[domains/](domains/)**: Per-domain design specs (`cloud-agent`, `memory`, `delegation`, `github`, `im`, `resource`, `session-sink`, `task-board`).
- **[archive/](archive/)**: Completed plans, migrations, UI ports, and historical verification logs. Kept for historical traceability only.
