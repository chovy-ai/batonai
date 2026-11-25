// Package memorymcp adapts stdio MCP tool calls to a daemon's memory RPC.
package memorymcp

// Config identifies the daemon and the single session whose memory the tools can access.
type Config struct {
	Endpoint, Fingerprint, SessionID, Token string
}
