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
#        linux/amd64 binaries `batonai-gateway` and `batonai-core`. The Lighthouse host
#        downloads the bundle in-region, packages images on top of RUNTIME_IMAGE, pushes
#        them to local TCR for backup/rollback, and restarts the stack.
#
# Optional env vars:
#   LIGHTHOUSE_REGION   Tencent Cloud region (default: ap-guangzhou)
#   REMOTE_DIR          Target directory on host (default: /srv/batonai)
#   HTTP_PORT           Published HTTP port on host (default: 80)
#   NGINX_IMAGE_TAG     Tag for batonai-nginx image (default: 1.27-alpine)
#   RUNTIME_IMAGE       Base runtime image for artifact mode (default: <TCR_REGISTRY>/batonai-runtime:alpine-3.21)
#   ARTIFACT_URL        Optional pre-signed tar.gz URL containing batonai-gateway and batonai-core binaries
#   ARTIFACT_SHA256     Optional expected SHA256 hex digest of the artifact tar.gz
#   PUSH_TO_TCR         In artifact mode, push built images to TCR for archival/rollback (default: true)
#   LOG_LEVEL           Server log level (default: info)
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

artifact_url = os.environ.get("ARTIFACT_URL", "").strip()
artifact_sha256 = os.environ.get("ARTIFACT_SHA256", "").strip()

deploy_path = pathlib.Path(deploy_dir)
compose_b64 = base64.b64encode((deploy_path / "docker-compose.yml").read_bytes()).decode()
nginx_b64 = base64.b64encode((deploy_path / "nginx.conf").read_bytes()).decode()

env_content = (
    f"TCR_REGISTRY={registry}\n"
    f"IMAGE_TAG={image_tag}\n"
    f"NGINX_IMAGE_TAG={nginx_tag}\n"
    f"HTTP_PORT={http_port}\n"
    f"LOG_LEVEL={log_level}\n"
)
env_b64 = base64.b64encode(env_content.encode()).decode()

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

for svc in gateway core; do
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
docker compose up -d --remove-orphans
"""
else:
    image_step = """
docker compose pull --quiet || (sleep 3 && docker compose pull --quiet)
docker compose up -d --remove-orphans --quiet-pull
"""

remote_script = f"""#!/usr/bin/env bash
set -euo pipefail
mkdir -p "{remote_dir}"
echo "{compose_b64}" | base64 -d > "{remote_dir}/docker-compose.yml"
echo "{nginx_b64}" | base64 -d > "{remote_dir}/nginx.conf"
echo "{env_b64}" | base64 -d > "{remote_dir}/.env"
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
