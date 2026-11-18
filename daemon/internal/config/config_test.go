package config

import "testing"

func TestParse(t *testing.T) {
	t.Parallel()
	for _, test := range []struct {
		name      string
		args      []string
		token     string
		wantError bool
	}{
		{"default", []string{"--tls-dir", "tls"}, "secret", false},
		{"missing TLS directory", nil, "secret", true},
		{"missing token", nil, "", true},
		{"public bind", []string{"--listen", "0.0.0.0:9000"}, "secret", true},
		{"ipv6", []string{"--listen", "[::1]:9000"}, "secret", true},
		{"bad port", []string{"--listen", "127.0.0.1:70000"}, "secret", true},
		{"hostname", []string{"--listen", "localhost:9000"}, "secret", true},
		{"unknown flag", []string{"--unknown"}, "secret", true},
		{"bad origin", []string{"--allowed-origin", "https://example.org/path"}, "secret", true},
		{"bad level", []string{"--log-level", "wrong"}, "secret", true},
		{"version", []string{"--version"}, "", false},
		{"origins", []string{"--tls-dir", "tls", "--allowed-origin", "app://batonai", "--allowed-origin", "http://127.0.0.1:5173"}, "secret", false},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			_, err := Parse(test.args, test.token)
			if (err != nil) != test.wantError {
				t.Fatalf("Parse returned %v", err)
			}
		})
	}
}
