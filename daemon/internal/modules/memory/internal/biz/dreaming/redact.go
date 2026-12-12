package dreaming

import (
	"regexp"
	"strings"
)

// MaxToolOutputBytes bounds each exported tool output block (§7.2.2).
const MaxToolOutputBytes = 2048

const redactedPlaceholder = "[REDACTED]"

type redactionRule struct {
	re   *regexp.Regexp
	repl string
}

func redactionRules() []redactionRule {
	return []redactionRule{
		{
			re:   regexp.MustCompile(`(?s)-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----.*?-----END [A-Z0-9 ]*PRIVATE KEY-----`),
			repl: redactedPlaceholder,
		},
		{
			re:   regexp.MustCompile(`(?i)\b(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}`),
			repl: "${1}" + redactedPlaceholder,
		},
		{
			re:   regexp.MustCompile(`\b(?:sk-ant-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35})\b`),
			repl: redactedPlaceholder,
		},
		{
			re:   regexp.MustCompile(`(?i)\b([A-Z0-9_]*(?:API_KEY|ACCESS_KEY|SECRET_KEY|PRIVATE_KEY|AUTH_TOKEN|ACCESS_TOKEN|REFRESH_TOKEN|PASSWORD|SECRET|TOKEN)\s*[=:]\s*)(?:"[^"\n]{6,}"|'[^'\n]{6,}'|[^\s;,'"]{6,})`),
			repl: "${1}" + redactedPlaceholder,
		},
		{
			re:   regexp.MustCompile(`(?i)("(?:api_key|apikey|access_token|refresh_token|auth_token|token|secret|password|private_key)"\s*:\s*")([^"\n]{6,})(")`),
			repl: "${1}" + redactedPlaceholder + "${3}",
		},
	}
}

// RedactSecrets replaces secret-like tokens, keys, and credential assignments (§7.2.2).
func RedactSecrets(text string) string {
	if text == "" {
		return ""
	}
	out := text
	for _, rule := range redactionRules() {
		out = rule.re.ReplaceAllString(out, rule.repl)
	}
	return out
}

// TruncateToolOutput redacts secrets and caps large tool output blocks (§7.2.2).
func TruncateToolOutput(text string) string {
	cleaned := RedactSecrets(text)
	if len(cleaned) <= MaxToolOutputBytes {
		return cleaned
	}
	cut := MaxToolOutputBytes
	for cut > 0 && (cleaned[cut]&0xC0) == 0x80 {
		cut--
	}
	return strings.TrimRight(cleaned[:cut], "\n") + "\n... [truncated]"
}
