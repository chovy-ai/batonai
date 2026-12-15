# Deploy (`deploy/`)

Cloud deployment and infrastructure artifacts for BatonAI (currently serving the 3-tier `server` topology: `nginx` → `hertz-gateway` → `kitex core`). Full runbook in [deploy/README.md](README.md).

## Directory Layout

- `deploy/docker/server.Dockerfile`: multi-stage build for `server/cmd/gateway` and `server/cmd/core`. Build context **must** be the repository root (reads `go.work`, `go.work.sum`, `shared/`, `server/`, `tools/devtools/go.mod`, and `deploy/sandboxes/*/template.yaml` baked into `/etc/batonai/sandboxes/`).
- `deploy/sandboxes/`: multi-template Agent37 Cloud sandbox catalog (`<id>/template.yaml` + `Dockerfile`, currently `agent`), unified build/publish/verify scripts (`build.sh`, `verify.sh`, `templates.py`), and runbook (`README.md`).
- `deploy/k8s/`: Tencent Cloud TKE deployment (`addons/nginx-gateway-fabric-values.yaml` + `charts/batonai/` Helm chart).
- `deploy/lighthouse/`: single-host Tencent Cloud Lighthouse Docker Compose setup (`docker-compose.yml` + `nginx.conf`).
- `deploy/scripts/`: TCR build/push, TKE addon/release, and Lighthouse TAT deploy scripts.
- CI pipelines: [.github/workflows/deploy-server.yml](../.github/workflows/deploy-server.yml), [.github/workflows/deploy-sandbox-agent37.yml](../.github/workflows/deploy-sandbox-agent37.yml).

## Rules

- Keep all deployment, Docker, Kubernetes, nginx, and release artifacts under `deploy/` (never inside Go module directories).
- When `go.work` module paths change, keep `.dockerignore` and `deploy/docker/server.Dockerfile` in sync.
- Never hardcode secrets, tokens, or credentials; use CI Secrets/Variables or Kubernetes Secrets with least-privilege CAM policies.
