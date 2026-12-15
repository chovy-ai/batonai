#!/usr/bin/env bash
set -euo pipefail

# Unified builder/publisher for BatonAI cloud sandbox templates (deploy/sandboxes/<id>/).
#
# Cross-compiles the shared Linux static binaries (agent-sandbox + executor) once per
# invocation (or reuses --prebuilt-dir), then builds or publishes one or all configured
# sandbox templates defined by deploy/sandboxes/<id>/template.yaml.
#
# Usage:
#   ./deploy/sandboxes/build.sh --list
#   ./deploy/sandboxes/build.sh --local --template agent
#   ./deploy/sandboxes/build.sh --local --all
#   AGENT37_API_KEY=sk_live_... ./deploy/sandboxes/build.sh --push --template agent
#   AGENT37_API_KEY=sk_live_... ./deploy/sandboxes/build.sh --push --all

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
TEMPLATES_PY="${SCRIPT_DIR}/templates.py"

MODE="push"
BUILD_ALL="false"
LIST_ONLY="false"
SELECTED_TEMPLATES=()
NAME_OVERRIDE="${AGENT37_TEMPLATE_NAME:-}"
PORT_OVERRIDE="${AGENT37_DEFAULT_PORT:-}"
TAG_OVERRIDE="${LOCAL_TAG:-}"
AGENT37_CLI_VERSION="${AGENT37_CLI_VERSION:-0.4.1}"
TARGET_ARCH="${TARGET_ARCH:-amd64}"
VERSION="${VERSION:-$(git -C "${ROOT_DIR}" describe --tags --always --dirty 2>/dev/null || echo dev)}"
COMMIT="${COMMIT:-$(git -C "${ROOT_DIR}" rev-parse --short HEAD 2>/dev/null || echo unknown)}"
CLAUDE_CODE_VERSION="${CLAUDE_CODE_VERSION:-}"
CODEX_VERSION="${CODEX_VERSION:-}"
STAGE_ONLY_DIR=""
PREBUILT_DIR=""

usage() {
  cat <<'EOF'
Usage: build.sh [options]

Selection:
  --template <id>         Template ID (or Agent37 template name) to build; repeatable
  --all                   Build/publish all templates under deploy/sandboxes/
  --list                  List all configured sandbox templates and exit

Mode:
  --push                  Publish template(s) to Agent37 (default; requires AGENT37_API_KEY)
  --local                 Build local Docker image(s) instead of publishing to Agent37
  --stage-only <dir>      Write staged build context to <dir> without building image (single template)

Overrides & Binary Reuse:
  --prebuilt-dir <dir>    Reuse prebuilt agent-sandbox / executor binaries from <dir>
  --name <name>           Override Agent37 template name (single template only)
  --default-port <port>   Override Agent37 default HTTP port (single template only)
  --tag <image:tag>       Override local Docker image tag for --local (single template only)
  --arch <arch>           Target Linux GOARCH (default: amd64)
  -h, --help              Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --template)
      SELECTED_TEMPLATES+=("$2")
      shift 2
      ;;
    --all)
      BUILD_ALL="true"
      shift
      ;;
    --list)
      LIST_ONLY="true"
      shift
      ;;
    --local)
      MODE="local"
      shift
      ;;
    --push)
      MODE="push"
      shift
      ;;
    --name)
      NAME_OVERRIDE="$2"
      shift 2
      ;;
    --default-port)
      PORT_OVERRIDE="$2"
      shift 2
      ;;
    --tag)
      TAG_OVERRIDE="$2"
      shift 2
      ;;
    --arch)
      TARGET_ARCH="$2"
      shift 2
      ;;
    --prebuilt-dir)
      PREBUILT_DIR="$2"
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

if [[ "${LIST_ONLY}" == "true" ]]; then
  python3 "${TEMPLATES_PY}" list
  exit 0
fi

# Validate all manifests upfront so typos fail fast.
python3 "${TEMPLATES_PY}" validate >/dev/null

# Resolve target template list.
TARGET_IDS=()
if [[ "${BUILD_ALL}" == "true" ]]; then
  while IFS= read -r tid; do
    [[ -n "${tid}" ]] && TARGET_IDS+=("${tid}")
  done < <(python3 "${TEMPLATES_PY}" list --ids)
elif [[ ${#SELECTED_TEMPLATES[@]} -gt 0 ]]; then
  for raw in "${SELECTED_TEMPLATES[@]}"; do
    tid="$(python3 "${TEMPLATES_PY}" get "${raw}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')"
    TARGET_IDS+=("${tid}")
  done
else
  # Default to the catalog's default template (agent).
  default_id="$(python3 "${TEMPLATES_PY}" get "" | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')"
  TARGET_IDS+=("${default_id}")
fi

if [[ ${#TARGET_IDS[@]} -gt 1 ]]; then
  if [[ -n "${NAME_OVERRIDE}" || -n "${PORT_OVERRIDE}" || -n "${TAG_OVERRIDE}" || -n "${STAGE_ONLY_DIR}" ]]; then
    echo "Error: --name, --default-port, --tag, and --stage-only can only be used with a single template." >&2
    exit 2
  fi
fi

if [[ "${MODE}" == "push" && -z "${AGENT37_API_KEY:-}" ]]; then
  echo "AGENT37_API_KEY is required to publish an Agent37 template (or pass --local)." >&2
  exit 1
fi

WORK_TMP="$(mktemp -d "${TMPDIR:-/tmp}/batonai-sandboxes-XXXXXX")"
trap 'rm -rf "${WORK_TMP}"' EXIT

# Determine unique binaries needed across all selected templates.
NEED_AGENT_SANDBOX="false"
NEED_EXECUTOR="false"
for tid in "${TARGET_IDS[@]}"; do
  bins="$(python3 "${TEMPLATES_PY}" get "${tid}" | python3 -c 'import json,sys; print(" ".join(json.load(sys.stdin)["build"]["binaries"]))')"
  for b in ${bins}; do
    case "${b}" in
      agent-sandbox) NEED_AGENT_SANDBOX="true" ;;
      executor) NEED_EXECUTOR="true" ;;
    esac
  done
done

BIN_DIR="${PREBUILT_DIR}"
if [[ -z "${BIN_DIR}" ]]; then
  BIN_DIR="${WORK_TMP}/bin"
  mkdir -p "${BIN_DIR}"
  GO_PREFIX="github.com/chovy-ai/batonai"
  COMMON_LDFLAGS="-s -w -X ${GO_PREFIX}/shared/buildinfo.Version=${VERSION} -X ${GO_PREFIX}/shared/buildinfo.Commit=${COMMIT}"

  if [[ "${NEED_AGENT_SANDBOX}" == "true" ]]; then
    echo "==> Building agent-sandbox (linux/${TARGET_ARCH}, version=${VERSION}, commit=${COMMIT})"
    CGO_ENABLED=0 GOOS=linux GOARCH="${TARGET_ARCH}" \
      go build -C "${ROOT_DIR}/sandboxes" -trimpath \
      -ldflags="${COMMON_LDFLAGS}" \
      -o "${BIN_DIR}/agent-sandbox" ./cmd/agent
  fi

  if [[ "${NEED_EXECUTOR}" == "true" ]]; then
    echo "==> Building executor (linux/${TARGET_ARCH}, stateless cloud executor, version=${VERSION}, commit=${COMMIT})"
    CGO_ENABLED=0 GOOS=linux GOARCH="${TARGET_ARCH}" \
      go build -C "${ROOT_DIR}/daemon" -trimpath \
      -ldflags="${COMMON_LDFLAGS} -X ${GO_PREFIX}/shared/buildinfo.Channel=release" \
      -o "${BIN_DIR}/executor" ./cmd/executor
  fi
else
  echo "==> Reusing prebuilt binaries from ${BIN_DIR}"
fi

build_one() {
  local tid="$1"
  local meta_json
  meta_json="$(python3 "${TEMPLATES_PY}" get "${tid}")"

  local tpl_name default_port local_tag dockerfile_path binaries_str
  tpl_name="$(printf '%s' "${meta_json}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["agent37"]["template_name"])')"
  default_port="$(printf '%s' "${meta_json}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["agent37"]["default_port"])')"
  local_tag="$(printf '%s' "${meta_json}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["build"]["local_tag"])')"
  dockerfile_path="$(printf '%s' "${meta_json}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["build"]["dockerfile_path"])')"
  binaries_str="$(printf '%s' "${meta_json}" | python3 -c 'import json,sys; print(" ".join(json.load(sys.stdin)["build"]["binaries"]))')"

  [[ -n "${NAME_OVERRIDE}" ]] && tpl_name="${NAME_OVERRIDE}"
  [[ -n "${PORT_OVERRIDE}" ]] && default_port="${PORT_OVERRIDE}"
  [[ -n "${TAG_OVERRIDE}" ]] && local_tag="${TAG_OVERRIDE}"

  local stage_dir
  if [[ -n "${STAGE_ONLY_DIR}" ]]; then
    stage_dir="${STAGE_ONLY_DIR}"
    mkdir -p "${stage_dir}"
  else
    stage_dir="${WORK_TMP}/stage-${tid}"
    mkdir -p "${stage_dir}"
  fi

  for b in ${binaries_str}; do
    if [[ ! -f "${BIN_DIR}/${b}" ]]; then
      echo "Missing required binary ${BIN_DIR}/${b} for template ${tid}" >&2
      exit 1
    fi
    cp "${BIN_DIR}/${b}" "${stage_dir}/${b}"
  done
  cp "${dockerfile_path}" "${stage_dir}/Dockerfile"

  echo "==> Staged template '${tid}' (agent37=${tpl_name}, port=${default_port})"
  ls -lh "${stage_dir}"

  case "${MODE}" in
    stage)
      echo "==> Staged build context at ${stage_dir}"
      ;;
    local)
      echo "==> Building local Docker image ${local_tag} for template '${tid}' (linux/${TARGET_ARCH})"
      docker_args=(build --platform "linux/${TARGET_ARCH}" -t "${local_tag}")
      while IFS= read -r kv; do
        [[ -n "${kv}" ]] && docker_args+=(--build-arg "${kv}")
      done < <(printf '%s' "${meta_json}" | python3 -c 'import json,sys; args=json.load(sys.stdin)["build"]["build_args"]; print("\n".join(f"{k}={v}" for k,v in sorted(args.items())))')
      if [[ -n "${CLAUDE_CODE_VERSION}" ]]; then
        docker_args+=(--build-arg "CLAUDE_CODE_VERSION=${CLAUDE_CODE_VERSION}")
      fi
      if [[ -n "${CODEX_VERSION}" ]]; then
        docker_args+=(--build-arg "CODEX_VERSION=${CODEX_VERSION}")
      fi
      docker "${docker_args[@]}" "${stage_dir}"
      echo "==> Built local image: ${local_tag}"
      ;;
    push)
      echo "==> Publishing Agent37 template '${tpl_name}' from '${tid}' (default-port=${default_port})"
      npx --yes "agent37@${AGENT37_CLI_VERSION}" templates build "${stage_dir}" \
        --name "${tpl_name}" \
        --default-port "${default_port}"
      echo "==> Published Agent37 template: ${tpl_name}"
      ;;
  esac
}

for tid in "${TARGET_IDS[@]}"; do
  build_one "${tid}"
done
