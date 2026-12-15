package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

func TestMain(m *testing.M) {
	if len(os.Args) == 4 && os.Args[1] == processimpl.SupervisorCommand {
		os.Exit(runSupervisor(os.Args[2], os.Args[3]))
	}
	os.Exit(m.Run())
}

func TestExecutorStartsInFreshHome(t *testing.T) {
	t.Parallel()

	homeDir := filepath.Join(t.TempDir(), "fresh-home")
	paths, err := home.Resolve(homeDir, "release")
	if err != nil {
		t.Fatalf("resolve home: %v", err)
	}
	if err := paths.EnsureRuntime(); err != nil {
		t.Fatalf("ensure runtime dirs: %v", err)
	}
	data, err := readConfig(paths)
	if err != nil {
		t.Fatalf("read config: %v", err)
	}
	cfg, err := config.Resolve(config.Flags{}, "test-executor-token", paths.TLS(), data)
	if err != nil {
		t.Fatalf("resolve config: %v", err)
	}
	logger, closeLog := configureLogging(paths, cfg)
	t.Cleanup(func() {
		if closeErr := closeLog(); closeErr != nil {
			t.Errorf("close log: %v", closeErr)
		}
	})

	app, err := assembleExecutor(cfg, paths, logger)
	if err != nil {
		t.Fatalf("assemble executor: %v", err)
	}

	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	force := make(chan struct{})
	readyCalled := false
	err = app.bootstrap.Run(ctx, force, func() error {
		readyCalled = true
		if app.server.Addr().Port() == 0 {
			t.Error("expected non-zero listening port")
		}
		if app.instance.ID == "" {
			t.Error("expected non-empty executor instance ID")
		}
		cancel()
		return nil
	})
	if err != nil {
		t.Fatalf("bootstrap run: %v", err)
	}
	if !readyCalled {
		t.Fatal("executor never became ready")
	}
}
