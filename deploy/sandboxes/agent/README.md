# BatonAI Agent Sandbox (`deploy/sandboxes/agent/`)

Base `agent` template (`batonai-agent`, default) for deploying BatonAI's coding-agent sandbox (`sandboxes/cmd/agent` + stateless `daemon/cmd/executor`) on **Agent37 Cloud** ([docs/architecture.md §9.11](../../../docs/architecture.md#911-沙箱-sandboxes2026-12-13-确认方案阶段-14-已实施), [docs/domains/cloud-agent-design.md](../../../docs/domains/cloud-agent-design.md)).

> For the multi-template catalog layout and unified `build.sh` / `verify.sh` commands, see [`deploy/sandboxes/README.md`](../README.md). `build-agent37.sh` and `verify-agent37.sh` in this directory are kept as compatibility wrappers targeting `--template agent`.

## Agent37 Design Constraints

- **Persistent volume masking**: Agent37 bind-mounts an empty persistent volume at `/home/node` at runtime. Anything baked into `/home/node` during `docker build` is hidden. All binaries (`agent-sandbox`, `executor`) and global npm CLIs (`@anthropic-ai/claude-code`, `@openai/codex`) are installed under `/usr/local`, while `BATONAI_SANDBOX_HOME` is set to `/home/node/batonai`.
- **Privilege split**: only `agent-sandbox` runs as root. The executor, its process supervisor and every agent process (Claude Code, Codex and the commands they run) run as `node` (uid `1000`, `BATONAI_SANDBOX_RUN_AS`; Claude Code refuses root) with no `sudo` and no `BATONAI_*` secrets. The sandbox token, control key (`/home/node/batonai/sandbox/credentials`, written on first start) and `disk_id` are root-only; the executor's data (`/home/node/batonai/daemon`) belongs to `node`; `/home/node` and `/home/node/batonai` are `root 0755` so they cannot be renamed away. The executor talks to `agent-sandbox` only over a socket pair it inherits as descriptor 3 (no socket file, nothing another `node` process can connect to) and marks itself non-dumpable so other `node` processes cannot ptrace it or read its `/proc` entries. `verify-agent37.sh` checks this split. Tools agents need must be preinstalled in the image.
- **Dual edge + sandbox auth**: Agent37's edge (`https://{instanceId}.agent37.app`) authenticates `X-Agent37-Key: <AGENT37_API_KEY>` and forwards `Authorization: Bearer <BATONAI_SANDBOX_CONTROL_KEY>` unchanged to `agent-sandbox`.
- **PID 1 entrypoint**: No `systemd`; `ENTRYPOINT ["/usr/local/bin/agent-sandbox"]` binds `0.0.0.0:8080` and supports cold-start re-entry cleanly.

## 1. Local Docker Smoke Test

Build the local `linux/amd64` image:

```bash
./deploy/sandboxes/agent/build-agent37.sh --local
```

Run the container. Without a reachable BatonAI server it keeps retrying registration, but `SandboxService` still answers, which is all this smoke test needs. For an end-to-end run, point `BATONAI_SERVER_URL` at a BatonAI server and use a sandbox token that server issued.

```bash
docker run --rm -p 18080:8080 \
  -e BATONAI_SERVER_URL=http://host.docker.internal:8080 \
  -e BATONAI_SANDBOX_TOKEN=local-token \
  -e BATONAI_SANDBOX_CONTROL_KEY=local-control-key \
  batonai-agent-sandbox:local
```

Verify control calls (`sandboxserver` is the `SandboxService` control CLI from `make build-devtools`):

```bash
make build-devtools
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

Pick a BatonAI server reachable from Agent37 over HTTPS (a dev or staging server) and a sandbox token it issued. The script only waits for `SandboxService.GetStatus` and checks the image layout, so an unreachable server still lets it pass; registration is then just retried.

Run the smoke script against Agent37's VM tier, the default since 2026-12-16 (`instance_type: vm` in `template.yaml`; the gVisor `default` tier cannot mount filesystems, and the memory working copy needs FUSE). Pass `--type default` only to compare against gVisor:

```bash
AGENT37_API_KEY="sk_live_..." \
BATONAI_SERVER_URL="https://<batonai-server>" \
BATONAI_SANDBOX_TOKEN="<token issued by that server>" \
./deploy/sandboxes/agent/verify-agent37.sh
```
