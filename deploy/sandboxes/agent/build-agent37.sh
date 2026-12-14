#!/usr/bin/env bash
set -euo pipefail

# Build the BatonAI agent sandbox binaries (linux/amd64) and either:
#   - publish an Agent37 workspace template via `npx agent37 templates build` (default)
#   - build a local Docker image for smoke testing (--local)
#
# Usage:
#   AGENT37_API_KEY=sk_live_... ./deploy/sandboxes/agent/build-agent37.sh
#   ./deploy/sandboxes/agent/build-agent37.sh --local
#   ./deploy/sandboxes/agent/build-agent37.sh --name batonai-agent-dev --default-port 8080

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
AGENT_DEPLOY_DIR="${ROOT_DIR}/deploy/sandboxes/agent"

MODE="push"
TEMPLATE_NAME="${AGENT37_TEMPLATE_NAME:-batonai-agent}"
DEFAULT_PORT="${AGENT37_DEFAULT_PORT:-8080}"
AGENT37_CLI_VERSION="${AGENT37_CLI_VERSION:-0.4.1}"
LOCAL_TAG="${LOCAL_TAG:-batonai-agent-sandbox:local}"
TARGET_ARCH="${TARGET_ARCH:-amd64}"
VERSION="${VERSION:-$(git -C "${ROOT_DIR}" describe --tags --always --dirty 2>/dev/null || echo dev)}"
COMMIT="${COMMIT:-$(git -C "${ROOT_DIR}" rev-parse --short HEAD 2>/dev/null || echo unknown)}"
CLAUDE_CODE_VERSION="${CLAUDE_CODE_VERSION:-}"
CODEX_VERSION="${CODEX_VERSION:-}"
STAGE_ONLY_DIR=""

usage() {
  cat <<'EOF'
Usage: build-agent37.sh [options]

Options:
  --local                 Build local Docker image instead of publishing to Agent37
  --push                  Publish template to Agent37 (default; requires AGENT37_API_KEY)
  --name <name>           Agent37 template name (default: batonai-agent or $AGENT37_TEMPLATE_NAME)
  --default-port <port>   Agent37 default HTTP port (default: 8080 or $AGENT37_DEFAULT_PORT)
  --tag <image:tag>       Local Docker image tag for --local (default: batonai-agent-sandbox:local)
  --arch <arch>           Target Linux GOARCH (default: amd64)
  --stage-only <dir>      Write staged build context to <dir> without building image
  -h, --help              Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --local)
      MODE="local"
      shift
      ;;
    --push)
      MODE="push"
      shift
      ;;
    --name)
      TEMPLATE_NAME="$2"
      shift 2
      ;;
    --default-port)
      DEFAULT_PORT="$2"
      shift 2
      ;;
    --tag)
      LOCAL_TAG="$2"
      shift 2
      ;;
    --arch)
      TARGET_ARCH="$2"
      shift 2
      ;;
    --stage-only)
      MODE="stage"
      STAGE_ONLY_DIR="$2"
      shift 2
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

if [[ "${MODE}" == "push" && -z "${AGENT37_API_KEY:-}" ]]; then
  echo "AGENT37_API_KEY is required to publish an Agent37 template (or pass --local)." >&2
  exit 1
fi

if [[ -n "${STAGE_ONLY_DIR}" ]]; then
  STAGE_DIR="${STAGE_ONLY_DIR}"
  mkdir -p "${STAGE_DIR}"
else
  STAGE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/batonai-agent37-XXXXXX")"
  trap 'rm -rf "${STAGE_DIR}"' EXIT
fi

GO_PREFIX="github.com/chovy-ai/batonai"
COMMON_LDFLAGS="-s -w -X ${GO_PREFIX}/shared/buildinfo.Version=${VERSION} -X ${GO_PREFIX}/shared/buildinfo.Commit=${COMMIT}"

echo "==> Building agent-sandbox (linux/${TARGET_ARCH}, version=${VERSION}, commit=${COMMIT})"
CGO_ENABLED=0 GOOS=linux GOARCH="${TARGET_ARCH}" \
  go build -C "${ROOT_DIR}/sandboxes" -trimpath \
  -ldflags="${COMMON_LDFLAGS}" \
  -o "${STAGE_DIR}/agent-sandbox" ./cmd/agent

echo "==> Building executor (linux/${TARGET_ARCH}, stateless cloud executor, version=${VERSION}, commit=${COMMIT})"
CGO_ENABLED=0 GOOS=linux GOARCH="${TARGET_ARCH}" \
  go build -C "${ROOT_DIR}/daemon" -trimpath \
  -ldflags="${COMMON_LDFLAGS} -X ${GO_PREFIX}/shared/buildinfo.Channel=release" \
  -o "${STAGE_DIR}/executor" ./cmd/executor

cp "${AGENT_DEPLOY_DIR}/Dockerfile" "${STAGE_DIR}/Dockerfile"
ls -lh "${STAGE_DIR}/agent-sandbox" "${STAGE_DIR}/executor"

case "${MODE}" in
  stage)
    echo "==> Staged build context at ${STAGE_DIR}"
    ;;
  local)
    echo "==> Building local Docker image ${LOCAL_TAG} (linux/${TARGET_ARCH})"
    docker_args=(build --platform "linux/${TARGET_ARCH}" -t "${LOCAL_TAG}")
    if [[ -n "${CLAUDE_CODE_VERSION}" ]]; then
      docker_args+=(--build-arg "CLAUDE_CODE_VERSION=${CLAUDE_CODE_VERSION}")
    fi
    if [[ -n "${CODEX_VERSION}" ]]; then
      docker_args+=(--build-arg "CODEX_VERSION=${CODEX_VERSION}")
    fi
    docker "${docker_args[@]}" "${STAGE_DIR}"
    echo "==> Built local image: ${LOCAL_TAG}"
    ;;
  push)
    echo "==> Publishing Agent37 template '${TEMPLATE_NAME}' (default-port=${DEFAULT_PORT})"
    npx --yes "agent37@${AGENT37_CLI_VERSION}" templates build "${STAGE_DIR}" \
      --name "${TEMPLATE_NAME}" \
      --default-port "${DEFAULT_PORT}"
    echo "==> Published Agent37 template: ${TEMPLATE_NAME}"
    ;;
esac
