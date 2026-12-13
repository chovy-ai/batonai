package adapterkit

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestReadRuntimeMCPServers(t *testing.T) {
	t.Parallel()
	tests := []struct{ name, file, data string }{
		{"json", ".claude.json", `{"mcpServers":{"z":{"type":"http","url":"https://example.test/mcp","headers":{"Authorization":"secret"}},"a":{"command":"node","args":["tool.js"],"env":{"KEY":"secret"}},"disabled":{"command":"node","disabled":true}},"projects":{"/repo":{"mcpServers":{"project":{"command":"must-not-inherit"}}}}}`},
		{"toml", "config.toml", "[mcp_servers.z]\nurl='https://example.test/mcp'\n[mcp_servers.z.http_headers]\nAuthorization='secret'\n[mcp_servers.a]\ncommand='node'\nargs=['tool.js']\nstartup_timeout_sec=20\n[mcp_servers.a.env]\nKEY='secret'\n[mcp_servers.disabled]\ncommand='node'\nenabled=false\n"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			dir := t.TempDir()
			if err := os.WriteFile(filepath.Join(dir, tc.file), []byte(tc.data), 0o600); err != nil {
				t.Fatal(err)
			}
			servers, err := ReadRuntimeMCPServers(t.Context(), dir, tc.file)
			if err != nil {
				t.Fatal(err)
			}
			checkRuntimeMCPServers(t, servers, filepath.Join(dir, tc.file))
			if tc.name == "toml" && servers[0].Server.NativeConfig["startup_timeout_sec"] != int64(20) {
				t.Fatal("TOML integer type lost")
			}
		})
	}
}

func TestRuntimeMCPMissingAndInvalidFiles(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	if got, err := ReadRuntimeMCPServers(t.Context(), dir, "absent.json"); err != nil || len(got) != 0 {
		t.Fatalf("missing file: %v, %v", got, err)
	}
	for _, data := range []string{`{`, `{"mcpServers":{"bad":null}}`, `{"mcpServers":{"bad":{"command":"node","url":"https://example.test"}}}`, `{"mcpServers":{"bad":{"command":"node","args":[42]}}}`} {
		if err := os.WriteFile(filepath.Join(dir, "config.json"), []byte(data), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, err := ReadRuntimeMCPServers(t.Context(), dir, "config.json"); err == nil {
			t.Fatalf("accepted invalid config %s", data)
		}
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err := ReadRuntimeMCPServers(ctx, dir, "config.json"); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancel: %v", err)
	}
}

func TestInheritedMCPSecretsAreRedacted(t *testing.T) {
	t.Parallel()
	redact := ProviderRedactor(nil, []agentrun.MCPServer{{NativeConfig: map[string]any{
		"headers": map[string]any{"Authorization": "header-secret"},
		"oauth":   map[string]any{"clientSecret": "oauth-secret"},
		"env":     map[string]any{"VALUE": "env-secret"},
	}}})
	if got := redact.Text("header-secret oauth-secret env-secret"); got != "[redacted] [redacted] [redacted]" {
		t.Fatalf("credential leaked: %q", got)
	}
}

func checkRuntimeMCPServers(t *testing.T, servers []agentrun.RuntimeMCPServer, path string) {
	t.Helper()
	if len(servers) != 2 || servers[0].Server.Name != "a" || servers[1].Server.Name != "z" {
		t.Fatalf("servers: %+v", servers)
	}
	if servers[0].Server.Env["KEY"] != "secret" || servers[0].Server.Args[0] != "tool.js" {
		t.Fatal("stdio options lost")
	}
	if servers[0].Path != path || servers[1].Server.NativeConfig == nil {
		t.Fatal("source or native options lost")
	}
}
