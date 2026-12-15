# syntax=docker/dockerfile:1.7

# Multi-stage Dockerfile for BatonAI backend processes (server/cmd/<service>).
#
# Build from repository root:
#   docker build -f deploy/docker/server.Dockerfile --platform linux/amd64 \
#     --build-arg SERVICE=gateway --build-arg VERSION=v0.1.0 --build-arg COMMIT=$(git rev-parse --short HEAD) \
#     -t <registry>/batonai-gateway:v0.1.0 .
#
#   docker build -f deploy/docker/server.Dockerfile --platform linux/amd64 \
#     --build-arg SERVICE=core --build-arg VERSION=v0.1.0 --build-arg COMMIT=$(git rev-parse --short HEAD) \
#     -t <registry>/batonai-core:v0.1.0 .

ARG GO_IMAGE=golang:1.27.4-alpine
ARG RUNTIME_IMAGE=alpine:3.21

FROM --platform=$BUILDPLATFORM ${GO_IMAGE} AS builder

ARG SERVICE
ARG VERSION=dev
ARG COMMIT=unknown
ARG TARGETOS=linux
ARG TARGETARCH=amd64
ARG GOPROXY

WORKDIR /src

# Copy workspace & module manifests first for layer caching.
COPY go.work go.work.sum ./
COPY daemon/go.mod daemon/go.sum ./daemon/
COPY tools/devtools/go.mod tools/devtools/go.sum ./tools/devtools/
COPY sandboxes/go.mod sandboxes/go.sum ./sandboxes/
COPY server/go.mod server/go.sum ./server/
COPY shared/go.mod shared/go.sum ./shared/

# Download only dependencies reachable from server/.
RUN --mount=type=cache,target=/go/pkg/mod \
    cd server && go mod download

COPY shared/ ./shared/
COPY server/ ./server/
COPY deploy/sandboxes/ ./deploy/sandboxes/

RUN mkdir -p /out/sandboxes && \
    for f in deploy/sandboxes/*/template.yaml; do \
      dir="$(basename "$(dirname "$f")")"; \
      mkdir -p "/out/sandboxes/${dir}"; \
      cp "$f" "/out/sandboxes/${dir}/template.yaml"; \
    done

RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    test -n "${SERVICE}" && test -d "server/cmd/${SERVICE}" && \
    CGO_ENABLED=0 GOOS="${TARGETOS}" GOARCH="${TARGETARCH}" \
    go build -C server -trimpath \
      -ldflags="-s -w -X github.com/chovy-ai/batonai/shared/buildinfo.Version=${VERSION} -X github.com/chovy-ai/batonai/shared/buildinfo.Commit=${COMMIT}" \
      -o /out/server "./cmd/${SERVICE}"

FROM ${RUNTIME_IMAGE} AS runtime

# ca-certificates for outbound TLS, tzdata for logs/timestamps, and /bin/sleep for k8s preStop graceful drain.
RUN apk add --no-cache ca-certificates tzdata && \
    addgroup -g 10001 -S batonai && \
    adduser -u 10001 -S -G batonai -H -s /sbin/nologin batonai

COPY --from=builder /out/server /usr/local/bin/batonai-server
COPY --from=builder /out/sandboxes /etc/batonai/sandboxes

ENV BATONAI_SANDBOX_TEMPLATES_DIR=/etc/batonai/sandboxes

USER 10001:10001

ENTRYPOINT ["/usr/local/bin/batonai-server"]
