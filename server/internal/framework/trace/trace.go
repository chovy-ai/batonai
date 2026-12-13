// Package trace carries the request's trace_id from the gateway through Kitex calls.
//
// The gateway mints an ID per request with New and stores it with WithID; Kitex propagates it as a
// persistent metainfo value, so every process reads it back with ID. Safe for concurrent use; no IO.
package trace

import (
	"context"
	"crypto/rand"
	"encoding/hex"

	"github.com/bytedance/gopkg/cloud/metainfo"
)

// Header is the response header that echoes the trace_id to clients.
const Header = "X-Trace-Id"

// metaKey is the metainfo key. Kitex transmits persistent keys in upper snake case.
const metaKey = "BATONAI_TRACE_ID"

// New returns a random 32-character hex trace_id.
func New() string {
	var b [16]byte
	_, _ = rand.Read(b[:]) // crypto/rand.Read never returns an error.
	return hex.EncodeToString(b[:])
}

// WithID returns ctx carrying id for this process and for downstream Kitex calls.
func WithID(ctx context.Context, id string) context.Context {
	return metainfo.WithPersistentValue(ctx, metaKey, id)
}

// ID returns the trace_id in ctx, or "" when the request did not come through the gateway.
func ID(ctx context.Context) string {
	id, _ := metainfo.GetPersistentValue(ctx, metaKey)
	return id
}
