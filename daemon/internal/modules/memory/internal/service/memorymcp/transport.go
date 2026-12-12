// Package memorymcp bridges the `batonai_memory` stdio MCP server (`memory_mark`) to the daemon.
package memorymcp

// Config holds the daemon loopback connection details and runtime session ID (M29: no token auth).
type Config struct {
	Endpoint    string
	Fingerprint string
	SessionID   string
}
