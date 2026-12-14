// Command migrate applies PostgreSQL schema migrations for the core service using goose.
package main

import (
	"context"
	"database/sql"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"syscall"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"

	"github.com/chovy-ai/batonai/server/internal/core/migrations"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

type config struct {
	dsn         string
	direction   string
	timeout     time.Duration
	showVersion bool
}

func main() { os.Exit(run()) }

func run() int {
	cfg, err := parseConfig(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 2
	}
	if cfg.showVersion {
		fmt.Println(buildinfo.Version)
		return 0
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	ctx, cancel := context.WithTimeout(ctx, cfg.timeout)
	defer cancel()

	if err := execute(ctx, cfg); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}

func parseConfig(args []string) (*config, error) {
	c := &config{}
	flags := flag.NewFlagSet("migrate", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&c.dsn, "dsn", os.Getenv("DATABASE_URL"), "PostgreSQL connection DSN (default: DATABASE_URL)")
	flags.StringVar(&c.direction, "direction", "up", "migration command: up, down or status")
	flags.DurationVar(&c.timeout, "timeout", 5*time.Minute, "maximum migration execution time")
	flags.BoolVar(&c.showVersion, "version", false, "print build version")
	if err := flags.Parse(args); err != nil {
		return nil, fmt.Errorf("parse flags: %w", err)
	}
	if flags.NArg() != 0 {
		return nil, errors.New("parse flags: unexpected positional arguments")
	}
	if !c.showVersion && c.dsn == "" {
		return nil, errors.New("parse flags: --dsn or DATABASE_URL is required")
	}
	return c, nil
}

func execute(ctx context.Context, cfg *config) (retErr error) {
	db, err := sql.Open("pgx", cfg.dsn)
	if err != nil {
		return fmt.Errorf("open postgres connection: %w", err)
	}
	defer func() {
		if closeErr := db.Close(); closeErr != nil && retErr == nil {
			retErr = fmt.Errorf("close postgres connection: %w", closeErr)
		}
	}()

	if err := db.PingContext(ctx); err != nil {
		return fmt.Errorf("ping postgres: %w", err)
	}
	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return fmt.Errorf("create postgres migration locker: %w", err)
	}
	provider, err := goose.NewProvider(
		goose.DialectPostgres,
		db,
		migrations.FS,
		goose.WithSessionLocker(locker),
	)
	if err != nil {
		return fmt.Errorf("create goose provider: %w", err)
	}
	return applyDirection(ctx, provider, cfg.direction)
}

func applyDirection(ctx context.Context, provider *goose.Provider, direction string) error {
	switch direction {
	case "up":
		results, err := provider.Up(ctx)
		if err != nil {
			return fmt.Errorf("apply migrations up: %w", err)
		}
		for _, r := range results {
			fmt.Printf("applied %s (%s)\n", r.Source.Path, r.Duration)
		}
		return nil
	case "down":
		r, err := provider.Down(ctx)
		if err != nil {
			return fmt.Errorf("rollback migration down: %w", err)
		}
		if r != nil {
			fmt.Printf("rolled back %s (%s)\n", r.Source.Path, r.Duration)
		}
		return nil
	case "status":
		statuses, err := provider.Status(ctx)
		if err != nil {
			return fmt.Errorf("read migration status: %w", err)
		}
		for _, s := range statuses {
			fmt.Printf("%s %s\n", s.State, s.Source.Path)
		}
		return nil
	default:
		return fmt.Errorf("unsupported direction %q; use up, down or status", direction)
	}
}
