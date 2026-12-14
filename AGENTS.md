# BatonAI

BatonAI is a polyglot monorepo combining a cloud Go backend (`server`), cloud sandbox executors (`sandboxes`), a local Go daemon (`daemon`), and an Electron + React/TypeScript desktop frontend (`frontend`).

**Progressive disclosure — read only the domain guide you need**:

1. Pick the target directory from the table below and scope your grep/search to that directory.
2. Read the owning directory's `AGENTS.md` for domain rules and its auto-generated **Module index**.
3. **Look for the interface before the code**: read the contract first (`contract/`, `<module>.go`, or `<module>/contract/*.interface.ts`); enter implementation directories (`internal/`, `<module>impl/`) only when changing or debugging.

## Repository Map & Grep Routing

| Directory    | Responsibility                                                                                      | Grep scope for                                                                          | Domain guide & index                                             | Verification                            |
| ------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------- |
| `frontend/`  | Desktop app (`apps/`) + TS layers (`packages/`) + test fixtures (`samples/`)                        | UI, views, MobX, frontend services (skip `frontend/packages/proto/src/` generated code) | [frontend/AGENTS.md](frontend/AGENTS.md)                         | `pnpm check`                            |
| `server/`    | Cloud backend (Hertz gateway + Kitex `core` services, PostgreSQL)                                   | Cloud HTTP/RPC APIs, server business logic (skip `server/gen/`)                         | [server/AGENTS.md](server/AGENTS.md)                             | `make check-server`                     |
| `daemon/`    | Local Go daemon (SQLite, coding-agent providers, local Connect/WS)                                  | Local execution, daemon modules & infra                                                 | [daemon/AGENTS.md](daemon/AGENTS.md)                             | `make check-daemon`                     |
| `sandboxes/` | Cloud sandbox executor (`cmd/agent`, daemon proxy)                                                  | Sandbox runtime & server reporting                                                      | [sandboxes/AGENTS.md](sandboxes/AGENTS.md)                       | `make check-sandboxes`                  |
| `shared/`    | Stateless cross-module Go packages (`errs`, `envelope`, `handshake`, `logging`, `buildinfo`, `gen`) | Shared Go contracts, errors, handshake                                                  | —                                                                | `make check`                            |
| `proto/`     | Single source of truth for all RPC/HTTP APIs (Protobuf)                                             | Schema & endpoint changes (edit here, never generated dirs)                             | [docs/server-design.md](docs/server-design.md#12-idl-和代码生成) | `pnpm gen:proto && pnpm breaking:proto` |
| `deploy/`    | Cloud infrastructure & releases (Docker, TKE Helm, Lighthouse Compose, scripts)                     | Dockerfiles, K8s/Helm, nginx, release scripts                                           | [deploy/AGENTS.md](deploy/AGENTS.md)                             | —                                       |
| `docs/`      | Authoritative specs (`architecture.md`, `server-design.md`, `design.md`, `domains/`) + `archive/`   | Design specs (**ignore `docs/archive/`** for current rules)                             | [docs/README.md](docs/README.md)                                 | —                                       |
| `tools/`     | Engineering toolchain (`devtools/`, `scripts/`, `biome-plugins/`, `deadcode.yaml`)                  | `goarch`, `batonctl`, `arch-check`, scaffolds, deadcode                                 | —                                                                | `make check` / `pnpm test:boundaries`   |

## Cross-Cutting Rules

- **Branches**: always named `codex/<summary>`.
- **Vocabulary**: one meaning, one word. Before adding a status, type, event name or field name, check [docs/architecture.md §9.8](docs/architecture.md#98-全局词汇表2026-11-20-确认) and use an existing word. Values and JSON keys are lowercase `snake_case`; event names are `object.past-tense`. Owning module constants are authoritative, documented in `<module>.md` next to the contract. When a word differs from chovy-multica, ask the user first.
- **Solution design**: design a module from its horizontal cross-section, not by slicing one feature from top to bottom. List all callers and responsibilities at the module's layer first, derive capabilities and interfaces from that, and only then wire each feature.
- **Go modules stay pure Go**: `server`, `daemon`, `sandboxes`, `shared`, and `tools/devtools` are independent Go modules. Across layers and modules, depend only on contracts, never on implementations. Contracts never reference proto types. Wrap Go errors with `fmt.Errorf("what was being done: %w", err)` starting with a lowercase verb.
- **API contracts**:
  - **Idempotency**: commands are not idempotent by default (no client request ID, no stored receipt); design idempotency only when explicitly required ([§4.3](docs/architecture.md#43-connect-和-websocket-的分工)).
  - **Response body**: every business Connect method of the daemon and every public endpoint of the cloud server returns `{code, msg, trace_id, data}` (internal Kitex calls use `BizStatusError`). Business failures are returned as normal responses; frontend checks `code === 0` ([§3.1](docs/architecture.md#31-返回体2026-11-20-确认)).
  - **Business status codes**: 6-digit integers segmented by owner/module. Register new prefixes in `shared/errs`; define errors with `errs.New(code, reason, description)` in the module's contract; never change or reuse a code; run `make gen-codes`. Put diagnostics in logs indexed by `trace_id`, never in response bodies ([§3.2](docs/architecture.md#32-业务状态码2026-11-20-确认)).
- **Proto changes**: run `pnpm gen:proto` (= `make gen`; needs protoc 37.0) and `pnpm breaking:proto` (`*_internal.proto` exempt). Commit generated code.
- **Module docs & index**: module comments state inputs, outputs, errors, concurrency, and side effects. Run `make gen-index` after adding or renaming any Go or TS contract (updates each domain's `AGENTS.md`).
- **Troubleshooting**: read code and tests first, write down data/state flow and verifiable hypotheses, locate the first wrong state, explain root cause/scope/plan, make the smallest fix, then report verification results and uncovered risks.
- **Formatting, linting & hooks**: run `make fmt` or `pnpm format` before lint. For lint errors, check `pnpm biome explain <rule>` or golangci-lint docs; ask the user before changing rules/thresholds or adding suppressions (single-line suppression with rule + reason, see [§7.9](docs/architecture.md#79-第三方检查规则2026-11-18-确认)). Keep lefthook checks when committing. Run `make check` after Go changes and `pnpm check` after TS changes.
