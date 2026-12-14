// Package redis provides pooled Redis commands, Lua script execution, and pub/sub channels.
package redis

import "context"

// Config configures the Redis client connection.
type Config struct {
	URL string
}

// Message is one pub/sub message delivered on a subscribed channel.
type Message struct {
	Channel string
	Payload string
}

// Subscription represents an active Redis pub/sub subscription.
type Subscription interface {
	Channel() <-chan Message
	Close() error
}

// Service abstracts Redis operations used by conversation in-progress state and gateway push.
type Service interface {
	Eval(ctx context.Context, script string, keys []string, args ...any) (any, error)
	HGetAll(ctx context.Context, key string) (map[string]string, error)
	Del(ctx context.Context, keys ...string) error
	Publish(ctx context.Context, channel, payload string) error
	Subscribe(ctx context.Context, channel string) (Subscription, error)
	Ping(ctx context.Context) error
	Close() error
}
