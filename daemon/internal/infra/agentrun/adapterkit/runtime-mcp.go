package adapterkit

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"

	"github.com/pelletier/go-toml/v2"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

// ReadRuntimeMCPServers reads only user-scope definitions. Missing files are empty;
// unreadable or malformed configurations fail rather than silently dropping tools.
// Native fields remain intact for the same provider; no credentials leave the daemon.
func ReadRuntimeMCPServers(ctx context.Context, dir, file string) ([]agentrun.RuntimeMCPServer, error) {
	if err := ctx.Err(); err != nil {
		return nil, fmt.Errorf("read runtime MCP servers: %w", err)
	}
	data, err := ReadLocalFile(dir, file)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var config struct {
		Servers  map[string]map[string]any `json:"mcpServers" toml:"mcp_servers"`
		Disabled []string                  `json:"disabledMcpServers"`
	}
	if filepath.Ext(file) == ".toml" {
		err = toml.Unmarshal(data, &config)
	} else {
		err = json.Unmarshal(data, &config)
	}
	if err != nil {
		return nil, fmt.Errorf("decode runtime MCP configuration: %w", err)
	}
	result := make([]agentrun.RuntimeMCPServer, 0, len(config.Servers))
	for _, name := range slices.Sorted(maps.Keys(config.Servers)) {
		native := config.Servers[name]
		if native == nil {
			return nil, fmt.Errorf("read MCP server %q: %w", name, agentrun.ErrInvalid)
		}
		if native["disabled"] == true || native["enabled"] == false || slices.Contains(config.Disabled, name) {
			continue
		}
		server, err := runtimeMCPServer(name, native)
		if err != nil {
			return nil, err
		}
		result = append(result, agentrun.RuntimeMCPServer{Path: filepath.Join(dir, file), Server: server})
	}
	return result, nil
}

func runtimeMCPServer(name string, native map[string]any) (agentrun.MCPServer, error) {
	encoded, err := json.Marshal(native)
	if err != nil {
		return agentrun.MCPServer{}, fmt.Errorf("encode MCP server %q: %w", name, err)
	}
	var entry struct {
		Command   string
		Args      []string
		Env       map[string]string
		URL       string
		ServerURL string `json:"serverUrl"`
		Enabled   *bool
		Disabled  bool
	}
	if err := json.Unmarshal(encoded, &entry); err != nil {
		return agentrun.MCPServer{}, fmt.Errorf("decode MCP server %q: %w", name, err)
	}
	if entry.URL == "" {
		entry.URL = entry.ServerURL
	}
	if name == "" || (entry.Command == "") == (entry.URL == "") {
		return agentrun.MCPServer{}, fmt.Errorf("read MCP server %q transport: %w", name, agentrun.ErrInvalid)
	}
	return agentrun.MCPServer{Name: name, Command: entry.Command, Args: entry.Args, Env: entry.Env, URL: entry.URL, NativeConfig: native}, nil
}
