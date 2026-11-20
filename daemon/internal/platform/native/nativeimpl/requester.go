// Package nativeimpl forwards native requests to the desktop client.
package nativeimpl

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/platform/native"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

// Requester forwards typed operations to the main-process stream.
type Requester struct {
	hub    stream.Hub
	logger *slog.Logger
}

var _ native.Requester = (*Requester)(nil)

// New constructs the requester without opening any connections.
func New(hub stream.Hub, logger *slog.Logger) *Requester {
	return &Requester{hub: hub, logger: logger.With("module", "native")}
}

// ProviderSet binds the native requester contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(native.Requester), new(*Requester)))

// Request validates and queues one operation for the main process.
func (r *Requester) Request(_ context.Context, in native.Request) error {
	count := 0
	for _, present := range []bool{in.Notification != nil, in.Badge != nil, in.Tray != nil} {
		if present {
			count++
		}
	}
	if in.ID == "" || count != 1 {
		return native.ErrInvalidRequest
	}
	// The hub retains published values for replay. Copy the selected operation.
	switch {
	case in.Notification != nil:
		notification := *in.Notification
		in.Notification = &notification
	case in.Badge != nil:
		badge := *in.Badge
		in.Badge = &badge
	case in.Tray != nil:
		tray := *in.Tray
		in.Tray = &tray
	}
	if err := r.hub.PublishTo(stream.Main, in); err != nil {
		return fmt.Errorf("publish native request: %w", err)
	}
	return nil
}

// RecordResult writes the asynchronous action outcome to the daemon log.
func (r *Requester) RecordResult(ctx context.Context, result native.Result) {
	if result.Success {
		r.logger.DebugContext(ctx, "native request completed", "native_request_id", result.ID)
	} else {
		r.logger.WarnContext(ctx, "native request failed: "+result.Msg, "native_request_id", result.ID)
	}
}
