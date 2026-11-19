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

	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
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

func configureLogging(paths home.Paths, cfg *config.Config) (*slog.Logger, func() error) {
	file := &lumberjack.Logger{
		Filename: filepath.Join(paths.Logs(), "daemon.jsonl"),
		MaxSize:  cfg.Log.MaxSizeMB, MaxBackups: cfg.Log.MaxFiles,
	}
	writer := &fallbackLog{primary: file, fallback: os.Stderr}
	logger := slog.New(trace.WithContext(slog.NewJSONHandler(writer, &slog.HandlerOptions{Level: cfg.LogLevel()})))
	return logger, file.Close
}
