#!/usr/bin/env bash
set -euo pipefail

# Live smoke test for any BatonAI Agent37 sandbox template defined under deploy/sandboxes/<id>/.
#
# Usage:
#   AGENT37_API_KEY=sk_live_... \
#   BATONAI_SERVER_URL=https://<batonai-server> \
#   ./deploy/sandboxes/verify.sh [--template agent] [--type default|vm] [--keep]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
TEMPLATES_PY="${SCRIPT_DIR}/templates.py"

API_BASE="${AGENT37_API_BASE:-https://api.agent37.com/v1}"
EXEC_BASE="${AGENT37_EXEC_BASE:-https://sandbox.agent37.app/v1}"
TEMPLATE_ID="${BATONAI_SANDBOX_TEMPLATE:-}"
TEMPLATE_NAME_OVERRIDE="${AGENT37_TEMPLATE_NAME:-}"
INSTANCE_TYPE_OVERRIDE="${AGENT37_INSTANCE_TYPE:-}"
AUTO_SLEEP="${AGENT37_AUTO_SLEEP:-false}"
SANDBOX_TOKEN="${BATONAI_SANDBOX_TOKEN:-dev-sandbox-token}"
CONTROL_KEY="${BATONAI_SANDBOX_CONTROL_KEY:-$(openssl rand -hex 24)}"
KEEP_INSTANCE="false"
WAIT_SECONDS="${WAIT_SECONDS:-90}"

usage() {
  cat <<'EOF'
Usage: verify.sh [options]

Environment:
  AGENT37_API_KEY             Required Agent37 workspace API key (sk_live_...)
  BATONAI_SERVER_URL          Required BatonAI server URL reachable from Agent37 (dev or staging)
  BATONAI_SANDBOX_TEMPLATE    Optional template ID (default: default template in catalog)
  BATONAI_SANDBOX_TOKEN       Optional sandbox token issued by that server (default: dev-sandbox-token)
  BATONAI_SANDBOX_CONTROL_KEY Optional control key (default: random 48-hex string)
  AGENT37_TEMPLATE_NAME       Optional Agent37 template name override

Options:
  --template <id>             Template ID (or Agent37 template name) from deploy/sandboxes/
  --template-name <name>      Override the Agent37 template name sent to /v1/instances
  --type <default|vm>         Override Agent37 instance type
  --auto-sleep                Enable Agent37 auto_sleep on the test instance
  --keep                      Do not delete the instance when the script exits
  -h, --help                  Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --template)
      TEMPLATE_ID="$2"
      shift 2
      ;;
    --template-name)
      TEMPLATE_NAME_OVERRIDE="$2"
      shift 2
      ;;
    --type)
      INSTANCE_TYPE_OVERRIDE="$2"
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
  echo "BATONAI_SERVER_URL is required (BatonAI server URL reachable from Agent37)." >&2
  exit 1
fi

META_JSON="$(python3 "${TEMPLATES_PY}" get "${TEMPLATE_ID}")"
RESOLVED_ID="$(printf '%s' "${META_JSON}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')"
TEMPLATE_NAME="$(printf '%s' "${META_JSON}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["agent37"]["template_name"])')"
INSTANCE_TYPE="$(printf '%s' "${META_JSON}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["agent37"]["instance_type"])')"
CHECK_CMD="$(printf '%s' "${META_JSON}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["verify"]["check_command"])')"
TEMPLATE_KIND="$(printf '%s' "${META_JSON}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["kind"])')"

[[ -n "${TEMPLATE_NAME_OVERRIDE}" ]] && TEMPLATE_NAME="${TEMPLATE_NAME_OVERRIDE}"
[[ -n "${INSTANCE_TYPE_OVERRIDE}" ]] && INSTANCE_TYPE="${INSTANCE_TYPE_OVERRIDE}"
[[ -z "${CHECK_CMD}" ]] && CHECK_CMD="id; git --version; node --version; ls -la /home/node/batonai"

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
    # The image runs as root; without this Agent37 mounts the persistent disk at /root.
    "mount_path": "/home/node",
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

echo "==> Creating Agent37 instance (id=${RESOLVED_ID}, template=${TEMPLATE_NAME}, type=${INSTANCE_TYPE})"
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
exec_payload="$(CHECK_CMD="${CHECK_CMD}" python3 -c 'import json,os; print(json.dumps({"command": "set -e; " + os.environ["CHECK_CMD"]}))')"
curl --fail-with-body -sS -X POST "${EXEC_BASE}/instances/${INSTANCE_ID}/exec" \
  -H "X-Agent37-Key: ${AGENT37_API_KEY}" \
  -H "Content-Type: application/json" \
  -d "${exec_payload}"
echo

# Privilege split (§9.11.10): agent-sandbox is root; the executor and its supervisor run as node and
# are non-dumpable, which shows as root-owned /proc/<pid>/fd; sandbox/ is root-only and daemon/
# belongs to node. The image has no procps, so processes are read from /proc.
# Match argv exactly: the shell running this check has both names in its command line.
if [[ "${TEMPLATE_KIND}" == "agent" ]]; then
  echo "==> Checking the privilege split inside instance via Agent37 exec"
  privilege_script=""
  read -r -d '' privilege_script <<'SH' || true
set -eu
fail() { echo "FAIL: $*"; exit 1; }
uid_of() { awk '/^Uid:/{print $2}' "/proc/$1/status"; }
sandbox_pid=""; executor_pid=""
for dir in /proc/[0-9]*; do
  args="$(tr '\0' ' ' < "$dir/cmdline" 2>/dev/null || true)"
  case "$args" in
    "/usr/local/bin/agent-sandbox"*) sandbox_pid="${dir#/proc/}" ;;
    "/usr/local/bin/executor --listen fd:3 "*) executor_pid="${dir#/proc/}" ;;
  esac
done
[ -n "$sandbox_pid" ] || fail "agent-sandbox not running"
[ -n "$executor_pid" ] || fail "executor not running"
[ "$(uid_of "$sandbox_pid")" = 0 ] || fail "agent-sandbox is not root"
[ "$(uid_of "$executor_pid")" = "$(id -u node)" ] || fail "executor is not node"
[ "$(stat -c %u "/proc/$executor_pid/fd")" = 0 ] || fail "executor is dumpable"
[ "$(stat -c '%U %a' /home/node/batonai/sandbox)" = "root 700" ] || fail "sandbox/ is not root 0700"
[ "$(stat -c '%U %a' /home/node/batonai/daemon)" = "node 700" ] || fail "daemon/ is not node 0700"
[ ! -e /home/node/batonai/sandbox/executor.sock ] || fail "stale executor socket file"
echo "privilege split OK: agent-sandbox=$sandbox_pid executor=$executor_pid"
SH
  privilege_payload="$(PRIVILEGE_SCRIPT="${privilege_script}" python3 -c 'import json,os; print(json.dumps({"command": os.environ["PRIVILEGE_SCRIPT"]}))')"
  privilege_out="$(curl --fail-with-body -sS -X POST "${EXEC_BASE}/instances/${INSTANCE_ID}/exec" \
    -H "X-Agent37-Key: ${AGENT37_API_KEY}" \
    -H "Content-Type: application/json" \
    -d "${privilege_payload}")"
  echo "${privilege_out}"
  if [[ "${privilege_out}" != *"privilege split OK"* ]]; then
    echo "Privilege split check failed." >&2
    exit 1
  fi
fi

if [[ "${KEEP_INSTANCE}" == "true" ]]; then
  echo "==> Keeping instance ${INSTANCE_ID} (${SANDBOX_URL}) because --keep was passed."
fi
