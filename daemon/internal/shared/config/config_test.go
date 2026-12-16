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
		{"inherited socket", []string{"--listen", "fd:3"}, "secret", false},
		{"stdio descriptor", []string{"--listen", "fd:2"}, "secret", true},
		{"malformed descriptor", []string{"--listen", "fd:x"}, "secret", true},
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
				_, err = Resolve(flags, test.token, "fixture/tls", nil)
			}
			if (err != nil) != test.wantError {
				t.Fatalf("Parse returned %v", err)
			}
		})
	}
}

func TestListenFD(t *testing.T) {
	t.Parallel()
	flags, err := ParseFlags([]string{"--listen", "fd:3"})
	if err != nil {
		t.Fatalf("ParseFlags: %v", err)
	}
	cfg, err := Resolve(flags, "secret", "fixture/tls", nil)
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if cfg.ListenFD() != 3 || cfg.ListenAddress() != "" {
		t.Fatalf("listen fd=%d address=%q", cfg.ListenFD(), cfg.ListenAddress())
	}
}

func TestConfigurationPriorities(t *testing.T) {
	t.Parallel()
	input := []byte(`{"log_level":"debug","log":{"max_size_mb":3,"max_files":2,"future":true},"dev":{"scenario":"fixture.json"},"extra":true}`)
	for _, tc := range []struct {
		name   string
		args   []string
		data   []byte
		level  slog.Level
		source string
	}{
		{"defaults", nil, nil, slog.LevelInfo, "default"},
		{"file", nil, input, slog.LevelDebug, "daemon.json"},
		{"flag", []string{"--log-level=error"}, input, slog.LevelError, "flag"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			flags, err := ParseFlags(tc.args)
			if err != nil {
				t.Fatal(err)
			}
			cfg, err := Resolve(flags, "test-token", "fixture/tls", tc.data)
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

func TestCloudServerURL(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name string
		data []byte
		want string
	}{
		{"default", nil, DefaultServerURL},
		{"file", []byte(`{"cloud":{"server_url":"https://cloud.example.com"}}`), "https://cloud.example.com"},
		{"off", []byte(`{"cloud":{"server_url":""}}`), ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			cfg, err := Resolve(Flags{}, "test-token", "fixture/tls", tc.data)
			if err != nil {
				t.Fatal(err)
			}
			if got := cfg.CloudSettings().ServerURL; got != tc.want {
				t.Fatalf("server url = %q, want %q", got, tc.want)
			}
		})
	}
}
