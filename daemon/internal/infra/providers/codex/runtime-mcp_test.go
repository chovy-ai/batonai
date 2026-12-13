package codex

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestInheritedMCPRetainsNativeOptions(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	config := "[mcp_servers.local]\ncommand='node'\nenv_vars=['GITHUB_TOKEN']\nstartup_timeout_sec=20\ndisabled_tools=['write']\n[mcp_servers.local.env]\nMODE='fixture'\n"
	if err := os.WriteFile(filepath.Join(dir, codexConfigFile), []byte(config), 0o600); err != nil {
		t.Fatal(err)
	}
	a := &Adapter{localHome: dir}
	values, err := a.RuntimeMCPServers(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if len(values) != 1 {
		t.Fatalf("unexpected catalog: %+v", values)
	}
	env := map[string]string{}
	got, err := mcpConfig(env, &values[0].Server, nil)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, values[0].Server.NativeConfig) || len(env) != 0 {
		t.Fatal("native settings changed or credentials promoted to process")
	}
	got["command"] = "changed"
	if values[0].Server.NativeConfig["command"] != "node" {
		t.Fatal("mutated source configuration")
	}
}
