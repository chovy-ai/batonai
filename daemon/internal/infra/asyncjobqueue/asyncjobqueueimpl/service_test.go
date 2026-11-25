package asyncjobqueueimpl

import (
	"context"
	"log/slog"
	"strconv"
	"testing"
	"time"
)

func TestQueueLimitsExecutionAndKeepsOrderAfterPanic(t *testing.T) {
	t.Parallel()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	queue := New(slog.New(slog.DiscardHandler))
	if err := queue.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		stopCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
		defer cancel()
		if err := queue.Stopping(stopCtx, nil); err != nil {
			t.Error(err)
		}
	})
	gate := make(chan struct{})
	started := make(chan string, defaultSlots+2)
	for i := range defaultSlots {
		key := strconv.Itoa(i)
		queue.Enqueue(key, func(ctx context.Context) error {
			started <- key
			select {
			case <-gate:
			case <-ctx.Done():
			}
			if key == "0" {
				panic("test panic")
			}
			return nil
		})
	}
	for range defaultSlots {
		select {
		case <-started:
		case <-ctx.Done():
			t.Fatal("different keys did not run concurrently")
		}
	}
	queue.Enqueue("0", func(context.Context) error { started <- "same-key"; return nil })
	queue.Enqueue("other", func(context.Context) error { started <- "other-key"; return nil })
	select {
	case key := <-started:
		t.Fatalf("started %s while all slots were occupied", key)
	case <-time.After(20 * time.Millisecond):
	}
	close(gate)
	for range 2 {
		select {
		case <-started:
		case <-ctx.Done():
			t.Fatal("queued job did not run")
		}
	}
}

func TestStoppingCancelsJobsAndWaits(t *testing.T) {
	t.Parallel()
	queue := New(slog.New(slog.DiscardHandler))
	if err := queue.Starting(t.Context()); err != nil {
		t.Fatal(err)
	}
	ready := make(chan struct{})
	stopped := make(chan struct{})
	queue.Enqueue("active", func(ctx context.Context) error {
		close(ready)
		<-ctx.Done()
		close(stopped)
		return nil
	})
	queue.Enqueue("active", func(context.Context) error {
		t.Error("queued job executed during shutdown")
		return nil
	})
	ctx, cancel := context.WithTimeout(t.Context(), time.Second)
	defer cancel()
	select {
	case <-ready:
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	if err := queue.Stopping(ctx, nil); err != nil {
		t.Fatal(err)
	}
	select {
	case <-stopped:
	default:
		t.Fatal("shutdown returned before the job exited")
	}
}
