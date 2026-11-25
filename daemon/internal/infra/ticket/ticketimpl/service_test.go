package ticketimpl

import (
	"encoding/base64"
	"log/slog"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

func TestTicketExpiresAndHasOneWinner(t *testing.T) {
	t.Parallel()
	now := clock.NewManual(time.Now())
	s := New(now, slog.New(slog.DiscardHandler))
	key, err := s.Issue()
	if err != nil {
		t.Fatal(err)
	}
	b, err := base64.RawURLEncoding.DecodeString(key)
	if err != nil || len(b) != 32 {
		t.Fatalf("incorrect ticket encoding: %v", err)
	}
	b[0] ^= 1
	if s.Consume(base64.RawURLEncoding.EncodeToString(b)) {
		t.Fatal("unknown ticket accepted")
	}
	var winners atomic.Int32
	var connections sync.WaitGroup
	for range 16 {
		connections.Go(func() {
			if s.Consume(key) {
				winners.Add(1)
			}
		})
	}
	connections.Wait()
	if winners.Load() != 1 {
		t.Fatalf("accepted %d uses", winners.Load())
	}
	key, err = s.Issue()
	if err != nil {
		t.Fatal(err)
	}
	now.Advance(lifetime)
	if s.Consume(key) {
		t.Fatal("expired ticket accepted")
	}
}
