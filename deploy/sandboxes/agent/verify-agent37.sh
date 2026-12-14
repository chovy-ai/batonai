#!/usr/bin/env bash
set -euo pipefail

# Live smoke test for an Agent37 BatonAI agent sandbox instance (§9.11.12 Stage 6).
#
# Prerequisites:
#   1. AGENT37_API_KEY set in environment (sk_live_...)
#   2. A publicly reachable sandboxserver URL (e.g. via cloudflared tunnel)
#   3. Agent37 template already published via build-agent37.sh
#
# Usage:
#   AGENT37_API_KEY=sk_live_... \
#   BATONAI_SERVER_URL=https://<your-tunnel> \
#   ./deploy/sandboxes/agent/verify-agent37.sh [--type default|vm] [--keep]

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
API_BASE="${AGENT37_API_BASE:-https://api.agent37.com/v1}"
EXEC_BASE="${AGENT37_EXEC_BASE:-https://sandbox.agent37.app/v1}"
TEMPLATE_NAME="${AGENT37_TEMPLATE_NAME:-batonai-agent}"
INSTANCE_TYPE="${AGENT37_INSTANCE_TYPE:-default}"
AUTO_SLEEP="${AGENT37_AUTO_SLEEP:-false}"
SANDBOX_TOKEN="${BATONAI_SANDBOX_TOKEN:-dev-sandbox-token}"
CONTROL_KEY="${BATONAI_SANDBOX_CONTROL_KEY:-$(openssl rand -hex 24)}"
KEEP_INSTANCE="false"
WAIT_SECONDS="${WAIT_SECONDS:-90}"

usage() {
  cat <<'EOF'
Usage: verify-agent37.sh [options]

Environment:
  AGENT37_API_KEY            Required Agent37 workspace API key (sk_live_...)
  BATONAI_SERVER_URL         Required HTTPS URL reachable from Agent37 (e.g. sandboxserver behind tunnel)
  BATONAI_SANDBOX_TOKEN      Optional token expected by sandboxserver (default: dev-sandbox-token)
  BATONAI_SANDBOX_CONTROL_KEY Optional control key (default: random 48-hex string)
  AGENT37_TEMPLATE_NAME      Template name (default: batonai-agent)

Options:
  --template <name>          Override template name
  --type <default|vm>        Agent37 instance type (default: default [gVisor])
  --auto-sleep               Enable Agent37 auto_sleep on the test instance
  --keep                     Do not delete the instance when the script exits
  -h, --help                 Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --template)
      TEMPLATE_NAME="$2"
      shift 2
      ;;
    --type)
      INSTANCE_TYPE="$2"
      shift 2
      ;;
    --auto-sleep)
      AUTO_SLEEP="true"
      shift
      ;;
    --keep)
      KEEP_INSTANCE="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ -z "${AGENT37_API_KEY:-}" ]]; then
  echo "AGENT37_API_KEY is required." >&2
  exit 1
fi
if [[ -z "${BATONAI_SERVER_URL:-}" ]]; then
  echo "BATONAI_SERVER_URL is required (public HTTPS URL for sandboxserver)." >&2
  exit 1
fi

SANDBOXSERVER_BIN="${ROOT_DIR}/bin/sandboxserver"
if [[ ! -x "${SANDBOXSERVER_BIN}" ]]; then
  echo "==> Building bin/sandboxserver"
  go build -C "${ROOT_DIR}/tools/devtools" -o "${SANDBOXSERVER_BIN}" ./cmd/sandboxserver
fi

INSTANCE_ID=""
cleanup() {
  if [[ -n "${INSTANCE_ID}" && "${KEEP_INSTANCE}" != "true" ]]; then
    echo "==> Deleting test instance ${INSTANCE_ID}"
    curl -sS -X DELETE "${API_BASE}/instances/${INSTANCE_ID}" \
      -H "Authorization: Bearer ${AGENT37_API_KEY}" >/dev/null || true
  fi
}
trap cleanup EXIT

payload="$(
  TEMPLATE_NAME="${TEMPLATE_NAME}" \
  INSTANCE_TYPE="${INSTANCE_TYPE}" \
  AUTO_SLEEP="${AUTO_SLEEP}" \
  BATONAI_SERVER_URL="${BATONAI_SERVER_URL}" \
  SANDBOX_TOKEN="${SANDBOX_TOKEN}" \
  CONTROL_KEY="${CONTROL_KEY}" \
  python3 - <<'PY'
import json, os

body = {
    "template": os.environ["TEMPLATE_NAME"],
    "type": os.environ["INSTANCE_TYPE"],
    "auto_sleep": os.environ["AUTO_SLEEP"].lower() == "true",
    "env": {
        "BATONAI_SERVER_URL": os.environ["BATONAI_SERVER_URL"],
        "BATONAI_SANDBOX_TOKEN": os.environ["SANDBOX_TOKEN"],
        "BATONAI_SANDBOX_CONTROL_KEY": os.environ["CONTROL_KEY"],
        "BATONAI_SANDBOX_LISTEN": "0.0.0.0:8080",
        "BATONAI_SANDBOX_HOME": "/home/node/batonai",
    },
}
print(json.dumps(body))
PY
)"

echo "==> Creating Agent37 instance (template=${TEMPLATE_NAME}, type=${INSTANCE_TYPE})"
create_resp="$(curl --fail-with-body -sS -X POST "${API_BASE}/instances" \
  -H "Authorization: Bearer ${AGENT37_API_KEY}" \
  -H "Content-Type: application/json" \
  -d "${payload}")"

INSTANCE_ID="$(printf '%s' "${create_resp}" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("id") or d.get("data",{}).get("id",""))')"
if [[ -z "${INSTANCE_ID}" ]]; then
  echo "Failed to parse instance id from response: ${create_resp}" >&2
  exit 1
fi

SANDBOX_URL="https://${INSTANCE_ID}.agent37.app"
echo "==> Instance created: ${INSTANCE_ID} (${SANDBOX_URL})"

echo "==> Polling SandboxService.GetStatus until status == running (timeout=${WAIT_SECONDS}s)"
deadline=$((SECONDS + WAIT_SECONDS))
status_json=""
while (( SECONDS < deadline )); do
  if status_json="$("${SANDBOXSERVER_BIN}" status \
      --url "${SANDBOX_URL}" \
      --control-key "${CONTROL_KEY}" \
      --agent37-key "${AGENT37_API_KEY}" 2>/dev/null)"; then
    cur_status="$(printf '%s' "${status_json}" | python3 -c 'import json,sys; d=json.load(sys.stdin); print((d.get("data") or {}).get("status",{}).get("status",""))' 2>/dev/null || true)"
    echo "    status=${cur_status:-unknown}"
    if [[ "${cur_status}" == "running" ]]; then
      break
    fi
    if [[ "${cur_status}" == "failed" ]]; then
      echo "Sandbox reported failed: ${status_json}" >&2
      exit 1
    fi
  fi
  sleep 3
done

if [[ -z "${status_json}" ]]; then
  echo "Timed out waiting for ${SANDBOX_URL} to answer GetStatus." >&2
  exit 1
fi
echo "==> GetStatus response: ${status_json}"

echo "==> Checking tools and persistent layout inside instance via Agent37 exec"
curl --fail-with-body -sS -X POST "${EXEC_BASE}/instances/${INSTANCE_ID}/exec" \
  -H "X-Agent37-Key: ${AGENT37_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"command":"set -e; id; git --version; gh --version | head -n 1; node --version; claude --version; codex --version; ls -la /home/node/batonai"}'
echo

if [[ "${KEEP_INSTANCE}" == "true" ]]; then
  echo "==> Keeping instance ${INSTANCE_ID} (${SANDBOX_URL}) because --keep was passed."
fi
