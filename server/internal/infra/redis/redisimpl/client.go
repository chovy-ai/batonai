// Package redisimpl implements server/internal/infra/redis using go-redis/v9.
package redisimpl

import (
	"context"
	"fmt"

	goredis "github.com/redis/go-redis/v9"

	"github.com/chovy-ai/batonai/server/internal/infra/redis"
)

// Client wraps a go-redis client implementing redis.Service.
type Client struct {
	rdb *goredis.Client
}

var _ redis.Service = (*Client)(nil)

// New parses cfg.URL and returns a connected Redis client.
func New(cfg redis.Config) (*Client, error) {
	opts, err := goredis.ParseURL(cfg.URL)
	if err != nil {
		return nil, fmt.Errorf("parse redis url: %w", err)
	}
	return &Client{rdb: goredis.NewClient(opts)}, nil
}

// Eval executes a Lua script atomically against keys and args.
func (c *Client) Eval(ctx context.Context, script string, keys []string, args ...any) (any, error) {
	res, err := c.rdb.Eval(ctx, script, keys, args...).Result()
	if err != nil {
		return nil, fmt.Errorf("eval redis lua script: %w", err)
	}
	return res, nil
}

// HGetAll reads all hash fields stored at key.
func (c *Client) HGetAll(ctx context.Context, key string) (map[string]string, error) {
	res, err := c.rdb.HGetAll(ctx, key).Result()
	if err != nil {
		return nil, fmt.Errorf("hgetall %s: %w", key, err)
	}
	return res, nil
}

// Del removes one or more keys.
func (c *Client) Del(ctx context.Context, keys ...string) error {
	if len(keys) == 0 {
		return nil
	}
	if err := c.rdb.Del(ctx, keys...).Err(); err != nil {
		return fmt.Errorf("delete redis keys: %w", err)
	}
	return nil
}

// Publish publishes payload to channel.
func (c *Client) Publish(ctx context.Context, channel, payload string) error {
	if err := c.rdb.Publish(ctx, channel, payload).Err(); err != nil {
		return fmt.Errorf("publish redis channel %s: %w", channel, err)
	}
	return nil
}

// Subscribe opens a pub/sub subscription on channel.
func (c *Client) Subscribe(ctx context.Context, channel string) (redis.Subscription, error) {
	ps := c.rdb.Subscribe(ctx, channel)
	if _, err := ps.Receive(ctx); err != nil {
		_ = ps.Close() //nolint:errcheck // best-effort close after failed subscribe
		return nil, fmt.Errorf("subscribe redis channel %s: %w", channel, err)
	}
	out := make(chan redis.Message, 64)
	go func() {
		defer close(out)
		for m := range ps.Channel() {
			out <- redis.Message{Channel: m.Channel, Payload: m.Payload}
		}
	}()
	return &subscription{ps: ps, ch: out}, nil
}

// Ping verifies connectivity to Redis.
func (c *Client) Ping(ctx context.Context) error {
	if err := c.rdb.Ping(ctx).Err(); err != nil {
		return fmt.Errorf("ping redis: %w", err)
	}
	return nil
}

// Close closes the underlying Redis pool.
func (c *Client) Close() error {
	if err := c.rdb.Close(); err != nil {
		return fmt.Errorf("close redis: %w", err)
	}
	return nil
}

type subscription struct {
	ps *goredis.PubSub
	ch <-chan redis.Message
}

func (s *subscription) Channel() <-chan redis.Message { return s.ch }

func (s *subscription) Close() error {
	if err := s.ps.Close(); err != nil {
		return fmt.Errorf("close redis subscription: %w", err)
	}
	return nil
}
