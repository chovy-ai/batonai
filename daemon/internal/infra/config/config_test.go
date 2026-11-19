package config

import (
	"log/slog"
	"slices"
	"testing"
)

func TestParse(t *testing.T) {
	t.Parallel()
	for _, test := range []struct {
		name      string
		args      []string
		token     string
		wantError bool
	}{
		{"default", nil, "secret", false},
		{"missing token", nil, "", true},
		{"public bind", []string{"--listen", "0.0.0.0:9000"}, "secret", true},
		{"ipv6", []string{"--listen", "[::1]:9000"}, "secret", true},
		{"bad port", []string{"--listen", "127.0.0.1:70000"}, "secret", true},
		{"hostname", []string{"--listen", "localhost:9000"}, "secret", true},
		{"unknown flag", []string{"--unknown"}, "secret", true},
		{"bad origin", []string{"--allowed-origin", "https://example.org/path"}, "secret", true},
		{"bad level", []string{"--log-level", "wrong"}, "secret", true},
		{"version", []string{"--version"}, "", false},
		{"origins", []string{"--allowed-origin", "app://batonai", "--allowed-origin", "http://127.0.0.1:5173"}, "secret", false},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			flags, err := ParseFlags(test.args)
			if err == nil && !flags.Version {
				_, err = Resolve(flags, test.token, "", "fixture/tls", nil)
			}
			if (err != nil) != test.wantError {
				t.Fatalf("Parse returned %v", err)
			}
		})
	}
}

func TestConfigurationPriorities(t *testing.T) {
	t.Parallel()
	input := []byte(`{"logLevel":"debug","log":{"maxSizeMB":3,"maxFiles":2,"future":true},"dev":{"scenario":"fixture.json"},"extra":true}`)
	for _, tc := range []struct {
		name   string
		args   []string
		env    string
		data   []byte
		level  slog.Level
		source string
	}{
		{"defaults", nil, "", nil, slog.LevelInfo, "default"},
		{"file", nil, "", input, slog.LevelDebug, "daemon.json"},
		{"environment", nil, "warn", input, slog.LevelWarn, "environment"},
		{"flag", []string{"--log-level=error"}, "warn", input, slog.LevelError, "flag"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			flags, err := ParseFlags(tc.args)
			if err != nil {
				t.Fatal(err)
			}
			cfg, err := Resolve(flags, "test-token", tc.env, "fixture/tls", tc.data)
			if err != nil {
				t.Fatal(err)
			}
			if cfg.LogLevel() != tc.level || cfg.LevelSource != tc.source {
				t.Fatalf("got level %v from %q", cfg.LogLevel(), cfg.LevelSource)
			}
			if tc.data != nil && (cfg.Log.MaxSizeMB != 3 || cfg.Log.MaxFiles != 2 ||
				!slices.Equal(cfg.UnknownFields, []string{"extra", "log.future"})) {
				t.Fatalf("unexpected log options or unknown fields: %v %v", cfg.Log, cfg.UnknownFields)
			}
		})
	}
}
