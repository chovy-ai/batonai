package main

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"time"
)

// config is the validated command line and environment configuration of the gateway.
type config struct {
	listen         string
	coreAddress    string
	maxBodyBytes   int
	requestTimeout time.Duration
	exitWait       time.Duration
	authSecret     string
	redisURL       string
	level          slog.Level
	showVersion    bool
}

// LogLevel satisfies logging.Config.
func (c *config) LogLevel() slog.Level { return c.level }

func parseConfig(args []string) (*config, error) {
	c := &config{}
	flags := flag.NewFlagSet("gateway", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&c.listen, "listen", ":8080", "HTTP listen address")
	flags.StringVar(&c.coreAddress, "core-address", "core:8888", "host:port of the core process's headless Service")
	flags.IntVar(&c.maxBodyBytes, "max-body-bytes", 1<<20, "request body limit")
	flags.DurationVar(&c.requestTimeout, "request-timeout", 10*time.Second, "deadline of each forwarded call")
	flags.DurationVar(&c.exitWait, "exit-wait", 10*time.Second, "how long shutdown waits for in-flight requests")
	flags.StringVar(&c.authSecret, "auth-secret", os.Getenv("BATONAI_AUTH_SECRET"), "HMAC secret for verifying user/sandbox Bearer tokens")
	flags.StringVar(&c.redisURL, "redis-url", os.Getenv("REDIS_URL"), "Redis URL for client WebSocket push Pub/Sub")
	flags.BoolVar(&c.showVersion, "version", false, "print build version")
	level := flags.String("log-level", "info", "log level")
	if err := flags.Parse(args); err != nil {
		return nil, fmt.Errorf("parse flags: %w", err)
	}
	if flags.NArg() != 0 {
		return nil, errors.New("parse flags: unexpected positional arguments")
	}
	if err := c.level.UnmarshalText([]byte(*level)); err != nil {
		return nil, fmt.Errorf("parse log level: %w", err)
	}
	return c, nil
}
