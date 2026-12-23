# Sandboxes (`sandboxes/`)

Cloud sandbox executor Go module (`github.com/chovy-ai/batonai/sandboxes`). See [docs/architecture.md §9.11](../docs/architecture.md#911-沙箱-sandboxes2026-12-13-确认方案阶段-14-已实施) and [docs/server-design.md §1.1](../docs/server-design.md#11-和沙箱方案架构文档-911的关系2026-12-13-已对齐).

## Role & Structure

- In the cloud, the sandbox is a pure executor: it supervises the stateless executor (`daemon/cmd/executor`), feeds it server commands and reports execution facts to the server through the gateway. The server remains the sole trusted data source and decision centre.
- Entry binary: `sandboxes/cmd/agent` (`make build-sandboxes` → `bin/agent-sandbox`).
- Packages under `sandboxes/internal/` follow the `<module>.go` + `<module>impl/` contract/implementation split; depend only on contracts across packages and inspect contracts first via `make contract MOD=<module>` or `make contract-search Q=<pattern> DOMAIN=sandboxes`.

## Verification

- Fast domain check: `make check-sandboxes`
- Build binary: `make build-sandboxes`
- Full Go verification: `make check`

## Module index

<!-- module-index:start -->
| Module                        | Contract                                                | Implementation                                            | Responsibility                                                                        |
| ----------------------------- | ------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| sandboxes/agent               | sandboxes/internal/agent/agent.go                       | sandboxes/internal/agent/agentimpl/                       | defines the agent sandbox kind contract and error codes                               |
| sandboxes/agent/commandqueue  | sandboxes/internal/agent/commandqueue/commandqueue.go   | sandboxes/internal/agent/commandqueue/commandqueueimpl/   | defines the agent sandbox's local command queue, fed by server push and fallback pull |
| sandboxes/agent/daemonprocess | sandboxes/internal/agent/daemonprocess/daemonprocess.go | sandboxes/internal/agent/daemonprocess/daemonprocessimpl/ | defines the executor process supervisor contract for agent sandboxes                  |
| sandboxes/agent/daemonproxy   | sandboxes/internal/agent/daemonproxy/daemonproxy.go     | sandboxes/internal/agent/daemonproxy/daemonproxyimpl/     | defines the reverse proxy contract for the agent sandbox's executor                   |
| sandboxes/agent/sessionsync   | sandboxes/internal/agent/sessionsync/sessionsync.go     | sandboxes/internal/agent/sessionsync/sessionsyncimpl/     | defines the contract that keeps the server in step with the executor's sessions       |
| sandboxes/httpserver          | sandboxes/internal/httpserver/httpserver.go             | sandboxes/internal/httpserver/httpserverimpl/             | defines the sandbox HTTP server and control endpoint contract                         |
| sandboxes/registry            | sandboxes/internal/registry/registry.go                 | sandboxes/internal/registry/registryimpl/                 | defines the client contract for sandbox registration and status reporting             |
| sandboxes/runtime             | sandboxes/internal/runtime/runtime.go                   | sandboxes/internal/runtime/runtimeimpl/                   | defines the sandbox lifecycle contract, configuration, and Kind interface             |
<!-- module-index:end -->
