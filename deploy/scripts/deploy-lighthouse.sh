#!/usr/bin/env bash
# Deploy BatonAI server (nginx + Hertz gateway + Kitex core) to a Tencent Cloud Lighthouse host via TAT + Docker Compose.
#
# Prerequisites:
#   - tccli configured with permission to call tat:RunCommand / tat:DescribeInvocationTasks
#   - Docker + docker compose v2 installed on the target Lighthouse instance
#   - Target instance already logged into TCR (if using private repositories)
#
# Two modes:
#   1. Registry pull mode (default, or rollback with existing IMAGE_TAG):
#        LIGHTHOUSE_INSTANCE_ID=lhins-xxxxxxxx \
#        TCR_REGISTRY=ccr.ccs.tencentyun.com/batonai \
#        IMAGE_TAG=<existing-tag> \
#        ./deploy/scripts/deploy-lighthouse.sh
#
#   2. Artifact bundle mode (CI cross-region fast path via COS pre-signed URL):
#        Set ARTIFACT_URL (and optional ARTIFACT_SHA256) pointing to a tar.gz containing
#        linux/amd64 binaries `batonai-gateway`, `batonai-core`, and `batonai-migrate`.
#        The Lighthouse host downloads the bundle in-region, packages images on top of
#        RUNTIME_IMAGE, pushes them to local TCR for backup/rollback, runs DB migrations
#        when DATABASE_URL is configured, and restarts the stack.
#
# Optional env vars:
#   LIGHTHOUSE_REGION   Tencent Cloud region (default: ap-guangzhou)
#   REMOTE_DIR          Target directory on host (default: /srv/batonai)
#   HTTP_PORT           Published HTTP port on host (default: 80)
#   NGINX_IMAGE_TAG     Tag for batonai-nginx image (default: 1.27-alpine)
#   RUNTIME_IMAGE       Base runtime image for artifact mode (default: <TCR_REGISTRY>/batonai-runtime:alpine-3.21)
#   ARTIFACT_URL        Optional pre-signed tar.gz URL containing batonai-gateway, batonai-core and batonai-migrate binaries
#   ARTIFACT_SHA256     Optional expected SHA256 hex digest of the artifact tar.gz
#   PUSH_TO_TCR         In artifact mode, push built images to TCR for archival/rollback (default: true)
#   LOG_LEVEL           Server log level (default: info)
#   DATABASE_URL        Optional external PostgreSQL DSN; overrides built-in local Postgres when set
#   POSTGRES_PASSWORD   Optional password for built-in Lighthouse Postgres 17 (used when DATABASE_URL is empty)
#   POSTGRES_USER       Built-in Postgres user (default: batonai)
#   POSTGRES_DB         Built-in Postgres database name (default: batonai)
#   POSTGRES_IMAGE_TAG  Tag for batonai-postgres image (default: 17-alpine)
#   POSTGRES_DATA_DIR   Host data directory for built-in Postgres (default: /srv/batonai/pgdata)
#   REDIS_URL           Optional full Redis URL (overrides REDIS_ADDR + REDIS_PASSWORD when set)
#   REDIS_ADDR          Optional managed Redis host:port (e.g. 172.16.0.13:6379 via CCN private network)
#   REDIS_PASSWORD      Optional Redis password paired with REDIS_ADDR
#   COS_REGION          Tencent Cloud COS region (e.g. ap-guangzhou)
#   COS_SECRET_ID       Tencent Cloud COS CAM sub-user SecretId
#   COS_SECRET_KEY      Tencent Cloud COS CAM sub-user SecretKey
#   COS_PRIVATE_BUCKET  Tencent Cloud COS private bucket name (with -<APPID>)
#   COS_PUBLIC_BUCKET   Tencent Cloud COS public bucket name (with -<APPID>)
#   COS_PUBLIC_BASE_URL Optional custom/CDN base URL for the public bucket
#   BATONAI_PUBLIC_BASE_URL Public HTTPS base URL injected into cloud sandboxes
#   BATONAI_AUTH_SECRET Shared HMAC signing secret for user/sandbox Bearer tokens
#   BATONAI_CONTROL_KEY_MASTER_KEY AES-256-GCM master key for sealing sandbox control keys
#   AGENT37_API_KEY     Agent37 workspace API key for provisioning cloud sandboxes
#   AGENT37_TEMPLATE_NAME Legacy default Agent37 template name override
#   AGENT37_BASE_URL    Optional Agent37 API base URL override
#   BATONAI_SANDBOX_DEFAULT_TEMPLATE Optional default sandbox template ID override
#   BATONAI_SANDBOX_TEMPLATES_JSON Optional JSON array overriding sandbox templates
#   PUBLIC_IP           Optional public IP for post-deploy /v1/info smoke test
#   SKIP_SMOKE_TEST     Set to true to skip the post-deploy /v1/info check

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DEPLOY_DIR="${REPO_ROOT}/deploy/lighthouse"

: "${LIGHTHOUSE_INSTANCE_ID:?Set LIGHTHOUSE_INSTANCE_ID, e.g. lhins-xxxxxxxx}"
: "${TCR_REGISTRY:?Set TCR_REGISTRY, e.g. ccr.ccs.tencentyun.com/batonai}"

LIGHTHOUSE_REGION="${LIGHTHOUSE_REGION:-ap-guangzhou}"
TCR_REGISTRY="${TCR_REGISTRY%/}"
IMAGE_TAG="${IMAGE_TAG:-$(git -C "${REPO_ROOT}" rev-parse --short HEAD 2>/dev/null || echo latest)}"
REMOTE_DIR="${REMOTE_DIR:-/srv/batonai}"
HTTP_PORT="${HTTP_PORT:-80}"
NGINX_IMAGE_TAG="${NGINX_IMAGE_TAG:-1.27-alpine}"
RUNTIME_IMAGE="${RUNTIME_IMAGE:-${TCR_REGISTRY}/batonai-runtime:alpine-3.21}"
ARTIFACT_URL="${ARTIFACT_URL:-}"
ARTIFACT_SHA256="${ARTIFACT_SHA256:-}"
PUSH_TO_TCR="${PUSH_TO_TCR:-true}"
LOG_LEVEL="${LOG_LEVEL:-info}"
PUBLIC_IP="${PUBLIC_IP:-}"
SKIP_SMOKE_TEST="${SKIP_SMOKE_TEST:-false}"

echo "==> Deploying BatonAI (tag=${IMAGE_TAG}) to Lighthouse ${LIGHTHOUSE_INSTANCE_ID} (${LIGHTHOUSE_REGION})"

python3 - \
  "${DEPLOY_DIR}" \
  "${LIGHTHOUSE_INSTANCE_ID}" \
  "${LIGHTHOUSE_REGION}" \
  "${REMOTE_DIR}" \
  "${TCR_REGISTRY}" \
  "${IMAGE_TAG}" \
  "${NGINX_IMAGE_TAG}" \
  "${RUNTIME_IMAGE}" \
  "${HTTP_PORT}" \
  "${LOG_LEVEL}" \
  "${PUSH_TO_TCR}" <<'PY'
import base64
import json
import os
import pathlib
import subprocess
import sys
import time

(
    deploy_dir,
    instance_id,
    region,
    remote_dir,
    registry,
    image_tag,
    nginx_tag,
    runtime_image,
    http_port,
    log_level,
    push_to_tcr,
) = sys.argv[1:]

import urllib.parse

artifact_url = os.environ.get("ARTIFACT_URL", "").strip()
artifact_sha256 = os.environ.get("ARTIFACT_SHA256", "").strip()
database_url = os.environ.get("DATABASE_URL", "").strip()
postgres_password = os.environ.get("POSTGRES_PASSWORD", "").strip()
postgres_user = os.environ.get("POSTGRES_USER", "batonai").strip() or "batonai"
postgres_db = os.environ.get("POSTGRES_DB", "batonai").strip() or "batonai"
postgres_image_tag = os.environ.get("POSTGRES_IMAGE_TAG", "17-alpine").strip() or "17-alpine"
postgres_data_dir = os.environ.get("POSTGRES_DATA_DIR", f"{remote_dir}/pgdata").strip() or f"{remote_dir}/pgdata"
redis_url = os.environ.get("REDIS_URL", "").strip()
redis_addr = os.environ.get("REDIS_ADDR", "").strip()
redis_password = os.environ.get("REDIS_PASSWORD", "").strip()
if (not redis_url) and redis_addr:
    if redis_password:
        encoded_rpw = urllib.parse.quote(redis_password, safe="")
        redis_url = f"redis://:{encoded_rpw}@{redis_addr}/0"
    else:
        redis_url = f"redis://{redis_addr}/0"
cos_env = {
    "COS_REGION": os.environ.get("COS_REGION", "").strip(),
    "COS_SECRET_ID": os.environ.get("COS_SECRET_ID", "").strip(),
    "COS_SECRET_KEY": os.environ.get("COS_SECRET_KEY", "").strip(),
    "COS_PRIVATE_BUCKET": os.environ.get("COS_PRIVATE_BUCKET", "").strip(),
    "COS_PUBLIC_BUCKET": os.environ.get("COS_PUBLIC_BUCKET", "").strip(),
    "COS_PUBLIC_BASE_URL": os.environ.get("COS_PUBLIC_BASE_URL", "").strip(),
}
cloud_agent_env = {
    "BATONAI_PUBLIC_BASE_URL": os.environ.get("BATONAI_PUBLIC_BASE_URL", "").strip(),
    "BATONAI_AUTH_SECRET": os.environ.get("BATONAI_AUTH_SECRET", "").strip(),
    "BATONAI_CONTROL_KEY_MASTER_KEY": os.environ.get("BATONAI_CONTROL_KEY_MASTER_KEY", "").strip(),
    "AGENT37_API_KEY": os.environ.get("AGENT37_API_KEY", "").strip(),
    "AGENT37_TEMPLATE_NAME": os.environ.get("AGENT37_TEMPLATE_NAME", "").strip(),
    "AGENT37_BASE_URL": os.environ.get("AGENT37_BASE_URL", "").strip(),
    "BATONAI_SANDBOX_DEFAULT_TEMPLATE": os.environ.get("BATONAI_SANDBOX_DEFAULT_TEMPLATE", "").strip(),
    "BATONAI_SANDBOX_TEMPLATES_JSON": os.environ.get("BATONAI_SANDBOX_TEMPLATES_JSON", "").strip(),
}

def format_env_line(key: str, val: str) -> str:
    if "\n" in val or "\r" in val:
        raise SystemExit(f"Environment variable {key} must not contain newlines.")
    if "'" not in val:
        return f"{key}='{val}'\n"
    escaped = val.replace("\\", "\\\\").replace('"', '\\"').replace("$", "\\$")
    return f'{key}="{escaped}"\n'

deploy_path = pathlib.Path(deploy_dir)
compose_b64 = base64.b64encode((deploy_path / "docker-compose.yml").read_bytes()).decode()
nginx_b64 = base64.b64encode((deploy_path / "nginx.conf").read_bytes()).decode()

use_local_pg = (not database_url) and bool(postgres_password)
if use_local_pg:
    encoded_user = urllib.parse.quote(postgres_user, safe="")
    encoded_pass = urllib.parse.quote(postgres_password, safe="")
    encoded_db = urllib.parse.quote(postgres_db, safe="")
    database_url = f"postgres://{encoded_user}:{encoded_pass}@postgres:5432/{encoded_db}?sslmode=disable"

env_lines = [
    format_env_line("TCR_REGISTRY", registry),
    format_env_line("IMAGE_TAG", image_tag),
    format_env_line("NGINX_IMAGE_TAG", nginx_tag),
    format_env_line("HTTP_PORT", http_port),
    format_env_line("LOG_LEVEL", log_level),
]
if use_local_pg:
    env_lines.extend([
        format_env_line("POSTGRES_DB", postgres_db),
        format_env_line("POSTGRES_USER", postgres_user),
        format_env_line("POSTGRES_PASSWORD", postgres_password),
        format_env_line("POSTGRES_IMAGE_TAG", postgres_image_tag),
        format_env_line("POSTGRES_DATA_DIR", postgres_data_dir),
    ])

# core enables ResourceService whenever any of DATABASE_URL or COS_* is set.
# Only inject resource config (and run migrations) once a database is configured so
# deploying COS credentials ahead of PostgreSQL provisioning does not fail core startup.
run_migrate = bool(database_url)
if run_migrate:
    env_lines.append(format_env_line("DATABASE_URL", database_url))
    for k, v in cos_env.items():
        if v:
            env_lines.append(format_env_line(k, v))
if redis_url:
    env_lines.append(format_env_line("REDIS_URL", redis_url))
for k, v in cloud_agent_env.items():
    if v:
        env_lines.append(format_env_line(k, v))

env_b64 = base64.b64encode("".join(env_lines).encode()).decode()

compose_up_profile = "--profile local-pg " if use_local_pg else ""

if use_local_pg:
    local_pg_step = f"""
mkdir -p "{postgres_data_dir}"
if ! docker image inspect "{registry}/batonai-postgres:{postgres_image_tag}" >/dev/null 2>&1; then
  echo "==> Pulling postgres image {registry}/batonai-postgres:{postgres_image_tag}"
  docker pull -q "{registry}/batonai-postgres:{postgres_image_tag}"
fi
echo "==> Ensuring built-in PostgreSQL 17 container is running and healthy"
docker compose --profile local-pg up -d postgres
for _ in $(seq 1 30); do
  status="$(docker inspect -f '{{{{.State.Health.Status}}}}' batonai-postgres 2>/dev/null || echo starting)"
  if [[ "${{status}}" == "healthy" ]]; then
    break
  fi
  sleep 2
done
if [[ "$(docker inspect -f '{{{{.State.Health.Status}}}}' batonai-postgres 2>/dev/null || echo unknown)" != "healthy" ]]; then
  echo "Built-in PostgreSQL container failed to become healthy" >&2
  docker logs --tail=50 batonai-postgres >&2 || true
  exit 1
fi
"""
else:
    local_pg_step = ""

if run_migrate:
    migrate_step = f"""{local_pg_step}
echo "==> Running PostgreSQL schema migrations"
docker compose --profile migrate run --rm migrate
"""
else:
    migrate_step = """
echo "==> Neither DATABASE_URL nor POSTGRES_PASSWORD is set; skipping database migrations and leaving ResourceService disabled"
"""

if artifact_url:
    url_b64 = base64.b64encode(artifact_url.encode()).decode()
    image_step = f"""
WORK_DIR="$(mktemp -d /tmp/batonai-deploy-XXXXXX)"
trap 'rm -rf "${{WORK_DIR}}"' EXIT

echo "==> Downloading server artifact bundle"
ARTIFACT_URL="$(echo "{url_b64}" | base64 -d)"
curl -fsSL --retry 3 --retry-delay 2 --max-time 60 -o "${{WORK_DIR}}/bundle.tar.gz" "${{ARTIFACT_URL}}"
if [[ -n "{artifact_sha256}" ]]; then
  echo "{artifact_sha256}  ${{WORK_DIR}}/bundle.tar.gz" | sha256sum -c -
fi
tar -xzf "${{WORK_DIR}}/bundle.tar.gz" -C "${{WORK_DIR}}"

if ! docker image inspect "{runtime_image}" >/dev/null 2>&1; then
  echo "==> Pulling runtime base image {runtime_image}"
  docker pull -q "{runtime_image}"
fi
if ! docker image inspect "{registry}/batonai-nginx:{nginx_tag}" >/dev/null 2>&1; then
  echo "==> Pulling nginx image {registry}/batonai-nginx:{nginx_tag}"
  docker pull -q "{registry}/batonai-nginx:{nginx_tag}"
fi

for svc in gateway core migrate; do
  if [[ ! -f "${{WORK_DIR}}/batonai-${{svc}}" ]]; then
    if [[ "${{svc}}" == "migrate" ]]; then
      continue
    fi
    echo "Missing binary batonai-${{svc}} in artifact bundle" >&2
    exit 1
  fi
  img="{registry}/batonai-${{svc}}:{image_tag}"
  ctx="${{WORK_DIR}}/${{svc}}"
  mkdir -p "${{ctx}}"
  mv "${{WORK_DIR}}/batonai-${{svc}}" "${{ctx}}/batonai-server"
  chmod 0755 "${{ctx}}/batonai-server"
  cat > "${{ctx}}/Dockerfile" <<EOF
FROM {runtime_image}
COPY --chown=10001:10001 batonai-server /usr/local/bin/batonai-server
ENTRYPOINT ["/usr/local/bin/batonai-server"]
EOF
  echo "==> Packaging ${{img}}"
  docker build -q -t "${{img}}" "${{ctx}}" >/dev/null
  if [[ "{push_to_tcr}" == "true" ]]; then
    echo "==> Archiving ${{img}} to TCR"
    docker push -q "${{img}}" >/dev/null
  fi
done
{migrate_step}
docker compose {compose_up_profile}up -d --remove-orphans
"""
else:
    pull_profiles = []
    if use_local_pg:
        pull_profiles.append("--profile local-pg")
    if run_migrate:
        pull_profiles.append("--profile migrate")
    pull_profile = (" ".join(pull_profiles) + " ") if pull_profiles else ""
    image_step = f"""
docker compose {pull_profile}pull --quiet || (sleep 3 && docker compose {pull_profile}pull --quiet)
{migrate_step}
docker compose {compose_up_profile}up -d --remove-orphans --quiet-pull
"""

remote_script = f"""#!/usr/bin/env bash
set -euo pipefail
mkdir -p "{remote_dir}"
echo "{compose_b64}" | base64 -d > "{remote_dir}/docker-compose.yml"
echo "{nginx_b64}" | base64 -d > "{remote_dir}/nginx.conf"
(umask 077 && echo "{env_b64}" | base64 -d > "{remote_dir}/.env")
chmod 600 "{remote_dir}/.env"
cd "{remote_dir}"
{image_step}
docker compose ps
"""

def tc(args):
    env = os.environ.copy()
    env["PYTHONWARNINGS"] = "ignore"
    p = subprocess.run(["tccli"] + args, capture_output=True, text=True, env=env, timeout=30)
    if p.returncode != 0:
        raise RuntimeError(p.stderr or p.stdout)
    return json.loads(p.stdout)

resp = tc([
    "tat", "RunCommand",
    "--region", region,
    "--Content", base64.b64encode(remote_script.encode()).decode(),
    "--InstanceIds", json.dumps([instance_id]),
    "--CommandType", "SHELL",
    "--Timeout", "300",
])
inv_id = resp["InvocationId"]
print(f"TAT InvocationId: {inv_id}")

for _ in range(150):
    time.sleep(2)
    res = tc([
        "tat", "DescribeInvocationTasks",
        "--region", region,
        "--Filters", json.dumps([{"Name": "invocation-id", "Values": [inv_id]}]),
        "--HideOutput", "false",
    ])
    tasks = res.get("InvocationTaskSet", [])
    if tasks and tasks[0]["TaskStatus"] in ("SUCCESS", "FAILED", "TIMEOUT", "CANCELLED"):
        t = tasks[0]
        output = base64.b64decode(t["TaskResult"].get("Output", "")).decode("utf-8", errors="replace")
        print(output)
        if t["TaskStatus"] != "SUCCESS" or t["TaskResult"]["ExitCode"] != 0:
            sys.exit(f"Remote deployment failed: status={t['TaskStatus']} exit={t['TaskResult']['ExitCode']}")
        sys.exit(0)

sys.exit("Timed out waiting for TAT deployment command")
PY

if [[ "${SKIP_SMOKE_TEST}" == "true" ]]; then
  exit 0
fi

if [[ -z "${PUBLIC_IP}" ]]; then
  PUBLIC_IP="$(PYTHONWARNINGS=ignore tccli lighthouse DescribeInstances \
    --region "${LIGHTHOUSE_REGION}" \
    --InstanceIds "[\"${LIGHTHOUSE_INSTANCE_ID}\"]" \
    --output json | python3 -c 'import json,sys; d=json.load(sys.stdin); print((d.get("InstanceSet") or [{}])[0].get("PublicAddresses", [""])[0])')"
fi

if [[ -z "${PUBLIC_IP}" ]]; then
  echo "Deployed, but could not determine public IP for smoke test."
  exit 0
fi

URL="http://${PUBLIC_IP}"
if [[ "${HTTP_PORT}" != "80" ]]; then
  URL="${URL}:${HTTP_PORT}"
fi

echo "==> Smoke testing ${URL}/v1/info"
for _ in $(seq 1 15); do
  if curl -fsS --max-time 10 "${URL}/v1/info"; then
    echo ""
    exit 0
  fi
  sleep 2
done

echo "Smoke test failed for ${URL}/v1/info" >&2
exit 1
