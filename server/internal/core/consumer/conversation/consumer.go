// Package conversation handles outbox delivery and periodic retention cleanup for conversations.
package conversation

import (
	"context"
	"log/slog"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

const defaultPurgeInterval = time.Hour

// TopicHandler handles one JSON-encoded outbox payload.
type TopicHandler func(ctx context.Context, payload []byte) error

// Consumer wires conversation outbox handlers and periodic event retention cleanup (C18, §7.3).
type Consumer struct {
	conversations contract.Service
	logger        *slog.Logger
	purgeInterval time.Duration
}

// New constructs a conversation Consumer.
func New(conversations contract.Service, logger *slog.Logger) *Consumer {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Consumer{
		conversations: conversations,
		logger:        logger.With("module", "conversation-consumer"),
		purgeInterval: defaultPurgeInterval,
	}
}

// Register binds all conversation outbox topics via register.
func (c *Consumer) Register(register func(topic string, handler TopicHandler)) {
	register(contract.OutboxTopicDispatchTurn, c.skipTopic(contract.OutboxTopicDispatchTurn))
	register(contract.OutboxTopicTurnEnded, c.skipTopic(contract.OutboxTopicTurnEnded))
	register(contract.OutboxTopicInterruptTurn, c.skipTopic(contract.OutboxTopicInterruptTurn))
}

// RunMaintenance periodically purges conversation change-log events older than 24h (§7.3).
func (c *Consumer) RunMaintenance(ctx context.Context) error {
	ticker := time.NewTicker(c.purgeInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			if n, err := c.conversations.PurgeExpiredEvents(ctx); err != nil {
				c.logger.WarnContext(ctx, "purge expired conversation events failed", "error", err)
			} else if n > 0 {
				c.logger.InfoContext(ctx, "purged expired conversation events", "deleted", n)
			}
		}
	}
}

func (c *Consumer) skipTopic(topic string) TopicHandler {
	return func(ctx context.Context, _ []byte) error {
		c.logger.WarnContext(ctx, "skipping conversation outbox topic: sandbox module is not configured", "topic", topic)
		return nil
	}
}
