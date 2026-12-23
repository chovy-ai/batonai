GO_PREFIX := github.com/chovy-ai/batonai
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
COMMIT ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo unknown)
LDFLAGS := -X $(GO_PREFIX)/shared/buildinfo.Version=$(VERSION) -X $(GO_PREFIX)/shared/buildinfo.Commit=$(COMMIT)
LINT_VERSION := v2.15.0
.PHONY: build build-daemon build-daemon-release build-executor build-sandboxes build-server test lint fmt wire wire-check mock tidy gen gen-check gen-index index-check goarch-check arch-check check check-server check-daemon check-sandboxes lint-tool contract contract-search
build: build-daemon build-executor build-sandboxes build-server
# One binary per backend process: bin/gateway, bin/core (docs/server-design.md §13.4).
build-server:
	go build -C server -ldflags '$(LDFLAGS)' -o ../bin/ ./cmd/...
build-sandboxes:
	go build -C sandboxes -ldflags '$(LDFLAGS)' -o ../bin/agent-sandbox ./cmd/agent
build-daemon:
	go build -C daemon -tags dev -ldflags '$(LDFLAGS) -X $(GO_PREFIX)/shared/buildinfo.Channel=dev' -o ../bin/daemon ./cmd/daemon
build-daemon-release:
	go build -C daemon -ldflags '$(LDFLAGS) -X $(GO_PREFIX)/shared/buildinfo.Channel=release' -o ../bin/daemon-release ./cmd/daemon
build-executor:
	go build -C daemon -ldflags '$(LDFLAGS) -X $(GO_PREFIX)/shared/buildinfo.Channel=release' -o ../bin/executor ./cmd/executor
test:
	go test -race ./shared/... ./daemon/... ./server/... ./sandboxes/... ./tools/devtools/...
	go test -race -tags dev -run 'TestDevBuild' ./daemon/cmd/daemon
lint-tool:
	@mkdir -p .tools/bin
	@if ! .tools/bin/golangci-lint version 2>/dev/null | grep -q 'version 2.15.0'; then GOBIN=$(CURDIR)/.tools/bin go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(LINT_VERSION); fi
lint: lint-tool arch-check index-check codes-check
	@set -e; for m in shared server; do (cd $$m && $(CURDIR)/.tools/bin/golangci-lint run); done
	@set -e; for m in daemon sandboxes $(wildcard tools/devtools); do (cd $$m && $(CURDIR)/.tools/bin/golangci-lint run --enable gochecknoglobals && $(CURDIR)/.tools/bin/golangci-lint run --enable gochecknoglobals --build-tags dev); done
fmt: lint-tool
	@set -e; for m in shared daemon server sandboxes tools/devtools; do (cd $$m && $(CURDIR)/.tools/bin/golangci-lint fmt); done
wire:
	go tool -C daemon wire gen -generate_command='go tool wire' ./cmd/daemon
	go tool -C server wire gen -generate_command='go tool wire' ./cmd/...
wire-check:
	node tools/scripts/generated-check.mjs wire
mock:
	go generate ./daemon/internal/... ./server/internal/...
tidy:
	@set -e; for m in shared daemon server sandboxes tools/devtools; do (cd $$m && go mod tidy); done
gen-index:
	node tools/scripts/gen-index.mjs
index-check:
	node tools/scripts/gen-index.mjs --check
contract:
	@if [ -n "$(MOD)" ]; then node tools/scripts/contract.mjs read "$(MOD)"; else node tools/scripts/contract.mjs list; fi
contract-search:
	@if [ -n "$(DOMAIN)" ]; then node tools/scripts/contract.mjs search "$(Q)" --domain "$(DOMAIN)"; else node tools/scripts/contract.mjs search "$(Q)"; fi
.tools/bin/goarch: $(wildcard tools/devtools/cmd/goarch/*.go tools/devtools/internal/archcheck/*.go)
	@mkdir -p .tools/bin
	go build -C tools/devtools -o $(CURDIR)/.tools/bin/goarch ./cmd/goarch
goarch-check: .tools/bin/goarch
	.tools/bin/goarch --root .
arch-check: goarch-check
	node tools/scripts/arch-check.mjs
check: wire-check sqlc-check gen-check lint test deadcode
check-server: lint-tool goarch-check index-check codes-check
	(cd server && $(CURDIR)/.tools/bin/golangci-lint run)
	go test -race ./server/... ./shared/...
check-daemon: lint-tool goarch-check index-check codes-check
	(cd daemon && $(CURDIR)/.tools/bin/golangci-lint run --enable gochecknoglobals && $(CURDIR)/.tools/bin/golangci-lint run --enable gochecknoglobals --build-tags dev)
	go test -race ./daemon/... ./shared/...
	go test -race -tags dev -run 'TestDevBuild' ./daemon/cmd/daemon
check-sandboxes: lint-tool goarch-check index-check codes-check
	(cd sandboxes && $(CURDIR)/.tools/bin/golangci-lint run --enable gochecknoglobals && $(CURDIR)/.tools/bin/golangci-lint run --enable gochecknoglobals --build-tags dev)
	go test -race ./sandboxes/... ./shared/...

# All protobuf code: Connect Go, Kitex, gateway forwarding and TypeScript (tools/scripts/gen-proto.mjs).
gen:
	node tools/scripts/gen-proto.mjs
gen-check:
	node tools/scripts/generated-check.mjs proto

.PHONY: sqlc sqlc-check
sqlc:
	go tool -C daemon sqlc generate
	go tool -C server sqlc generate
sqlc-check:
	node tools/scripts/generated-check.mjs sqlc

.PHONY: build-devtools
build-devtools:
	go build -C tools/devtools -ldflags '$(LDFLAGS)' -o $(CURDIR)/bin/ ./cmd/batonctl ./cmd/batonlab ./cmd/sandboxserver

.PHONY: new-module new-server-module
new-module:
	node tools/scripts/new-module.mjs "$(LAYER)" "$(NAME)"
new-server-module:
	node tools/scripts/new-server-module.mjs "$(SERVICE)" "$(NAME)"

# The dead-code rule: config in tools/deadcode.yaml, checks in tools/scripts/deadcode/.
DEADCODE_VERSION := v0.53.0
.PHONY: deadcode-tool deadcode
deadcode-tool:
	@mkdir -p .tools/bin
	@if ! go version -m .tools/bin/deadcode 2>/dev/null | grep -q 'golang.org/x/tools[[:space:]]*$(DEADCODE_VERSION)'; then GOBIN=$(CURDIR)/.tools/bin go install golang.org/x/tools/cmd/deadcode@$(DEADCODE_VERSION); fi
deadcode: deadcode-tool
	node tools/scripts/deadcode-test.mjs
	node tools/scripts/deadcode.mjs

.PHONY: gen-codes codes-check
gen-codes:
	node tools/scripts/gen-codes.mjs
codes-check:
	node tools/scripts/gen-codes.mjs --check
