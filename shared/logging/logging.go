// Package logging configures structured logging shared by Go applications.
package logging

import (
	"log/slog"
	"os"

	"github.com/goforj/wire"
)

// Config supplies the minimum logging configuration.
type Config interface{ LogLevel() slog.Level }

// New creates a JSON logger writing exclusively to stderr.
func New(config Config) *slog.Logger {
	return slog.New(slog.NewJSONHandler(os.Stderr, &slog.HandlerOptions{Level: config.LogLevel()}))
}

// ProviderSet supplies the application logger.
var ProviderSet = wire.NewSet(New)
