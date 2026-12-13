//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"errors"
	"testing"

	"go.uber.org/mock/gomock"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestDevBuildConversationSessionSharesTransaction(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	f.exec(t, `CREATE TRIGGER reject_conversation BEFORE INSERT ON conversation
		BEGIN SELECT RAISE(ABORT, 'reject conversation'); END`)
	if _, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: agent.ProviderScripted}); err == nil {
		t.Fatal("create succeeded despite rejected conversation insert")
	}
	f.checkOwnerRows(t, 0)
	f.exec(t, "DROP TRIGGER reject_conversation")

	id := f.create(t)
	f.checkOwnerRows(t, 1)
	f.exec(t, `CREATE TRIGGER reject_session BEFORE DELETE ON session
		BEGIN SELECT RAISE(ABORT, 'reject session'); END`)
	if err := f.service.DeleteConversation(f.ctx, id); err == nil {
		t.Fatal("delete succeeded despite rejected session delete")
	}
	f.checkOwnerRows(t, 1)
	f.exec(t, "DROP TRIGGER reject_session")
	if err := f.service.DeleteConversation(f.ctx, id); err != nil {
		t.Fatal(err)
	}
	f.checkOwnerRows(t, 0)
}

func TestDevBuildConversationRecoversRejectedObserverWrite(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	f.exec(t, `CREATE TRIGGER reject_observer_write BEFORE UPDATE ON conversation
		WHEN (SELECT pending_interactions FROM session WHERE id = NEW.session_id) > 0
		BEGIN SELECT RAISE(ABORT, 'reject observer update'); END`)
	id := f.create(t)
	client := f.subscribe(t, id)
	f.submit(t, id, `{"text":"reject the observer"}`)
	failed := f.wait(t, id, client, func(snapshot *biz.Snapshot) bool {
		return snapshot.Turns.Turns[0].Turn.Status == agent.TurnFailed
	})
	if failed.Conversation.PendingInteractionCount != 0 || len(failed.Turns.Turns[0].Interactions) != 0 {
		t.Fatalf("observer rollback left pending interactions: %+v", failed)
	}
}

func TestDevBuildConversationReturnsDeliveryFailures(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	runner := NewMockRuntime(gomock.NewController(t))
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
	f.checkOwnerRows(t, 0)
}

type sessionObserverFunc func(context.Context, *agent.Session, []agent.SessionEvent) error

func (observer sessionObserverFunc) OnEvents(ctx context.Context, session *agent.Session, events []agent.SessionEvent) error {
	return observer(ctx, session, events)
}

func TestDevBuildSessionOwnerWritesReturnEvents(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	f.sessions.Observe("test", sessionObserverFunc(func(context.Context, *agent.Session, []agent.SessionEvent) error {
		return errors.New("owner writes must not notify observers")
	}))
	session, err := f.sessions.Create(f.ctx, &agent.CreateInput{
		Owner: agent.Owner{Kind: "test", ID: "test"}, Provider: agent.ProviderScripted,
		Settings: agent.Settings{PermissionMode: agent.PermissionModeDefault},
	})
	if err != nil {
		t.Fatal(err)
	}
	sent, err := f.sessions.Send(f.ctx, session.ID, &agent.SessionInput{Text: "first"})
	if err != nil || len(sent.Events) != 2 || sent.Session.ActiveTurnID != sent.Turn.ID {
		t.Fatalf("send = %+v, %v", sent, err)
	}
	recovered, err := f.sessions.Recover(f.ctx, session.ID)
	if err != nil || len(recovered) != 1 || recovered[0].Seq != sent.Session.LastSeq+1 {
		t.Fatalf("recover = %+v, %v", recovered, err)
	}
	after, err := f.sessions.Get(f.ctx, session.ID)
	if err != nil || after.ActiveTurnID != "" || after.LastSeq != recovered[0].Seq {
		t.Fatalf("session after recovery = %+v, %v", after, err)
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

func (f *conversationFixture) checkOwnerRows(t *testing.T, want int) {
	t.Helper()
	var conversations, sessions, owned int
	err := f.storage.DB(f.ctx).QueryRowContext(f.ctx, `SELECT
		(SELECT count(*) FROM conversation),
		(SELECT count(*) FROM session),
		(SELECT count(*) FROM conversation c JOIN session s ON c.session_id = s.id
			WHERE s.owner_kind = 'agentconversation' AND s.owner_id = c.id AND c.id != s.id)`).Scan(&conversations, &sessions, &owned)
	if err != nil || conversations != want || sessions != want || owned != want {
		t.Fatalf("conversation and session rows = %d/%d/%d, want %d each, error = %v", conversations, sessions, owned, want, err)
	}
}
