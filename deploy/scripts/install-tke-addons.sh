#!/usr/bin/env bash
# One-time bootstrap of Gateway API CRDs and F5 NGINX Gateway Fabric on a Tencent Cloud TKE cluster.
#
# Prerequisites:
#   - kubectl configured against the target TKE cluster
#   - helm v3/v4 installed
#
# Usage:
#   ./deploy/scripts/install-tke-addons.sh
#   NGF_VERSION=2.4.2 ./deploy/scripts/install-tke-addons.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

NGF_NAMESPACE="${NGF_NAMESPACE:-nginx-gateway}"
NGF_RELEASE="${NGF_RELEASE:-ngf}"
NGF_VALUES="${NGF_VALUES:-${REPO_ROOT}/deploy/k8s/addons/nginx-gateway-fabric-values.yaml}"
NGF_VERSION="${NGF_VERSION:-}"

echo "==> Checking cluster connectivity"
kubectl cluster-info >/dev/null

if [[ -n "${NGF_VERSION}" ]]; then
  CRD_URL="https://github.com/nginx/nginx-gateway-fabric/config/crd/gateway-api/standard?ref=v${NGF_VERSION#v}"
else
  CRD_URL="https://github.com/nginx/nginx-gateway-fabric/config/crd/gateway-api/standard"
fi

echo "==> Installing Kubernetes Gateway API standard CRDs from ${CRD_URL}"
kubectl kustomize "${CRD_URL}" | kubectl apply --server-side -f -

helm_args=(
  upgrade --install "${NGF_RELEASE}"
  oci://ghcr.io/nginx/charts/nginx-gateway-fabric
  --namespace "${NGF_NAMESPACE}"
  --create-namespace
  --values "${NGF_VALUES}"
  --wait
  --timeout 5m
)
if [[ -n "${NGF_VERSION}" ]]; then
  helm_args+=(--version "${NGF_VERSION#v}")
fi

echo "==> Installing NGINX Gateway Fabric into namespace ${NGF_NAMESPACE}"
helm "${helm_args[@]}"

echo ""
echo "NGINX Gateway Fabric is ready."
kubectl get pods -n "${NGF_NAMESPACE}"
