// Package config parses and validates server startup configuration.
package config

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"strconv"
)

// Values provides read-only application configuration.
type Values interface {
	ListenAddress() string
	LogLevel() slog.Level
}

// Config stores validated command-line settings.
type Config struct {
	Address     string
	Level       slog.Level
	ShowVersion bool
}

// ListenAddress returns the configured bind address.
func (c *Config) ListenAddress() string { return c.Address }

// LogLevel returns the structured logging threshold.
func (c *Config) LogLevel() slog.Level { return c.Level }

// Parse validates flags and environment before any network listener is opened.
func Parse(args []string, token string) (*Config, error) {
	c := &Config{}
	flags := flag.NewFlagSet("server", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&c.Address, "listen", ":8080", "HTTP listen address")
	flags.BoolVar(&c.ShowVersion, "version", false, "print build version")
	level := flags.String("log-level", "info", "log level")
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
	_ = host
	_ = token
	return c, nil
}
