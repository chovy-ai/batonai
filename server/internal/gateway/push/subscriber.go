// Package push bridges Redis Pub/Sub workspace channels onto hertzsuite.PushSubscriber (C10, §7.4).
package push

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"

	"github.com/chovy-ai/batonai/server/internal/framework/hertzsuite"
	"github.com/chovy-ai/batonai/server/internal/infra/redis"
)

// ChannelPrefix namespaces workspace push pub/sub channels shared between core and gateway.
const ChannelPrefix = "batonai:push:ws:"

// Subscriber implements hertzsuite.PushSubscriber over infra/redis.Service.
type Subscriber struct {
	redis  redis.Service
	logger *slog.Logger
}

var _ hertzsuite.PushSubscriber = (*Subscriber)(nil)

// NewSubscriber creates a Redis-backed client push subscriber for the gateway.
func NewSubscriber(r redis.Service, logger *slog.Logger) *Subscriber {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Subscriber{redis: r, logger: logger.With("module", "gateway-push")}
}

// Subscribe subscribes to live hint and delta messages for workspaceID.
func (s *Subscriber) Subscribe(ctx context.Context, workspaceID string) (<-chan hertzsuite.PushMessage, func(), error) {
	sub, err := s.redis.Subscribe(ctx, ChannelPrefix+workspaceID)
	if err != nil {
		return nil, nil, fmt.Errorf("subscribe workspace push: %w", err)
	}
	out := make(chan hertzsuite.PushMessage, 64)
	go func() {
		defer close(out)
		for m := range sub.Channel() {
			var msg hertzsuite.PushMessage
			if err := json.Unmarshal([]byte(m.Payload), &msg); err != nil {
				s.logger.Debug("ignore malformed push message", "error", err)
				continue
			}
			select {
			case out <- msg:
			default:
				// Per C10, deltas are droppable; dropping prevents a slow client from stalling pub/sub.
			}
		}
	}()
	cancel := func() {
		if closeErr := sub.Close(); closeErr != nil {
			s.logger.Debug("close workspace push subscription", "error", closeErr)
		}
	}
	return out, cancel, nil
}
