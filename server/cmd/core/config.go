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

// config is the validated command line and environment configuration of the core process.
type config struct {
	listen           string
	level            slog.Level
	exitWait         time.Duration
	showVersion      bool
	databaseURL      string
	redisURL         string
	cosRegion        string
	cosSecretID      string
	cosSecretKey     string
	cosPrivateBucket string
	cosPublicBucket  string
	cosPublicBaseURL string
}

// LogLevel satisfies logging.Config.
func (c *config) LogLevel() slog.Level { return c.level }

func (c *config) cosConfigured() bool {
	return c.cosRegion != "" ||
		c.cosSecretID != "" ||
		c.cosSecretKey != "" ||
		c.cosPrivateBucket != "" ||
		c.cosPublicBucket != "" ||
		c.cosPublicBaseURL != ""
}

func parseConfig(args []string) (*config, error) {
	c := &config{}
	flags := flag.NewFlagSet("core", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&c.listen, "listen", ":8888", "Kitex listen address")
	flags.DurationVar(&c.exitWait, "exit-wait", 10*time.Second, "how long shutdown waits for in-flight requests")
	flags.BoolVar(&c.showVersion, "version", false, "print build version")
	flags.StringVar(&c.databaseURL, "database-url", os.Getenv("DATABASE_URL"), "PostgreSQL DSN (default: DATABASE_URL)")
	flags.StringVar(&c.redisURL, "redis-url", os.Getenv("REDIS_URL"), "Redis URL for conversation stream state and push (default: REDIS_URL)")
	flags.StringVar(&c.cosRegion, "cos-region", os.Getenv("COS_REGION"), "Tencent Cloud COS region (default: COS_REGION)")
	flags.StringVar(&c.cosSecretID, "cos-secret-id", os.Getenv("COS_SECRET_ID"), "Tencent Cloud COS SecretId (default: COS_SECRET_ID)")
	flags.StringVar(&c.cosSecretKey, "cos-secret-key", os.Getenv("COS_SECRET_KEY"), "Tencent Cloud COS SecretKey (default: COS_SECRET_KEY)")
	flags.StringVar(&c.cosPrivateBucket, "cos-private-bucket", os.Getenv("COS_PRIVATE_BUCKET"), "Tencent Cloud COS private bucket (default: COS_PRIVATE_BUCKET)")
	flags.StringVar(&c.cosPublicBucket, "cos-public-bucket", os.Getenv("COS_PUBLIC_BUCKET"), "Tencent Cloud COS public bucket (default: COS_PUBLIC_BUCKET)")
	flags.StringVar(&c.cosPublicBaseURL, "cos-public-base-url", os.Getenv("COS_PUBLIC_BASE_URL"), "Optional public bucket base/CDN URL (default: COS_PUBLIC_BASE_URL)")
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
