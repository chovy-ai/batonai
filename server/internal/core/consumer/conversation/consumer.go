// Package conversation handles outbox delivery and periodic retention cleanup for conversations.
package conversation

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/flow"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

const (
	defaultPurgeInterval = time.Hour
	defaultSweepInterval = time.Minute
)

// TopicHandler handles one JSON-encoded outbox payload.
type TopicHandler func(ctx context.Context, payload []byte) error

// Consumer wires conversation outbox handlers and periodic event retention cleanup (C18, §7.3).
type Consumer struct {
	conversations contract.Service
	flows         *flow.Flows
	logger        *slog.Logger
	purgeInterval time.Duration
	sweepInterval time.Duration
}

// New constructs a conversation Consumer.
func New(conversations contract.Service, flows *flow.Flows, logger *slog.Logger) *Consumer {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Consumer{
		conversations: conversations,
		flows:         flows,
		logger:        logger.With("module", "conversation-consumer"),
		purgeInterval: defaultPurgeInterval,
		sweepInterval: defaultSweepInterval,
	}
}

// Register binds all conversation outbox topics via register.
func (c *Consumer) Register(register func(topic string, handler TopicHandler)) {
	register(contract.OutboxTopicDispatchTurn, c.handleDispatchTurn)
	register(contract.OutboxTopicTurnEnded, c.handleTurnEnded)
	register(contract.OutboxTopicCommandCreated, c.handleCommandCreated)
}

// RunMaintenance purges change-log events older than 24h (§7.3) and finished commands older than
// 7 days (7.2) every hour, and every minute fails running turns whose command was never written.
func (c *Consumer) RunMaintenance(ctx context.Context) error {
	purge := time.NewTicker(c.purgeInterval)
	defer purge.Stop()
	sweep := time.NewTicker(c.sweepInterval)
	defer sweep.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-purge.C:
			if n, err := c.conversations.PurgeExpiredEvents(ctx); err != nil {
				c.logger.WarnContext(ctx, "purge expired conversation events failed", "error", err)
			} else if n > 0 {
				c.logger.InfoContext(ctx, "purged expired conversation events", "deleted", n)
			}
		case <-sweep.C:
			if n, err := c.conversations.FailUndispatchedTurns(ctx); err != nil {
				c.logger.WarnContext(ctx, "fail undispatched turns failed", "error", err)
			} else if n > 0 {
				c.logger.WarnContext(ctx, "failed turns whose command was never written", "turns", n)
			}
		}
	}
}

func (c *Consumer) handleDispatchTurn(ctx context.Context, raw []byte) error {
	var payload struct {
		ConversationID string `json:"conversation_id"`
		TurnID         string `json:"turn_id"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return fmt.Errorf("decode dispatch_turn payload: %w", err)
	}
	if err := c.flows.DispatchTurn(ctx, payload.ConversationID, payload.TurnID); err != nil {
		return fmt.Errorf("dispatch turn %s: %w", payload.TurnID, err)
	}
	return nil
}

func (c *Consumer) handleTurnEnded(ctx context.Context, raw []byte) error {
	var payload struct {
		ConversationID string `json:"conversation_id"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return fmt.Errorf("decode turn_ended payload: %w", err)
	}
	if err := c.flows.HandleTurnEnded(ctx, payload.ConversationID); err != nil {
		return fmt.Errorf("handle turn ended %s: %w", payload.ConversationID, err)
	}
	return nil
}

// handleCommandCreated is the doorbell: push the sandbox's pending commands (C22).
func (c *Consumer) handleCommandCreated(ctx context.Context, raw []byte) error {
	var payload struct {
		SandboxID string `json:"sandbox_id"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return fmt.Errorf("decode command_created payload: %w", err)
	}
	if payload.SandboxID == "" {
		return nil
	}
	if err := c.flows.DeliverCommands(ctx, payload.SandboxID); err != nil {
		return fmt.Errorf("deliver commands to sandbox %s: %w", payload.SandboxID, err)
	}
	return nil
}
