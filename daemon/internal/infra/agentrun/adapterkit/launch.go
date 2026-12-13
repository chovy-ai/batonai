package adapterkit

import (
	"fmt"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

// ValidateLaunch protects the provider's transport, session identity and generated configuration.
func ValidateLaunch(provider agentrun.Provider, launch *agentrun.Launch) error {
	if launch == nil {
		return nil
	}
	for key := range launch.Env {
		if reservedEnv(key) {
			return fmt.Errorf("launch environment variable %q is reserved: %w", key, agentrun.ErrInvalid)
		}
		if key == "" || strings.ContainsAny(key, "=\x00") {
			return fmt.Errorf("invalid launch environment variable name: %w", agentrun.ErrInvalid)
		}
	}
	for i, arg := range launch.Args {
		flag, value, inline := strings.Cut(arg, "=")
		if reservedArg(provider, flag) {
			return fmt.Errorf("launch argument %q is reserved: %w", flag, agentrun.ErrInvalid)
		}
		if provider == agentrun.ProviderCodex && codexConfigArg(launch.Args, i, flag, value, inline) {
			return fmt.Errorf("launch argument overrides managed codex configuration: %w", agentrun.ErrInvalid)
		}
	}
	return nil
}

func reservedEnv(key string) bool {
	switch strings.ToUpper(key) {
	case "CLAUDE_CONFIG_DIR", "CODEX_HOME", "HOME", "USERPROFILE", "CLAUDECODE",
		"CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_EXECPATH", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_SSE_PORT",
		"CLAUDE_SECURESTORAGE_CONFIG_DIR", "TRACEPARENT":
		return true
	}
	key = strings.ToUpper(key)
	return strings.HasPrefix(key, "BATONAI_") || strings.HasPrefix(key, "CLAUDECODE_")
}

func reservedArg(provider agentrun.Provider, flag string) bool {
	if flag == "--" {
		return true
	}
	switch provider {
	case agentrun.ProviderClaude:
		return slices.Contains([]string{
			"-p", "--print", "-r", "--resume", "-c", "--continue", "--session-id", "--fork-session",
			"--resume-session-at", "--no-session-persistence", "--input-format", "--output-format",
			"--verbose", "--include-partial-messages", "--permission-prompt-tool",
			"--mcp-config", "--strict-mcp-config", "--allowedTools", "--allowed-tools",
			"--disallowedTools", "--disallowed-tools", "--permission-mode",
			"--dangerously-skip-permissions", "--allow-dangerously-skip-permissions",
			"--system-prompt", "--system-prompt-file", "--append-system-prompt", "--append-system-prompt-file",
			"--system-prompt-snapshot",
			"--settings", "--setting-sources", "--model", "--effort",
		}, flag)
	case agentrun.ProviderCodex:
		return slices.Contains([]string{"--listen"}, flag)
	case agentrun.ProviderAntigravity:
		return slices.Contains([]string{
			"--stdio", "--worker", "--login", "--process-per-session",
			"--dangerously-skip-permissions",
			"--gemini-dir", "--gemini_dir",
			"--app-data-dir", "--app_data_dir",
			"--cli_dir_name",
		}, flag)
	case agentrun.ProviderScripted:
		return false
	}
	return false
}

func codexConfigArg(args []string, index int, flag, value string, inline bool) bool {
	switch {
	case flag == "-c" || flag == "--config" || flag == "--enable" || flag == "--disable":
		if !inline && index+1 < len(args) {
			value = args[index+1]
		}
		if flag == "--enable" {
			return value == "memories"
		}
		if flag == "--disable" {
			return value == "default_mode_request_user_input"
		}
	case strings.HasPrefix(flag, "-c") && !strings.HasPrefix(flag, "--"):
		value = args[index][2:]
	default:
		return false
	}
	key, _, _ := strings.Cut(value, "=")
	if strings.Trim(strings.TrimSpace(key), "'\"") == "features" {
		return true
	}
	for part := range strings.SplitSeq(key, ".") {
		switch strings.Trim(strings.TrimSpace(part), "'\"") {
		case "mcp_servers", "skills", "memories", "hooks", "notify", "plugins", "marketplaces":
			return true
		}
	}
	return false
}

// MergeEnv overlays name/value entries onto the existing environment.
// Each key is emitted once, including on systems where duplicate keys resolve differently.
func MergeEnv(base []string, overlays ...map[string]string) []string {
	env := make([]string, 0, len(base))
	positions := make(map[string]int, len(base))
	put := func(key, entry string) {
		if i, ok := positions[key]; ok {
			env[i] = entry
			return
		}
		positions[key] = len(env)
		env = append(env, entry)
	}
	for _, entry := range base {
		key, _, _ := strings.Cut(entry, "=")
		put(key, entry)
	}
	for _, overlay := range overlays {
		for key, value := range overlay {
			put(key, key+"="+value)
		}
	}
	return env
}
