//go:build dev

package main

import (
	"context"
	"errors"
	"sync"
	"testing"

	"go.uber.org/mock/gomock"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestDevBuildConversationSessionTransactionRollback(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	f.exec(t, `CREATE TRIGGER reject_session_insert BEFORE INSERT ON session
		BEGIN SELECT RAISE(ABORT, 'reject session'); END`)
	if _, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: agent.ProviderScripted}); err == nil {
		t.Fatal("create succeeded despite rejected session insert")
	}
	f.checkSessionRows(t, 0)
	f.exec(t, "DROP TRIGGER reject_session_insert")

	id := f.create(t)
	f.checkSessionRows(t, 1)
	f.exec(t, `CREATE TRIGGER reject_session_delete BEFORE DELETE ON session
		BEGIN SELECT RAISE(ABORT, 'reject session delete'); END`)
	if err := f.service.DeleteConversation(f.ctx, id); err == nil {
		t.Fatal("delete succeeded despite rejected session delete")
	}
	f.checkSessionRows(t, 1)
	f.exec(t, "DROP TRIGGER reject_session_delete")
	if err := f.service.DeleteConversation(f.ctx, id); err != nil {
		t.Fatal(err)
	}
	f.checkSessionRows(t, 0)
}

func TestDevBuildConversationRecoversRejectedCallbackWrite(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	f.exec(t, `CREATE TRIGGER reject_interaction_insert BEFORE INSERT ON interaction
		BEGIN SELECT RAISE(ABORT, 'reject interaction insert'); END`)
	id := f.create(t)
	client := f.subscribe(t, id)
	f.submit(t, id, `{"text":"reject the callback"}`)
	failed := f.wait(t, id, client, func(snapshot *biz.Snapshot) bool {
		return snapshot.Turns.Turns[0].Turn.Status == agent.TurnFailed
	})
	if failed.Conversation.PendingInteractionCount != 0 || len(failed.Turns.Turns[0].Interactions) != 0 {
		t.Fatalf("callback rollback left pending interactions: %+v", failed)
	}
}

func TestDevBuildConversationReturnsDeliveryFailures(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	runner := newMockAgentService(t)
	f.useAgent(runner)
	failure := &agent.FailureError{Reason: agent.FailureTransport, Err: errors.New("test delivery failed")}
	var sink agent.Sink
	runner.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, _ *agent.Spec, callback agent.Sink) (string, error) {
		sink = callback
		return "handle", nil
	})
	runner.EXPECT().Send(gomock.Any(), "handle", gomock.Any()).DoAndReturn(func(ctx context.Context, _ string, _ *agent.Input) error {
		return sink.OnEvent(ctx, &agent.Event{Type: agent.EventInteractionRequested, Interaction: &agent.Interaction{
			ID: "approval", Kind: agent.InteractionApproval, Approval: &agent.Approval{Tool: "Bash"},
		}})
	})
	runner.EXPECT().Respond(gomock.Any(), "handle", "approval", gomock.Any()).Return(failure)
	runner.EXPECT().Interrupt(gomock.Any(), "handle").Return(failure)
	runner.EXPECT().Close(gomock.Any(), "handle").Return(failure)

	id := f.create(t)
	client := f.subscribe(t, id)
	started := f.submit(t, id, `{"text":"deliver commands"}`)
	_ = f.wait(t, id, client, func(snapshot *biz.Snapshot) bool {
		return snapshot.Conversation.PendingInteractionCount == 1
	})
	f.waitForDispatch(t, id)
	if err := f.service.AnswerInteraction(f.ctx, id, "approval", agent.InteractionApproved, "{}"); !errors.Is(err, agent.ErrTransport) {
		t.Fatalf("answer delivery error = %v", err)
	}
	if err := f.service.InterruptTurn(f.ctx, id, started.Turn.ID); !errors.Is(err, agent.ErrTransport) {
		t.Fatalf("interrupt delivery error = %v", err)
	}
	if err := f.service.DeleteConversation(f.ctx, id); !errors.Is(err, agent.ErrTransport) {
		t.Fatalf("delete delivery error = %v", err)
	}
	f.checkSessionRows(t, 0)
}

func TestDevBuildSessionSendObserveAndRecovery(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	var mu sync.Mutex
	var observed []biz.Event
	f.service.sessions.ObserveEvents(func(_ context.Context, _ string, events []biz.Event) {
		mu.Lock()
		observed = append(observed, events...)
		mu.Unlock()
	})
	id := f.create(t)
	sent, err := f.service.sessions.Send(f.ctx, id, &biz.SendInput{Text: "first"})
	if err != nil || sent.TurnID == "" || sent.SubmissionID == "" {
		t.Fatalf("send = %+v, %v", sent, err)
	}
	state, err := f.service.sessions.State(f.ctx, id)
	if err != nil || !state.Running || state.RunningTurnID != sent.TurnID {
		t.Fatalf("state before recovery = %+v, %v", state, err)
	}
	if err := f.service.Starting(f.ctx); err != nil {
		t.Fatal(err)
	}
	after, err := f.service.sessions.State(f.ctx, id)
	if err != nil || after.Running || !after.InterruptedByRestart {
		t.Fatalf("state after recovery = %+v, %v", after, err)
	}
	mu.Lock()
	count := len(observed)
	mu.Unlock()
	if count == 0 {
		t.Fatal("expected post-commit observer to receive session events")
	}
}

func (f *conversationFixture) exec(t *testing.T, sql string) {
	t.Helper()
	if err := f.storage.InTx(f.ctx, func(ctx context.Context) error {
		_, err := f.storage.DB(ctx).ExecContext(ctx, sql)
		return err
	}); err != nil {
		t.Fatal(err)
	}
}

func (f *conversationFixture) checkSessionRows(t *testing.T, want int) {
	t.Helper()
	var sessions int
	if err := f.storage.DB(f.ctx).QueryRowContext(f.ctx, `SELECT count(*) FROM session`).Scan(&sessions); err != nil || sessions != want {
		t.Fatalf("session rows = %d, want %d, error = %v", sessions, want, err)
	}
}
