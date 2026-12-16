package runtime_test

import (
	"maps"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
)

func TestParseConfig(t *testing.T) {
	t.Parallel()

	homeDir := t.TempDir()
	valid := map[string]string{
		"BATONAI_SERVER_URL":          "https://server.batonai.example",
		"BATONAI_SANDBOX_TOKEN":       "tok-123",
		"BATONAI_SANDBOX_CONTROL_KEY": "key-456",
		"BATONAI_SANDBOX_LISTEN":      "127.0.0.1:8080",
		"BATONAI_SANDBOX_HOME":        homeDir,
	}

	cfg, err := runtime.ParseConfig(func(k string) string { return valid[k] })
	if err != nil {
		t.Fatalf("ParseConfig valid: %v", err)
	}
	if cfg.BackgroundGrace != runtime.DefaultBackgroundGrace {
		t.Fatalf("BackgroundGrace = %v, want %v", cfg.BackgroundGrace, runtime.DefaultBackgroundGrace)
	}

	// Credentials may come from the credentials file instead of the environment.
	noCreds := maps.Clone(valid)
	delete(noCreds, "BATONAI_SANDBOX_TOKEN")
	delete(noCreds, "BATONAI_SANDBOX_CONTROL_KEY")
	if _, err := runtime.ParseConfig(func(k string) string { return noCreds[k] }); err != nil {
		t.Fatalf("ParseConfig without env credentials: %v", err)
	}

	valid["BATONAI_SANDBOX_BACKGROUND_GRACE"] = "5m"
	cfg, err = runtime.ParseConfig(func(k string) string { return valid[k] })
	if err != nil {
		t.Fatalf("ParseConfig with grace: %v", err)
	}
	if cfg.BackgroundGrace != 5*time.Minute {
		t.Fatalf("BackgroundGrace = %v, want 5m", cfg.BackgroundGrace)
	}

	cases := []struct {
		name string
		key  string
		val  string
	}{
		{"missing server url", "BATONAI_SERVER_URL", ""},
		{"invalid server scheme", "BATONAI_SERVER_URL", "ftp://example.com"},
		{"invalid listen", "BATONAI_SANDBOX_LISTEN", "8080"},
		{"relative home", "BATONAI_SANDBOX_HOME", "relative/path"},
		{"negative grace", "BATONAI_SANDBOX_BACKGROUND_GRACE", "-1m"},
		{"bad grace", "BATONAI_SANDBOX_BACKGROUND_GRACE", "soon"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			env := make(map[string]string, len(valid))
			maps.Copy(env, valid)
			env[tc.key] = tc.val
			if _, err := runtime.ParseConfig(func(k string) string { return env[k] }); err == nil {
				t.Fatalf("expected error for %s", tc.name)
			}
		})
	}
}
