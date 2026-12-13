#!/usr/bin/env bash
# Deploy BatonAI server (Gateway API + Hertz gateway + Kitex core) to Tencent Cloud TKE via Helm.
#
# Usage:
#   TCR_REGISTRY=ccr.ccs.tencentyun.com/<namespace> IMAGE_TAG=<tag> ./deploy/scripts/deploy-tke.sh
#
# Optional env vars:
#   NAMESPACE          Kubernetes namespace (default: batonai)
#   RELEASE_NAME       Helm release name (default: batonai)
#   VALUES_FILE        Values override file (default: deploy/k8s/charts/batonai/values-tke.yaml)
#   IMAGE_PULL_SECRET  Existing imagePullSecret name in NAMESPACE (default: tcr-secret; set empty to skip)
#   SKIP_SMOKE_TEST    Set to true to skip the post-deploy /v1/info check

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

: "${TCR_REGISTRY:?Set TCR_REGISTRY, e.g. ccr.ccs.tencentyun.com/<namespace>}"

TCR_REGISTRY="${TCR_REGISTRY%/}"
IMAGE_TAG="${IMAGE_TAG:-$(git -C "${REPO_ROOT}" rev-parse --short HEAD 2>/dev/null || echo latest)}"
NAMESPACE="${NAMESPACE:-batonai}"
RELEASE_NAME="${RELEASE_NAME:-batonai}"
CHART_DIR="${REPO_ROOT}/deploy/k8s/charts/batonai"
VALUES_FILE="${VALUES_FILE:-${CHART_DIR}/values-tke.yaml}"
IMAGE_PULL_SECRET="${IMAGE_PULL_SECRET-tcr-secret}"
SKIP_SMOKE_TEST="${SKIP_SMOKE_TEST:-false}"

echo "==> Ensuring namespace ${NAMESPACE} exists"
kubectl create namespace "${NAMESPACE}" --dry-run=client -o yaml | kubectl apply -f -

if [[ -n "${IMAGE_PULL_SECRET}" ]] && ! kubectl get secret "${IMAGE_PULL_SECRET}" -n "${NAMESPACE}" >/dev/null 2>&1; then
  echo "Warning: imagePullSecret '${IMAGE_PULL_SECRET}' not found in namespace '${NAMESPACE}'." >&2
  echo "Create it first if your TCR repository is private (see deploy/README.md)." >&2
fi

helm_args=(
  upgrade --install "${RELEASE_NAME}" "${CHART_DIR}"
  --namespace "${NAMESPACE}"
  --values "${VALUES_FILE}"
  --set "global.imageRegistry=${TCR_REGISTRY}"
  --set "global.imageTag=${IMAGE_TAG}"
  --wait
  --timeout 5m
)
if [[ -z "${IMAGE_PULL_SECRET}" ]]; then
  helm_args+=(--set "global.imagePullSecrets={}")
else
  helm_args+=(--set "global.imagePullSecrets[0].name=${IMAGE_PULL_SECRET}")
fi

echo "==> Deploying ${RELEASE_NAME} (tag=${IMAGE_TAG}) to namespace ${NAMESPACE}"
helm "${helm_args[@]}"

echo "==> Verifying pod rollout"
kubectl rollout status "deployment/${RELEASE_NAME}-core" -n "${NAMESPACE}" --timeout=180s
kubectl rollout status "deployment/${RELEASE_NAME}-hertz-gateway" -n "${NAMESPACE}" --timeout=180s

if [[ "${SKIP_SMOKE_TEST}" == "true" ]]; then
  exit 0
fi

echo "==> Waiting for Gateway external IP (Tencent Cloud CLB)"
GATEWAY_IP=""
for _ in $(seq 1 30); do
  GATEWAY_IP="$(kubectl get gateway "${RELEASE_NAME}" -n "${NAMESPACE}" -o jsonpath='{.status.addresses[0].value}' 2>/dev/null || true)"
  if [[ -n "${GATEWAY_IP}" ]]; then
    break
  fi
  sleep 5
done

if [[ -z "${GATEWAY_IP}" ]]; then
  echo "Gateway deployed, but CLB external IP is not assigned yet."
  echo "Check with: kubectl get gateway,svc -n ${NAMESPACE}"
  exit 0
fi

echo "==> Smoke testing http://${GATEWAY_IP}/v1/info"
curl -fsS "http://${GATEWAY_IP}/v1/info"
echo ""
