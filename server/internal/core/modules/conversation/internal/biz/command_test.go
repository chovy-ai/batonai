package biz

import (
	"context"
	"encoding/json"
	"strconv"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

type cmdStore struct {
	Store
	sess    contract.Conversation
	turn    contract.Turn
	sub     SubmissionRecord
	hasSub  bool
	created []*CommandRecord
}

func (s *cmdStore) GetSession(context.Context, string) (contract.Conversation, error) {
	return s.sess, nil
}

func (s *cmdStore) GetTurn(context.Context, string) (contract.Turn, error) { return s.turn, nil }

func (s *cmdStore) PrepareTurnNative(_ context.Context, _, _, newNativeID, _, _ string, _ bool, _, _ string, _ time.Time) (string, string, error) {
	return newNativeID, "", nil
}

func (s *cmdStore) GetTurnSubmission(context.Context, string) (SubmissionRecord, bool, error) {
	return s.sub, s.hasSub, nil
}

func (s *cmdStore) CreateTurnCommand(_ context.Context, _ string, cmd *CommandRecord, _ time.Time) (bool, error) {
	s.created = append(s.created, cmd)
	return true, nil
}

type seqIDs struct{ n int }

func (g *seqIDs) NewID() (string, error) {
	g.n++
	return "id-" + strconv.Itoa(g.n), nil
}

type fixedClock struct{}

func (fixedClock) Now() time.Time { return time.Date(2026, 12, 14, 0, 0, 0, 0, time.UTC) }

func TestCreateTurnCommandFreezesSubmissionOverrides(t *testing.T) {
	t.Parallel()
	st := &cmdStore{
		sess: contract.Conversation{ID: "c-1", SandboxID: "sb-1", Provider: "claude", Model: "base", ReasoningEffort: "low", Speed: "normal"},
		turn: contract.Turn{ID: "t-1", Status: contract.TurnStatusRunning},
		sub:  SubmissionRecord{Text: "summarize", Compact: true, Model: "override"}, hasSub: true,
	}
	m := NewManager(st, nil, nil, &seqIDs{}, fixedClock{}, nil)

	sandboxID, err := m.CreateTurnCommand(t.Context(), "c-1", "t-1")
	if err != nil {
		t.Fatalf("CreateTurnCommand: %v", err)
	}
	if sandboxID != "sb-1" || len(st.created) != 1 {
		t.Fatalf("sandbox=%q created=%d", sandboxID, len(st.created))
	}
	cmd := st.created[0]
	if cmd.Kind != contract.CommandKindTurn || cmd.TurnID != "t-1" || cmd.NativeSessionID == "" {
		t.Fatalf("unexpected command: %+v", cmd)
	}
	var p TurnCommandPayload
	if err := json.Unmarshal([]byte(cmd.Payload), &p); err != nil {
		t.Fatalf("decode payload: %v", err)
	}
	in := p.Send.Input
	if in.Text != "summarize" || !in.Compact || in.Model != "override" || in.ReasoningEffort != "low" || in.Speed != "normal" {
		t.Fatalf("input = %+v, want submission overrides over session defaults", in)
	}
	if p.Open.ConversationID != "c-1" || p.Open.Spec.Launch == nil || p.Open.Spec.Launch.Instructions != contract.RouterInstructions {
		t.Fatalf("open = %+v", p.Open)
	}
}

func TestCreateTurnCommandSkipsEndedTurn(t *testing.T) {
	t.Parallel()
	st := &cmdStore{
		sess: contract.Conversation{ID: "c-1", SandboxID: "sb-1"},
		turn: contract.Turn{ID: "t-1", Status: contract.TurnStatusInterrupted},
	}
	m := NewManager(st, nil, nil, &seqIDs{}, fixedClock{}, nil)
	sandboxID, err := m.CreateTurnCommand(t.Context(), "c-1", "t-1")
	if err != nil || sandboxID != "" || len(st.created) != 0 {
		t.Fatalf("sandbox=%q err=%v created=%d, want nothing for an ended turn", sandboxID, err, len(st.created))
	}
}
