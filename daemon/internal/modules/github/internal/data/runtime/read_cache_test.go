package runtime

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

func TestReadCacheSingleflightAndInvalidation(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	now := time.Date(2026, 12, 13, 0, 0, 0, 0, time.UTC)
	c := newReadCache()
	c.nowFn = func() time.Time { return now }

	var calls atomic.Int32
	gate := make(chan struct{})
	var wg sync.WaitGroup
	for range 4 {
		wg.Add(1)
		safego.Go(func() {
			defer wg.Done()
			val, err := cacheDo(ctx, c, "pr:github.com/org/app::42", "github.com", "github.com/org/app", 42, 20*time.Second, func() (string, error) {
				calls.Add(1)
				<-gate
				return "ok", nil
			})
			if err != nil || val != "ok" {
				t.Errorf("cacheDo = (%q, %v)", val, err)
			}
		}, func(any) {})
	}
	close(gate)
	wg.Wait()
	if calls.Load() != 1 {
		t.Fatalf("expected 1 singleflight call, got %d", calls.Load())
	}

	// Second call within TTL hits cache.
	val, err := cacheDo(ctx, c, "pr:github.com/org/app::42", "github.com", "github.com/org/app", 42, 20*time.Second, func() (string, error) {
		calls.Add(1)
		return "second", nil
	})
	if err != nil || val != "ok" || calls.Load() != 1 {
		t.Fatalf("expected cache hit, got (%q, %v, calls=%d)", val, err, calls.Load())
	}

	// Invalidate PR clears entry.
	c.invalidatePR("github.com/org/app", 42)
	val, err = cacheDo(ctx, c, "pr:github.com/org/app::42", "github.com", "github.com/org/app", 42, 20*time.Second, func() (string, error) {
		calls.Add(1)
		return "refreshed", nil
	})
	if err != nil || val != "refreshed" || calls.Load() != 2 {
		t.Fatalf("expected cache miss after invalidation, got (%q, %v, calls=%d)", val, err, calls.Load())
	}
}
