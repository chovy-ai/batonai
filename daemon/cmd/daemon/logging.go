package main

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"sync"

	"gopkg.in/natefinch/lumberjack.v2"

	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

type fallbackLog struct {
	primary  io.Writer
	fallback io.Writer
	reported sync.Once
}

func (w *fallbackLog) Write(p []byte) (int, error) {
	_, err := w.primary.Write(p)
	if err == nil {
		return len(p), nil
	}
	var reportErr error
	w.reported.Do(func() {
		_, reportErr = fmt.Fprintf(w.fallback, "daemon log write failed: %v\n", err)
	})
	n, fallbackErr := w.fallback.Write(p)
	return n, errors.Join(reportErr, fallbackErr)
}

// rotatingFile keeps maxFiles files in total: the active file plus maxFiles-1 rotated backups.
func rotatingFile(path string, maxSizeMB, maxFiles int) *lumberjack.Logger {
	return &lumberjack.Logger{Filename: path, MaxSize: maxSizeMB, MaxBackups: maxFiles - 1}
}

func configureLogging(paths home.Paths, cfg *config.Config) (*slog.Logger, func() error) {
	file := rotatingFile(filepath.Join(paths.Logs(), "daemon.jsonl"), cfg.Log.MaxSizeMB, cfg.Log.MaxFiles)
	writer := &fallbackLog{primary: file, fallback: os.Stderr}
	logger := slog.New(trace.WithContext(slog.NewJSONHandler(writer, &slog.HandlerOptions{Level: cfg.LogLevel()})))
	return logger, file.Close
}

// supervisorLogging uses the default rotation limits because the supervisor does not read daemon.json.
func supervisorLogging(dir string) (*slog.Logger, func() error) {
	file := rotatingFile(filepath.Join(dir, "supervisor.jsonl"), config.DefaultLogMaxSizeMB, config.DefaultLogMaxFiles)
	writer := &fallbackLog{primary: file, fallback: os.Stderr}
	return slog.New(trace.WithContext(slog.NewJSONHandler(writer, nil))).With("module", "supervisor"), file.Close
}
