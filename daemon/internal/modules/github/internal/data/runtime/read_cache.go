package runtime

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"
)

const (
	cacheMaxEntries   = 512
	cacheTTLRepo      = 3 * time.Minute
	cacheTTLPR        = 20 * time.Second
	cacheTTLChecks    = 10 * time.Second
	cacheTTLCommitSHA = 10 * time.Minute
)

type cacheEntry struct {
	val       any
	repoKey   string
	prNumber  int
	host      string
	expiresAt time.Time
}

type flightCall struct {
	done chan struct{}
	val  any
	err  error
}

// readCache provides bounded in-memory TTL caching and singleflight deduplication for GitHub reads.
type readCache struct {
	mu      sync.Mutex
	entries map[string]cacheEntry
	flights map[string]*flightCall
	nowFn   func() time.Time
}

func newReadCache() *readCache {
	return &readCache{
		entries: make(map[string]cacheEntry),
		flights: make(map[string]*flightCall),
		nowFn:   time.Now,
	}
}

func cacheDo[T any](ctx context.Context, c *readCache, key, host, repoKey string, prNumber int, ttl time.Duration, fn func() (T, error)) (T, error) {
	if c == nil || ttl <= 0 {
		return fn()
	}
	now := c.nowFn()
	c.mu.Lock()
	if e, ok := c.entries[key]; ok && now.Before(e.expiresAt) {
		c.mu.Unlock()
		if typed, ok := e.val.(T); ok {
			return typed, nil
		}
	}
	if fl, ok := c.flights[key]; ok {
		c.mu.Unlock()
		select {
		case <-fl.done:
			if fl.err != nil {
				var zero T
				return zero, fl.err
			}
			if typed, ok := fl.val.(T); ok {
				return typed, nil
			}
			var zero T
			return zero, nil
		case <-ctx.Done():
			var zero T
			return zero, fmt.Errorf("wait for cached github read: %w", ctx.Err())
		}
	}
	fl := &flightCall{done: make(chan struct{})}
	c.flights[key] = fl
	c.mu.Unlock()

	val, err := fn()

	c.mu.Lock()
	if err == nil {
		if len(c.entries) >= cacheMaxEntries {
			c.evictExpiredLocked(c.nowFn())
		}
		if len(c.entries) >= cacheMaxEntries {
			clear(c.entries)
		}
		c.entries[key] = cacheEntry{
			val:       val,
			host:      strings.ToLower(host),
			repoKey:   strings.ToLower(repoKey),
			prNumber:  prNumber,
			expiresAt: c.nowFn().Add(ttl),
		}
	}
	fl.val = val
	fl.err = err
	close(fl.done)
	delete(c.flights, key)
	c.mu.Unlock()
	return val, err
}

func (c *readCache) invalidatePR(repoKey string, prNumber int) {
	if c == nil {
		return
	}
	rk := strings.ToLower(repoKey)
	c.mu.Lock()
	for k, e := range c.entries {
		if e.repoKey == rk && (e.prNumber == prNumber || e.prNumber == 0) {
			delete(c.entries, k)
		} else if e.repoKey == "" && strings.HasPrefix(k, "search:") {
			delete(c.entries, k)
		}
	}
	c.mu.Unlock()
}

func (c *readCache) invalidateHost(host string) {
	if c == nil {
		return
	}
	h := strings.ToLower(strings.TrimSpace(host))
	c.mu.Lock()
	for k, e := range c.entries {
		if h == "" || e.host == h {
			delete(c.entries, k)
		}
	}
	c.mu.Unlock()
}

func (c *readCache) evictExpiredLocked(now time.Time) {
	for k, e := range c.entries {
		if !now.Before(e.expiresAt) {
			delete(c.entries, k)
		}
	}
}

func isCommitSHA(ref string) bool {
	if len(ref) != 40 {
		return false
	}
	for i := range len(ref) {
		ch := ref[i]
		if (ch < '0' || ch > '9') && (ch < 'a' || ch > 'f') && (ch < 'A' || ch > 'F') {
			return false
		}
	}
	return true
}
