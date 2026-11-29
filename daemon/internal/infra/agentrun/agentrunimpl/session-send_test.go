package agentrunimpl

import (
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

func TestDirectSendReturnsCommittedSessionSnapshot(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, false)
	current := f.session.UpdatedAt.Add(time.Second)
	f.s.clock = clock.NewManual(current)
	result, err := f.s.Send(t.Context(), f.session.ID, &agentrun.SessionInput{Text: "direct caller"})
	if err != nil {
		t.Fatal(err)
	}
	saved, err := f.s.Get(t.Context(), f.session.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !result.Session.UpdatedAt.Equal(current) || result.Session.UpdatedAt != saved.UpdatedAt || result.Session.ActiveTurnID != saved.ActiveTurnID || result.Session.LastSeq != saved.LastSeq {
		t.Fatalf("returned=%+v stored=%+v", result.Session, saved)
	}
}
