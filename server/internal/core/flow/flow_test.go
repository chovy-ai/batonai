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
	plan           convcontract.TurnDispatchPlan
	titlePlan      convcontract.TitlePlan
	dispatchedInst string
	recoveredInst  string
	appliedTitle   string
	cursors        []convcontract.SessionCursor
}

func (s *stubConversations) PrepareTurnDispatch(context.Context, string, string) (convcontract.TurnDispatchPlan, error) {
	return s.plan, nil
}

func (s *stubConversations) RecordTurnDispatched(_ context.Context, _, _, instanceID string) error {
	s.dispatchedInst = instanceID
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
	closedID string
	openedID string
	sentText string
	advanced bool
	genTitle string
	instance sbcontract.ExecutorInstance
}

func (s *stubSandboxes) EnsureAwake(context.Context, string, string) (sbcontract.Sandbox, error) {
	s.awoke = true
	return sbcontract.Sandbox{ID: "sb-1", Status: sbcontract.StatusRunning}, nil
}

func (s *stubSandboxes) CloseSession(_ context.Context, _, _, nativeSessionID string) (sbcontract.ExecutorInstance, error) {
	s.closedID = nativeSessionID
	return s.instance, nil
}

func (s *stubSandboxes) OpenSession(_ context.Context, in *sbcontract.OpenSessionInput) (sbcontract.ExecutorInstance, error) {
	s.openedID = in.NativeSessionID
	return s.instance, nil
}

func (s *stubSandboxes) SendTurn(_ context.Context, in *sbcontract.SendTurnInput) (sbcontract.SendTurnResult, error) {
	s.sentText = in.Text
	return sbcontract.SendTurnResult{Instance: s.instance}, nil
}

func (s *stubSandboxes) RecordInstance(_ context.Context, _ string, _ sbcontract.ExecutorInstance) (sbcontract.RecordInstanceResult, error) {
	return sbcontract.RecordInstanceResult{Advanced: s.advanced}, nil
}

func (s *stubSandboxes) GenerateTitle(context.Context, string, string, string, string, string) (string, error) {
	return s.genTitle, nil
}

func TestDispatchTurnOpenSendAndRecordInstance(t *testing.T) {
	t.Parallel()
	conv := &stubConversations{
		plan: convcontract.TurnDispatchPlan{
			WorkspaceID:     "ws-1",
			SandboxID:       "sb-1",
			ConversationID:  "c-1",
			TurnID:          "t-1",
			NativeSessionID: "ns-2",
			NeedOpen:        true,
			RetiredNativeID: "ns-1",
			Text:            "run tests",
			HandoffContext:  "[history]",
		},
	}
	sb := &stubSandboxes{
		instance: sbcontract.ExecutorInstance{InstanceID: "inst-42"},
	}
	flows := flow.New(conv, sb)

	if err := flows.DispatchTurn(t.Context(), "c-1", "t-1"); err != nil {
		t.Fatalf("DispatchTurn: %v", err)
	}
	if !sb.awoke || sb.closedID != "ns-1" || sb.openedID != "ns-2" {
		t.Fatalf("unexpected sandbox calls: awoke=%v closed=%q opened=%q", sb.awoke, sb.closedID, sb.openedID)
	}
	if sb.sentText != "[history]\nrun tests" {
		t.Fatalf("sentText = %q, want handoff + prompt", sb.sentText)
	}
	if conv.dispatchedInst != "inst-42" {
		t.Fatalf("dispatchedInst = %q, want inst-42", conv.dispatchedInst)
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
