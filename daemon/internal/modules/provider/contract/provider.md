# Provider catalog

`ListProviders` probes installed providers and reports their availability, versions, known failure reasons and human-readable launch commands. The command preview uses `claude` or `codex app-server` even when the runtime is unavailable. The in-process scripted provider has no command preview. The development build can include the scripted provider. `ListModels` reads model identifiers and their supported reasoning efforts and service tiers through `platform/agentrun`.

Provider probes and model reads can fail. Request callers receive the registered business code and use the trace ID to find the provider error.
