// Command batonlab owns daemon instances for local verification.
package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/chovy-ai/batonai/devtools/internal/lab"
)

func main() {
	os.Exit(run())
}

func run() int {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	logger := slog.New(slog.NewJSONHandler(os.Stderr, nil))
	root, socket, err := lab.Paths()
	if err != nil {
		logger.Error("resolve batonlab paths", "error", err)
		return 1
	}
	if err := lab.Serve(ctx, root, socket, lab.New(root, logger)); err != nil {
		logger.Error("run batonlab", "error", err)
		return 1
	}
	return 0
}
