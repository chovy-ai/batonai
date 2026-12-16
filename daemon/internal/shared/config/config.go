// Package config parses and validates daemon startup configuration.
package config

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/url"
	"slices"
	"strconv"
	"strings"
)

// Values supplies the resolved daemon settings to composition providers.
type Values interface {
	ListenAddress() string
	ListenFD() int
	LogLevel() slog.Level
	Token() string
	TLSDirectory() string
	AllowedOrigins() []string
	ExitOnStdinEOF() bool
	AgentSettings() Agents
	CloudSettings() Cloud
	DevSettings() *Dev
}

// Flags holds settings provided on the command line.
type Flags struct {
	Version   bool
	address   string
	level     string
	origins   []string
	exitOnEOF bool
}

// Default log rotation: files of DefaultLogMaxSizeMB, DefaultLogMaxFiles files in total (decision D3).
const (
	DefaultLogMaxSizeMB = 10
	DefaultLogMaxFiles  = 5
)

// Log configures size-based rotation of daemon logs. MaxFiles counts the active file.
type Log struct {
	MaxSizeMB int `json:"max_size_mb"`
	MaxFiles  int `json:"max_files"`
}

// Agent session limits copied from chovy-multica (§9.3.16).
const (
	DefaultMaxRunningTurns    = 100
	DefaultMaxIdleProcesses   = 4
	DefaultIdleTimeoutMinutes = 30
)

// AgentCLI configures one provider's executable; an empty Path means automatic lookup.
type AgentCLI struct {
	Path string `json:"path"`
	// Local directories are injected by the composition root or tests.
	LocalHome       string `json:"-"`
	LocalAgentsHome string `json:"-"`
}

// Agents configures agent executables and session limits.
type Agents struct {
	Claude             AgentCLI `json:"claude"`
	Codex              AgentCLI `json:"codex"`
	Antigravity        AgentCLI `json:"antigravity"`
	MaxRunningTurns    int      `json:"max_running_turns"`
	MaxIdleProcesses   int      `json:"max_idle_processes"`
	IdleTimeoutMinutes int      `json:"idle_timeout_minutes"`
}

// DefaultServerURL is the deployed cloud server (Lighthouse, no domain or TLS yet).
const DefaultServerURL = "http://101.33.221.22"

// Cloud locates the BatonAI cloud server. ServerURL is the gateway's absolute http(s) base URL,
// DefaultServerURL unless daemon.json sets it; an explicit empty value turns cloud features
// (message attachments) off and they fail.
type Cloud struct {
	ServerURL string `json:"server_url"`
}

// Dev describes optional dev-only adapters.
type Dev struct {
	AgentProvider string `json:"agent_provider"`
	Scenario      string `json:"scenario"`
}

type fileSettings struct {
	LogLevel string `json:"log_level"`
	Log      Log    `json:"log"`
	Agents   Agents `json:"agents"`
	Cloud    Cloud  `json:"cloud"`
	Dev      *Dev   `json:"dev"`
}

// Config holds validated startup settings.
type Config struct {
	flags         Flags
	token         string
	tls           string
	level         slog.Level
	LevelSource   string
	Log           Log
	Agents        Agents
	Cloud         Cloud
	Dev           *Dev
	UnknownFields []string
}

// ListenAddress returns the configured loopback TCP bind address; it is empty when ListenFD is set.
func (c *Config) ListenAddress() string {
	if c.ListenFD() != 0 {
		return ""
	}
	return c.flags.address
}

// ListenFD returns the inherited connection descriptor to serve (`--listen fd:<n>`), or 0 for TCP.
func (c *Config) ListenFD() int {
	fd, _ := parseListenFD(c.flags.address)
	return fd
}

// LogLevel returns the structured logging threshold.
func (c *Config) LogLevel() slog.Level { return c.level }

// Token returns the ephemeral parent-provided credential.
func (c *Config) Token() string { return c.token }

// TLSDirectory returns the directory reserved for the server certificate.
func (c *Config) TLSDirectory() string { return c.tls }

// AllowedOrigins returns a copy of the permitted browser origins.
func (c *Config) AllowedOrigins() []string { return slices.Clone(c.flags.origins) }

// ExitOnStdinEOF reports whether closing stdin requests shutdown.
func (c *Config) ExitOnStdinEOF() bool { return c.flags.exitOnEOF }

// AgentSettings returns the agent executables and limits.
func (c *Config) AgentSettings() Agents { return c.Agents }

// CloudSettings returns the cloud server location.
func (c *Config) CloudSettings() Cloud { return c.Cloud }

// DevSettings returns a copy of the optional development settings.
func (c *Config) DevSettings() *Dev {
	if c.Dev == nil {
		return nil
	}
	out := *c.Dev
	return &out
}

// fdListenPrefix selects an inherited, already connected socket in `--listen`. Only the sandbox
// executor uses it: the sandbox program creates a socket pair and passes one end, so the parent is
// the only peer and there is no address anyone else could connect to (architecture §9.11.10).
const fdListenPrefix = "fd:"

// parseListenFD reads `fd:<n>`. ok reports the prefix; the descriptor must not be stdio.
func parseListenFD(address string) (fd int, ok bool) {
	value, ok := strings.CutPrefix(address, fdListenPrefix)
	if !ok {
		return 0, false
	}
	fd, err := strconv.Atoi(value)
	if err != nil || fd < 3 {
		return 0, true
	}
	return fd, true
}

// ParseFlags validates the CLI syntax before any local files are accessed.
func ParseFlags(args []string) (Flags, error) {
	var values Flags
	flags := flag.NewFlagSet("daemon", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&values.address, "listen", "127.0.0.1:0", "HTTPS listen address, or fd:<n> for an inherited connected socket")
	flags.BoolVar(&values.Version, "version", false, "print build version")
	flags.StringVar(&values.level, "log-level", "", "log level override")
	flags.BoolVar(&values.exitOnEOF, "exit-on-stdin-eof", true, "exit when parent stdin closes")
	flags.Func("allowed-origin", "allowed browser origin (repeatable)", func(value string) error {
		if !validOrigin(value) {
			return errors.New("invalid allowed origin")
		}
		values.origins = append(values.origins, value)
		return nil
	})
	if err := flags.Parse(args); err != nil {
		return Flags{}, fmt.Errorf("parse flags: %w", err)
	}
	if flags.NArg() != 0 {
		return Flags{}, errors.New("unexpected positional arguments")
	}
	if fd, ok := parseListenFD(values.address); ok && !values.Version {
		if fd == 0 {
			return Flags{}, errors.New("listen descriptor must be a number of at least 3")
		}
		return values, nil
	}
	if !values.Version {
		host, port, err := net.SplitHostPort(values.address)
		if err != nil {
			return Flags{}, fmt.Errorf("parse listen address: %w", err)
		}
		number, err := strconv.Atoi(port)
		if err != nil || number < 0 || number > 65535 {
			return Flags{}, errors.New("invalid listen port")
		}
		if host != "127.0.0.1" {
			return Flags{}, errors.New("daemon must listen on 127.0.0.1")
		}
	}
	return values, nil
}

func validServerURL(value string) bool {
	parsed, err := url.Parse(value)
	return err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != "" &&
		parsed.RawQuery == "" && parsed.Fragment == ""
}

func validOrigin(value string) bool {
	if value == "tool://batonlab" {
		return true
	}
	parsed, err := url.Parse(value)
	return err == nil && parsed.Host != "" &&
		(parsed.Scheme == "http" || parsed.Scheme == "https" || parsed.Scheme == "app") &&
		parsed.User == nil && parsed.Path == "" && parsed.RawQuery == "" && parsed.Fragment == ""
}

// Resolve combines flags, daemon.json, and defaults in that order.
func Resolve(flags Flags, token, tlsDir string, data []byte) (*Config, error) {
	if token == "" {
		return nil, errors.New("BATONAI_DAEMON_TOKEN is required")
	}
	settings := fileSettings{
		LogLevel: "info",
		Log:      Log{MaxSizeMB: DefaultLogMaxSizeMB, MaxFiles: DefaultLogMaxFiles},
		Agents: Agents{
			MaxRunningTurns: DefaultMaxRunningTurns, MaxIdleProcesses: DefaultMaxIdleProcesses,
			IdleTimeoutMinutes: DefaultIdleTimeoutMinutes,
		},
		Cloud: Cloud{ServerURL: DefaultServerURL},
	}
	var fields map[string]json.RawMessage
	if data != nil {
		if err := json.Unmarshal(data, &fields); err != nil {
			return nil, fmt.Errorf("read daemon.json object: %w", err)
		}
		if fields == nil {
			return nil, errors.New("daemon.json must be a JSON object")
		}
		if err := json.Unmarshal(data, &settings); err != nil {
			return nil, fmt.Errorf("decode daemon.json settings: %w", err)
		}
	}
	if settings.Log.MaxSizeMB < 1 || settings.Log.MaxFiles < 1 {
		return nil, errors.New("log.max_size_mb and log.max_files must be positive")
	}
	if a := settings.Agents; a.MaxRunningTurns < 1 || a.MaxIdleProcesses < 0 || a.IdleTimeoutMinutes < 1 {
		return nil, errors.New("agents.max_running_turns and agents.idle_timeout_minutes must be positive and agents.max_idle_processes not negative")
	}
	if url := settings.Cloud.ServerURL; url != "" && !validServerURL(url) {
		return nil, errors.New("cloud.server_url must be an absolute http or https URL")
	}
	level, source := settings.LogLevel, "default"
	if _, ok := fields["log_level"]; ok {
		source = "daemon.json"
	}
	if flags.level != "" {
		level, source = flags.level, "flag"
	}
	cfg := &Config{flags: flags, token: token, tls: tlsDir, LevelSource: source, Log: settings.Log, Agents: settings.Agents, Cloud: settings.Cloud, Dev: settings.Dev}
	if err := cfg.level.UnmarshalText([]byte(level)); err != nil {
		return nil, fmt.Errorf("parse log level: %w", err)
	}
	var err error
	cfg.UnknownFields, err = unknownFields(fields)
	if err != nil {
		return nil, err
	}
	return cfg, nil
}

func unknownFields(fields map[string]json.RawMessage) ([]string, error) {
	var unknown []string
	for key, raw := range fields {
		switch key {
		case "log_level":
		case "log", "dev", "agents", "cloud":
			var children map[string]json.RawMessage
			if err := json.Unmarshal(raw, &children); err != nil {
				return nil, fmt.Errorf("decode daemon.json %s: %w", key, err)
			}
			for name := range children {
				if !slices.Contains(configKeys(key), name) {
					unknown = append(unknown, key+"."+name)
				}
			}
		default:
			unknown = append(unknown, key)
		}
	}
	slices.Sort(unknown)
	return unknown, nil
}

func configKeys(group string) []string {
	switch group {
	case "log":
		return []string{"max_size_mb", "max_files"}
	case "agents":
		return []string{"claude", "codex", "antigravity", "max_running_turns", "max_idle_processes", "idle_timeout_minutes"}
	case "cloud":
		return []string{"server_url"}
	default:
		return []string{"agent_provider", "scenario"}
	}
}
