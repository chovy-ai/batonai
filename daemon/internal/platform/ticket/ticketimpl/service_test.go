package ticketimpl

import (
	"encoding/base64"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
)

func TestTicketExpiresAndHasOneWinner(t *testing.T) {
	t.Parallel()
	now := time.Now()
	s := New(clock.Func(func() time.Time { return now }))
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
	now = now.Add(lifetime)
	if s.Consume(key) {
		t.Fatal("expired ticket accepted")
	}
}
