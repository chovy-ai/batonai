package flow_test

import (
	"context"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/flow"
	convcontract "github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	sbcontract "github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

type stubConversations struct {
	convcontract.Service
	cmdSandbox    string
	pending       []convcontract.Command
	delivered     []string
	titlePlan     convcontract.TitlePlan
	recoveredInst string
	appliedTitle  string
	cursors       []convcontract.SessionCursor
	closedBefore  []time.Time
}

func (s *stubConversations) CloseSandboxConversations(_ context.Context, _ string, before time.Time, _ string) (int, error) {
	s.closedBefore = append(s.closedBefore, before)
	return 1, nil
}

func (s *stubConversations) CreateTurnCommand(context.Context, string, string) (string, error) {
	return s.cmdSandbox, nil
}

func (s *stubConversations) ListPendingCommands(context.Context, string, int) ([]convcontract.Command, error) {
	return s.pending, nil
}

func (s *stubConversations) MarkCommandsDelivered(_ context.Context, _ string, ids []string) error {
	s.delivered = append(s.delivered, ids...)
	return nil
}

func (s *stubConversations) RecoverExecutorRestart(_ context.Context, _, newInstanceID string) error {
	s.recoveredInst = newInstanceID
	return nil
}

func (s *stubConversations) HandleHello(context.Context, string, string, []convcontract.SessionFloor) ([]convcontract.SessionCursor, error) {
	return s.cursors, nil
}

func (s *stubConversations) PrepareTitleGeneration(context.Context, string) (convcontract.TitlePlan, error) {
	return s.titlePlan, nil
}

func (s *stubConversations) ApplyGeneratedTitle(_ context.Context, _, title string) error {
	s.appliedTitle = title
	return nil
}

type stubSandboxes struct {
	sbcontract.Service
	awoke    bool
	pushed   []sbcontract.Command
	stored   []string
	advanced bool
	genTitle string
	register sbcontract.RegisterResult
}

func (s *stubSandboxes) Register(context.Context, *sbcontract.RegisterInput) (sbcontract.RegisterResult, error) {
	return s.register, nil
}

func (s *stubSandboxes) EnsureAwake(context.Context, string) (sbcontract.Sandbox, error) {
	s.awoke = true
	return sbcontract.Sandbox{ID: "sb-1", State: sbcontract.StateRunning}, nil
}

func (s *stubSandboxes) DeliverCommands(_ context.Context, _ string, cmds []sbcontract.Command) ([]string, error) {
	s.pushed = cmds
	return s.stored, nil
}

func (s *stubSandboxes) RecordInstance(_ context.Context, _ string, _ sbcontract.ExecutorInstance) (sbcontract.RecordInstanceResult, error) {
	return sbcontract.RecordInstanceResult{Advanced: s.advanced}, nil
}

func (s *stubSandboxes) GenerateTitle(context.Context, string, string, string, string, string) (string, error) {
	return s.genTitle, nil
}

func TestDispatchTurnPushesPendingAndMarksStored(t *testing.T) {
	t.Parallel()
	conv := &stubConversations{
		cmdSandbox: "sb-1",
		pending: []convcontract.Command{
			{ID: "cmd-1", ConversationID: "c-1", Seq: 1, Kind: convcontract.CommandKindTurn, TurnID: "t-1", Payload: "{}"},
			{ID: "cmd-2", ConversationID: "c-1", Seq: 2, Kind: convcontract.CommandKindSteer, TurnID: "t-1", Payload: "{}"},
		},
	}
	sb := &stubSandboxes{stored: []string{"cmd-1"}}
	flows := flow.New(conv, sb)

	if err := flows.DispatchTurn(t.Context(), "c-1", "t-1"); err != nil {
		t.Fatalf("DispatchTurn: %v", err)
	}
	if !sb.awoke || len(sb.pushed) != 2 || sb.pushed[1].Seq != 2 {
		t.Fatalf("unexpected push: awoke=%v pushed=%+v", sb.awoke, sb.pushed)
	}
	if len(conv.delivered) != 1 || conv.delivered[0] != "cmd-1" {
		t.Fatalf("delivered = %v, want only the stored id", conv.delivered)
	}
}

func TestDispatchTurnSkipsEndedTurn(t *testing.T) {
	t.Parallel()
	conv := &stubConversations{}
	sb := &stubSandboxes{}
	if err := flow.New(conv, sb).DispatchTurn(t.Context(), "c-1", "t-1"); err != nil {
		t.Fatalf("DispatchTurn: %v", err)
	}
	if sb.awoke {
		t.Fatal("sandbox woken for a turn without a command")
	}
}

func TestHandleReportHelloTriggersRestartRecovery(t *testing.T) {
	t.Parallel()
	conv := &stubConversations{
		cursors: []convcontract.SessionCursor{{ConversationID: "c-1", AckedSeq: 5}},
	}
	sb := &stubSandboxes{advanced: true}
	flows := flow.New(conv, sb)

	cursors, err := flows.HandleReportHello(t.Context(), "sb-1", "inst-new", time.Now().UTC(), nil)
	if err != nil {
		t.Fatalf("HandleReportHello: %v", err)
	}
	if conv.recoveredInst != "inst-new" {
		t.Fatalf("expected restart recovery for inst-new, got %q", conv.recoveredInst)
	}
	if len(cursors) != 1 || cursors[0].AckedSeq != 5 {
		t.Fatalf("unexpected cursors: %+v", cursors)
	}
}

func TestHandleTurnEndedGeneratesTitle(t *testing.T) {
	t.Parallel()
	conv := &stubConversations{
		titlePlan: convcontract.TitlePlan{
			Needed:         true,
			WorkspaceID:    "ws-1",
			SandboxID:      "sb-1",
			ConversationID: "c-1",
			PromptText:     "fix login",
		},
	}
	sb := &stubSandboxes{genTitle: "Fix Login Flow"}
	flows := flow.New(conv, sb)

	if err := flows.HandleTurnEnded(t.Context(), "c-1"); err != nil {
		t.Fatalf("HandleTurnEnded: %v", err)
	}
	if conv.appliedTitle != "Fix Login Flow" {
		t.Fatalf("appliedTitle = %q, want Fix Login Flow", conv.appliedTitle)
	}
}

func TestRegisterSandboxClosesConversationsOnReplacedDisk(t *testing.T) {
	t.Parallel()
	at := time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC)
	conv := &stubConversations{}
	sb := &stubSandboxes{register: sbcontract.RegisterResult{SandboxID: "sb-1"}}
	f := flow.New(conv, sb)
	if id, err := f.RegisterSandbox(t.Context(), &sbcontract.RegisterInput{SandboxID: "sb-1"}); err != nil || id != "sb-1" || len(conv.closedBefore) != 0 {
		t.Fatalf("same disk: id=%q err=%v closed=%v", id, err, conv.closedBefore)
	}
	sb.register.DiskReplacedAt = &at
	if _, err := f.RegisterSandbox(t.Context(), &sbcontract.RegisterInput{SandboxID: "sb-1"}); err != nil {
		t.Fatalf("RegisterSandbox: %v", err)
	}
	if len(conv.closedBefore) != 1 || !conv.closedBefore[0].Equal(at) {
		t.Fatalf("closed before = %v, want [%v]", conv.closedBefore, at)
	}
}
