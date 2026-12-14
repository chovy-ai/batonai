#!/usr/bin/env bash
# Build and push BatonAI server images (gateway, core, migrate) to Tencent Container Registry (TCR).
#
# Usage:
#   TCR_REGISTRY=ccr.ccs.tencentyun.com/<namespace> ./deploy/scripts/build-push-tcr.sh
#   TCR_REGISTRY=<instance>.tencentcloudcr.com/<namespace> IMAGE_TAG=v0.1.0 ./deploy/scripts/build-push-tcr.sh
#   TCR_REGISTRY=ccr.ccs.tencentyun.com/<namespace> PUSH=false ./deploy/scripts/build-push-tcr.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

: "${TCR_REGISTRY:?Set TCR_REGISTRY, e.g. ccr.ccs.tencentyun.com/<namespace> or <instance>.tencentcloudcr.com/<namespace>}"

TCR_REGISTRY="${TCR_REGISTRY%/}"
COMMIT="$(git -C "${REPO_ROOT}" rev-parse --short HEAD 2>/dev/null || echo unknown)"
VERSION="${VERSION:-$(git -C "${REPO_ROOT}" describe --tags --always --dirty 2>/dev/null || echo dev)}"
IMAGE_TAG="${IMAGE_TAG:-${COMMIT}}"
PLATFORM="${PLATFORM:-linux/amd64}"
PUSH="${PUSH:-true}"
SERVICES="${SERVICES:-gateway core migrate}"

DOCKERFILE="${REPO_ROOT}/deploy/docker/server.Dockerfile"

build_args=(
  --build-arg "VERSION=${VERSION}"
  --build-arg "COMMIT=${COMMIT}"
)
if [[ -n "${GO_IMAGE:-}" ]]; then
  build_args+=(--build-arg "GO_IMAGE=${GO_IMAGE}")
fi
if [[ -n "${RUNTIME_IMAGE:-}" ]]; then
  build_args+=(--build-arg "RUNTIME_IMAGE=${RUNTIME_IMAGE}")
fi
if [[ -n "${GOPROXY:-}" ]]; then
  build_args+=(--build-arg "GOPROXY=${GOPROXY}")
fi

for svc in ${SERVICES}; do
  image="${TCR_REGISTRY}/batonai-${svc}:${IMAGE_TAG}"
  echo "==> Building ${image} (platform=${PLATFORM}, version=${VERSION}, commit=${COMMIT})"

  if [[ "${PUSH}" == "true" ]]; then
    if [[ "${PLATFORM}" == *,* ]]; then
      docker buildx build \
        --platform "${PLATFORM}" \
        --provenance=false \
        --sbom=false \
        --file "${DOCKERFILE}" \
        --build-arg "SERVICE=${svc}" \
        "${build_args[@]}" \
        --tag "${image}" \
        --push \
        "${REPO_ROOT}"
    else
      # Load into local Docker daemon and push via `docker push` so single-platform
      # TCR Personal pushes avoid BuildKit docker-container HTTP/2 stalls and emit
      # standard Docker v2 manifests with per-layer progress.
      docker buildx build \
        --platform "${PLATFORM}" \
        --provenance=false \
        --sbom=false \
        --file "${DOCKERFILE}" \
        --build-arg "SERVICE=${svc}" \
        "${build_args[@]}" \
        --tag "${image}" \
        --load \
        "${REPO_ROOT}"
      echo "==> Pushing ${image}"
      docker push "${image}"
    fi
  else
    docker buildx build \
      --platform "${PLATFORM}" \
      --provenance=false \
      --sbom=false \
      --file "${DOCKERFILE}" \
      --build-arg "SERVICE=${svc}" \
      "${build_args[@]}" \
      --tag "${image}" \
      --load \
      "${REPO_ROOT}"
  fi
done

echo ""
echo "Done."
echo "  Registry: ${TCR_REGISTRY}"
echo "  Tag:      ${IMAGE_TAG}"
echo "  Next:     TCR_REGISTRY=${TCR_REGISTRY} IMAGE_TAG=${IMAGE_TAG} ./deploy/scripts/deploy-tke.sh"
