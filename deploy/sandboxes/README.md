# BatonAI Cloud Sandbox Templates (`deploy/sandboxes/`)

Multi-template catalog, container images, build/publish scripts, and live verification runbooks for BatonAI cloud sandboxes ([docs/architecture.md §9.11](../../docs/architecture.md#911-沙箱-sandboxes2026-12-13-确认方案阶段-14-已实施), [docs/domains/cloud-agent-design.md](../../docs/domains/cloud-agent-design.md)).

## Directory Layout

Each subdirectory under `deploy/sandboxes/<id>/` defines one independent sandbox configuration via a declarative `template.yaml` and its `Dockerfile`:

```text
deploy/sandboxes/
├── templates.py            # Zero-dep catalog validator, query helper, and CI matrix generator
├── build.sh                # Unified builder/publisher (builds Go binaries once, builds 1 or all templates)
├── verify.sh               # Unified Agent37 live smoke test driven by template.yaml
└── agent/                  # Base agent sandbox template (default, batonai-agent)
    ├── template.yaml
    ├── Dockerfile
    ├── README.md
    ├── build-agent37.sh    # Compatibility wrapper → ../build.sh --template agent
    └── verify-agent37.sh   # Compatibility wrapper → ../verify.sh --template agent
```

> All deployment/image artifacts stay under `deploy/sandboxes/` so the top-level Go module `sandboxes/` remains pure Go.

## Configured Templates

| ID      | Agent37 Template | Default | Tags           | Included Toolchains                                             |
| ------- | ---------------- | ------- | -------------- | --------------------------------------------------------------- |
| `agent` | `batonai-agent`  | yes     | `node`, `base` | Node.js 24, git, gh, ripgrep, Python 3, Claude Code, Codex CLIs |

## Agent37 Runtime Constraints

Every template `Dockerfile` must preserve these Agent37 invariants:

- **Persistent volume masking**: `/home/node` is bind-mounted over with an empty persistent volume at runtime. All binaries (`agent-sandbox`, `executor`), SDKs, and global CLI packages (`claude`, `codex`) MUST be installed under `/usr/local`.
- **Non-root user**: Runs as `node` (uid `1000`) with passwordless `sudo`.
- **PID 1 entrypoint**: `ENTRYPOINT ["/usr/local/bin/agent-sandbox"]`, `EXPOSE 8080`, `BATONAI_SANDBOX_HOME=/home/node/batonai`.

## Usage

### List and Validate Templates

```bash
./deploy/sandboxes/build.sh --list
python3 deploy/sandboxes/templates.py validate
```

### Local Docker Build

```bash
# Build a single template locally
./deploy/sandboxes/build.sh --local --template agent

# Build all configured templates (Go binaries are compiled once and reused)
./deploy/sandboxes/build.sh --local --all
```

### Publish to Agent37

Via GitHub Actions (recommended): [`.github/workflows/deploy-sandbox-agent37.yml`](../../.github/workflows/deploy-sandbox-agent37.yml) automatically builds Go binaries once and runs a matrix publish for every template whose `deploy/sandboxes/<id>/**` changed (or all templates when shared Go code under `sandboxes/`, `daemon/`, `shared/` changes). Manual `workflow_dispatch` accepts `templates` (`all` or comma-separated IDs).

Locally via CLI:

```bash
export AGENT37_API_KEY="sk_live_..."
./deploy/sandboxes/build.sh --push --template agent
./deploy/sandboxes/build.sh --push --all
```

### Live Verification on Agent37

```bash
AGENT37_API_KEY="sk_live_..." \
BATONAI_SERVER_URL="https://<your-tunnel-host>" \
./deploy/sandboxes/verify.sh --template agent
```

## Adding a New Sandbox Configuration

1. Create `deploy/sandboxes/<new-id>/template.yaml` (`id` must match the directory name, unique `agent37.template_name`, `is_default: false`).
2. Add `deploy/sandboxes/<new-id>/Dockerfile` obeying the `/usr/local` and `node` uid 1000 constraints above.
3. Validate with `python3 deploy/sandboxes/templates.py validate` and `go test ./server/internal/core/modules/sandbox/...`.
4. Push to `main`:
   - `deploy-sandbox-agent37.yml` detects `deploy/sandboxes/<new-id>/**` and publishes the new template to Agent37.
   - `deploy-server.yml` detects `deploy/sandboxes/*/template.yaml` and bakes the updated catalog into `/etc/batonai/sandboxes/` inside `batonai-core`.

## Server Integration

`server/cmd/core` automatically loads `template.yaml` manifests from `BATONAI_SANDBOX_TEMPLATES_DIR` (`/etc/batonai/sandboxes` in Docker, or `deploy/sandboxes` locally) and exposes them through:

- `GET /v1/sandbox-templates` (`CloudSandboxService.ListSandboxTemplates`)
- `POST /v1/sandboxes` with `template` set to a catalog `id` or vendor template name (validated against the catalog; empty selects the default template).
