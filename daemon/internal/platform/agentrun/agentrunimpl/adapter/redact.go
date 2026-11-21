package adapter

import (
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// Redactor removes known credentials from provider diagnostics, without changing protocol data.
type Redactor struct{ replacer *strings.Replacer }

// ProviderRedactor collects likely credentials from the environment and all per-server values.
func ProviderRedactor(env []string, servers []agentrun.MCPServer) Redactor {
	values := make(map[string]struct{})
	for _, entry := range env {
		key, value, _ := strings.Cut(entry, "=")
		if sensitiveEnv(key) && value != "" {
			values[value] = struct{}{}
		}
	}
	for _, server := range servers {
		for _, value := range server.Env {
			if value != "" {
				values[value] = struct{}{}
			}
		}
	}
	ordered := make([]string, 0, len(values))
	for value := range values {
		ordered = append(ordered, value)
	}
	slices.SortFunc(ordered, func(a, b string) int { return len(b) - len(a) })
	pairs := make([]string, 0, 2*len(ordered))
	for _, value := range ordered {
		pairs = append(pairs, value, "[redacted]")
	}
	return Redactor{replacer: strings.NewReplacer(pairs...)}
}

// Text redacts known credentials from a diagnostic.
func (r Redactor) Text(value string) string {
	if r.replacer == nil {
		return value
	}
	return r.replacer.Replace(value)
}

func sensitiveEnv(key string) bool {
	key = strings.ToUpper(key)
	return strings.Contains(key, "TOKEN") || strings.Contains(key, "SECRET") ||
		strings.Contains(key, "PASSWORD") || strings.HasSuffix(key, "_KEY")
}
