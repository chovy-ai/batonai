// Package pusher publishes conversation hints and live deltas to Redis Pub/Sub for gateway clients (§7.4).
package pusher

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/biz"
	"github.com/chovy-ai/batonai/server/internal/infra/redis"
)

const workspaceChannelPrefix = "batonai:push:ws:"

// RedisPusher implements biz.Pusher over Redis Pub/Sub.
type RedisPusher struct {
	rdb redis.Service
}

var _ biz.Pusher = (*RedisPusher)(nil)

// NewRedis creates a Redis-backed conversation pusher.
func NewRedis(rdb redis.Service) *RedisPusher {
	return &RedisPusher{rdb: rdb}
}

type pushWire struct {
	Type  string        `json:"type"`
	Hint  *hintPayload  `json:"hint,omitempty"`
	Delta *deltaPayload `json:"delta,omitempty"`
}

type hintPayload struct {
	ConversationID string `json:"conversation_id"`
	Seq            int64  `json:"seq"`
}

type deltaPayload struct {
	ConversationID string `json:"conversation_id"`
	ItemID         string `json:"item_id"`
	Op             string `json:"op"`
	Field          string `json:"field,omitempty"`
	Content        string `json:"content,omitempty"`
	Offset         int    `json:"offset,omitempty"`
	ItemJSON       string `json:"item_json,omitempty"`
}

// PublishHint emits a durable conversation seq hint.
func (p *RedisPusher) PublishHint(ctx context.Context, hint biz.PushHint) error {
	if p.rdb == nil || hint.WorkspaceID == "" {
		return nil
	}
	raw, err := json.Marshal(pushWire{
		Type: "hint",
		Hint: &hintPayload{
			ConversationID: hint.ConversationID,
			Seq:            hint.Seq,
		},
	})
	if err != nil {
		return fmt.Errorf("marshal hint push: %w", err)
	}
	if err := p.rdb.Publish(ctx, workspaceChannelPrefix+hint.WorkspaceID, string(raw)); err != nil {
		return fmt.Errorf("publish hint push: %w", err)
	}
	return nil
}

// PublishDelta emits a live append/replace delta with UTF-16 offset.
func (p *RedisPusher) PublishDelta(ctx context.Context, delta *biz.PushDelta) error {
	if p.rdb == nil || delta == nil || delta.WorkspaceID == "" {
		return nil
	}
	raw, err := json.Marshal(pushWire{
		Type: "delta",
		Delta: &deltaPayload{
			ConversationID: delta.ConversationID,
			ItemID:         delta.ItemID,
			Op:             delta.Op,
			Field:          delta.Field,
			Content:        delta.Content,
			Offset:         delta.Offset,
			ItemJSON:       delta.ItemJSON,
		},
	})
	if err != nil {
		return fmt.Errorf("marshal delta push: %w", err)
	}
	if err := p.rdb.Publish(ctx, workspaceChannelPrefix+delta.WorkspaceID, string(raw)); err != nil {
		return fmt.Errorf("publish delta push: %w", err)
	}
	return nil
}
