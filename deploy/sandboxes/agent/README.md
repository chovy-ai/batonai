# BatonAI Agent Sandbox (`deploy/sandboxes/agent/`)

Base `agent` template (`batonai-agent`, default) for deploying BatonAI's coding-agent sandbox (`sandboxes/cmd/agent` + stateless `daemon/cmd/executor`) on **Agent37 Cloud** ([docs/architecture.md §9.11](../../../docs/architecture.md#911-沙箱-sandboxes2026-12-13-确认方案阶段-14-已实施), [docs/domains/cloud-agent-design.md](../../../docs/domains/cloud-agent-design.md)).

> For the multi-template catalog layout and unified `build.sh` / `verify.sh` commands, see [`deploy/sandboxes/README.md`](../README.md). `build-agent37.sh` and `verify-agent37.sh` in this directory are kept as compatibility wrappers targeting `--template agent`.

## Agent37 Design Constraints

- **Persistent volume masking**: Agent37 bind-mounts an empty persistent volume at `/home/node` at runtime. Anything baked into `/home/node` during `docker build` is hidden. All binaries (`agent-sandbox`, `executor`) and global npm CLIs (`@anthropic-ai/claude-code`, `@openai/codex`) are installed under `/usr/local`, while `BATONAI_SANDBOX_HOME` is set to `/home/node/batonai`.
- **Non-root user**: Runs as `node` (uid `1000`, matching `/home/node` ownership and Claude Code CLI non-root requirements) with passwordless `sudo`.
- **Dual edge + sandbox auth**: Agent37's edge (`https://{instanceId}.agent37.app`) authenticates `X-Agent37-Key: <AGENT37_API_KEY>` and forwards `Authorization: Bearer <BATONAI_SANDBOX_CONTROL_KEY>` unchanged to `agent-sandbox`.
- **PID 1 entrypoint**: No `systemd`; `ENTRYPOINT ["/usr/local/bin/agent-sandbox"]` binds `0.0.0.0:8080` and supports cold-start re-entry cleanly.

## 1. Local Docker Smoke Test

Build the local `linux/amd64` image:

```bash
./deploy/sandboxes/agent/build-agent37.sh --local
```

Start the local fake server in one terminal:

```bash
make build-devtools
./bin/sandboxserver serve --listen 0.0.0.0:19090 --token local-token
```

Run the container in another terminal (macOS Docker Desktop reaches host via `host.docker.internal`):

```bash
docker run --rm -p 18080:8080 \
  -e BATONAI_SERVER_URL=http://host.docker.internal:19090 \
  -e BATONAI_SANDBOX_TOKEN=local-token \
  -e BATONAI_SANDBOX_CONTROL_KEY=local-control-key \
  batonai-agent-sandbox:local
```

Verify control calls:

```bash
./bin/sandboxserver status --url http://127.0.0.1:18080 --control-key local-control-key
```

## 2. Publish Agent37 Workspace Template

### Via GitHub Actions (recommended)

Trigger [`.github/workflows/deploy-sandbox-agent37.yml`](../../../.github/workflows/deploy-sandbox-agent37.yml) manually (`workflow_dispatch`) or push changes to `main`. It reads `secrets.AGENT37_API_KEY` and optional `vars.AGENT37_TEMPLATE_NAME` (default `batonai-agent`).

### Locally via CLI

```bash
export AGENT37_API_KEY="sk_live_..."
./deploy/sandboxes/agent/build-agent37.sh --name batonai-agent --default-port 8080
```

## 3. Live Verification on Agent37 (Stage 6)

Expose a local `sandboxserver` over HTTPS (for example with `cloudflared`):

```bash
./bin/sandboxserver serve --listen 127.0.0.1:19090 --token dev-sandbox-token
cloudflared tunnel --url http://127.0.0.1:19090
```

Run the smoke script against Agent37's default gVisor tier (pass `--type vm` if gVisor hits a syscall incompatibility):

```bash
AGENT37_API_KEY="sk_live_..." \
BATONAI_SERVER_URL="https://<your-tunnel-host>" \
./deploy/sandboxes/agent/verify-agent37.sh
```
