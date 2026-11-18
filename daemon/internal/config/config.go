// Package config parses and validates daemon startup configuration.
package config

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/url"
	"strconv"
)

// Values provides read-only application configuration.
type Values interface {
	ListenAddress() string
	LogLevel() slog.Level
	Token() string
	TLSDirectory() string
	AllowedOrigins() []string
	ExitOnStdinEOF() bool
}

// Config stores validated command-line settings.
type Config struct {
	Address     string
	Level       slog.Level
	ShowVersion bool
	TokenValue  string
	TLSDir      string
	Origins     []string
	ExitOnEOF   bool
}

// ListenAddress returns the configured bind address.
func (c *Config) ListenAddress() string { return c.Address }

// LogLevel returns the structured logging threshold.
func (c *Config) LogLevel() slog.Level { return c.Level }

// Token returns the ephemeral parent-provided credential.
func (c *Config) Token() string { return c.TokenValue }

// TLSDirectory returns the directory reserved for the server certificate.
func (c *Config) TLSDirectory() string { return c.TLSDir }

// AllowedOrigins returns a copy of the permitted browser origins.
func (c *Config) AllowedOrigins() []string { return append([]string(nil), c.Origins...) }

// ExitOnStdinEOF reports whether closing stdin requests shutdown.
func (c *Config) ExitOnStdinEOF() bool { return c.ExitOnEOF }

// Parse validates flags and environment before any network listener is opened.
func Parse(args []string, token string) (*Config, error) {
	c := &Config{}
	flags := flag.NewFlagSet("daemon", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&c.Address, "listen", "127.0.0.1:0", "HTTPS listen address")
	flags.StringVar(&c.TLSDir, "tls-dir", "", "directory for the loopback TLS identity")
	flags.BoolVar(&c.ShowVersion, "version", false, "print build version")
	level := flags.String("log-level", "info", "log level")
	flags.BoolVar(&c.ExitOnEOF, "exit-on-stdin-eof", true, "exit when parent stdin closes")
	flags.Func("allowed-origin", "allowed browser origin (repeatable)", func(value string) error {
		parsed, err := url.Parse(value)
		if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https" && parsed.Scheme != "app") || parsed.User != nil || parsed.Path != "" || parsed.RawQuery != "" || parsed.Fragment != "" {
			return fmt.Errorf("invalid origin: %q", value)
		}
		c.Origins = append(c.Origins, value)
		return nil
	})
	if err := flags.Parse(args); err != nil {
		return nil, fmt.Errorf("parse flags: %w", err)
	}
	if flags.NArg() != 0 {
		return nil, errors.New("unexpected positional arguments")
	}
	if c.ShowVersion {
		return c, nil
	}
	if err := c.Level.UnmarshalText([]byte(*level)); err != nil {
		return nil, fmt.Errorf("parse log level: %w", err)
	}
	host, port, err := net.SplitHostPort(c.Address)
	if err != nil {
		return nil, fmt.Errorf("invalid listen address: %w", err)
	}
	number, err := strconv.Atoi(port)
	if err != nil || number < 0 || number > 65535 {
		return nil, errors.New("invalid listen port")
	}
	if host != "127.0.0.1" {
		return nil, errors.New("daemon must listen on 127.0.0.1")
	}
	if token == "" {
		return nil, errors.New("BATONAI_DAEMON_TOKEN is required")
	}
	if c.TLSDir == "" {
		return nil, errors.New("--tls-dir is required")
	}
	c.TokenValue = token
	return c, nil
}
