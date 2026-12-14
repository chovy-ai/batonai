GO_PREFIX := github.com/chovy-ai/batonai
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
COMMIT ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo unknown)
LDFLAGS := -X $(GO_PREFIX)/shared/buildinfo.Version=$(VERSION) -X $(GO_PREFIX)/shared/buildinfo.Commit=$(COMMIT)
LINT_VERSION := v2.15.0
.PHONY: build build-daemon build-daemon-release build-sandboxes build-server test lint fmt wire wire-check mock tidy gen gen-check gen-index index-check goarch-check arch-check check lint-tool
build: build-daemon build-sandboxes build-server
# One binary per backend process: bin/gateway, bin/core (docs/server-design.md §13.4).
build-server:
	go build -C server -ldflags '$(LDFLAGS)' -o ../bin/ ./cmd/...
build-sandboxes:
	go build -C sandboxes -ldflags '$(LDFLAGS)' -o ../bin/agent-sandbox ./cmd/agent
build-daemon:
	go build -C daemon -tags dev -ldflags '$(LDFLAGS) -X $(GO_PREFIX)/shared/buildinfo.Channel=dev' -o ../bin/daemon ./cmd/daemon
build-daemon-release:
	go build -C daemon -ldflags '$(LDFLAGS) -X $(GO_PREFIX)/shared/buildinfo.Channel=release' -o ../bin/daemon-release ./cmd/daemon
test:
	go test -race ./shared/... ./daemon/... ./server/... ./sandboxes/... ./devtools/...
	go test -race -tags dev -run 'TestDevBuild' ./daemon/cmd/daemon
lint-tool:
	@mkdir -p .tools/bin
	@if ! .tools/bin/golangci-lint version 2>/dev/null | grep -q 'version 2.15.0'; then GOBIN=$(CURDIR)/.tools/bin go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(LINT_VERSION); fi
lint: lint-tool arch-check index-check codes-check
	@set -e; for m in shared server; do (cd $$m && ../.tools/bin/golangci-lint run); done
	@set -e; for m in daemon sandboxes $(wildcard devtools); do (cd $$m && ../.tools/bin/golangci-lint run --enable gochecknoglobals && ../.tools/bin/golangci-lint run --enable gochecknoglobals --build-tags dev); done
fmt: lint-tool
	@set -e; for m in shared daemon server sandboxes devtools; do (cd $$m && ../.tools/bin/golangci-lint fmt); done
wire:
	go tool -C daemon wire gen -generate_command='go tool wire' ./cmd/daemon
	go tool -C server wire gen -generate_command='go tool wire' ./cmd/...
wire-check:
	node scripts/generated-check.mjs wire
mock:
	go generate ./daemon/internal/... ./server/internal/...
tidy:
	@set -e; for m in shared daemon server sandboxes devtools; do (cd $$m && go mod tidy); done
gen-index:
	node scripts/gen-index.mjs
index-check:
	node scripts/gen-index.mjs --check
.tools/bin/goarch: $(wildcard devtools/cmd/goarch/*.go devtools/internal/archcheck/*.go)
	@mkdir -p .tools/bin
	go build -C devtools -o ../.tools/bin/goarch ./cmd/goarch
goarch-check: .tools/bin/goarch
	.tools/bin/goarch --root .
arch-check: goarch-check
	node scripts/arch-check.mjs
check: wire-check sqlc-check gen-check lint test deadcode

# All protobuf code: Connect Go, Kitex, gateway forwarding and TypeScript (scripts/gen-proto.mjs).
gen:
	node scripts/gen-proto.mjs
gen-check:
	node scripts/generated-check.mjs proto

.PHONY: sqlc sqlc-check
sqlc:
	go tool -C daemon sqlc generate
	go tool -C server sqlc generate
sqlc-check:
	node scripts/generated-check.mjs sqlc

.PHONY: build-devtools
build-devtools:
	go build -C devtools -ldflags '$(LDFLAGS)' -o ../bin/ ./cmd/batonctl ./cmd/batonlab ./cmd/sandboxserver

.PHONY: new-module new-server-module
new-module:
	node scripts/new-module.mjs "$(LAYER)" "$(NAME)"
new-server-module:
	node scripts/new-server-module.mjs "$(SERVICE)" "$(NAME)"

# The dead-code rule: config in deadcode.yaml, checks in scripts/deadcode/.
DEADCODE_VERSION := v0.53.0
.PHONY: deadcode-tool deadcode
deadcode-tool:
	@mkdir -p .tools/bin
	@if ! go version -m .tools/bin/deadcode 2>/dev/null | grep -q 'golang.org/x/tools[[:space:]]*$(DEADCODE_VERSION)'; then GOBIN=$(CURDIR)/.tools/bin go install golang.org/x/tools/cmd/deadcode@$(DEADCODE_VERSION); fi
deadcode: deadcode-tool
	node scripts/deadcode-test.mjs
	node scripts/deadcode.mjs

.PHONY: gen-codes codes-check
gen-codes:
	node scripts/gen-codes.mjs
codes-check:
	node scripts/gen-codes.mjs --check
