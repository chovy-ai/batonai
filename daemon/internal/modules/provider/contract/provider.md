# Provider catalog

`ListProviders` probes installed providers and reports their availability, versions, known failure reasons and human-readable launch commands. The command preview uses `claude` or `codex app-server` even when the runtime is unavailable. The in-process scripted provider has no command preview. The development build can include the scripted provider. `ListModels` reads model identifiers and their supported reasoning efforts and service tiers through `platform/agentrun`.

Provider probes and model reads can fail. Request callers receive the registered business code and use the trace ID to find the provider error.

## Global MCP catalog

`ListMCPServers` reads enabled user-scope servers without starting a Provider or contacting MCP endpoints. Claude reads the top-level `mcpServers` in `~/.claude.json` (or `.claude.json` inside the configured source directory); Codex reads `mcp_servers` in its global `config.toml`; Antigravity reads `.gemini/config/mcp_config.json`. Explicit daemon source directories take precedence over Provider environment defaults. Project and plugin catalogs are outside this query.

The RPC `ProviderService/ListMcpServers` accepts `provider` and returns the standard envelope with `data.servers[]`: `name`, `command`, `args`, `url`, `path`. Results sort by name. Missing files produce an empty list. Unreadable or malformed configuration fails the request and preserves the cause in trace logs. Environment values, HTTP headers, OAuth fields and other native options remain in the daemon.

Managed agent sessions merge this catalog with their own MCP definitions on each turn. An exact same-name managed definition replaces the whole inherited entry. BatonAI's reserved tool names cannot be inherited. The merged native configuration participates in the launch fingerprint, so additions, edits and deletions restart the Provider on the next accepted turn. Global files remain read-only. Existing OAuth sessions stored in a Provider-specific managed-home credential store may still require authentication there; catalog membership does not assert endpoint connectivity.

Configuration sources: [Claude Code MCP](https://code.claude.com/docs/en/mcp), [Codex MCP](https://developers.openai.com/codex/mcp), [Antigravity MCP](https://antigravity.google/docs/mcp?tab=cli).
