// Package issuemcp adapts stdio MCP tool calls to the daemon's IssueToolService Connect RPC.
package issuemcp

// Config identifies the daemon endpoint and active issue task credentials for the stdio MCP bridge.
type Config struct {
	Endpoint    string
	Fingerprint string
	IssueID     string
	SessionID   string
	Token       string
}
