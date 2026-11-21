//go:build dev

package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"testing"
	"time"

	"go.uber.org/mock/gomock"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation/agentconversationimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	agent "github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
)

const interactionScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"fixture"},
  "turns":[
    {"steps":[
      {"emit":"turn.started","turn_ref":"turn-1"},
      {"emit":"interaction.requested","interaction":{"id":"approval","kind":"approval","payload":{"tool":"Bash","input":{"keep_this_key":1}}}},
      {"emit":"interaction.requested","interaction":{"id":"question","kind":"question","payload":{"questions":[{"id":"fixture","text":"Continue?"}]}}},
      {"await_respond":"approval","approved":[{"emit":"item.completed","item":{"item_id":"reply","kind":"assistant_text","text":"Done"}}]},
      {"emit":"turn.completed","status":"completed"}
    ]},
    {"match":{"text_contains":"queued","model":"fixture","reasoning_effort":"high","service_tier":"fast"},"steps":[
      {"emit":"turn.started","turn_ref":"turn-2"},
      {"emit":"item.completed","item":{"item_id":"reply","kind":"assistant_text","text":"Next"}},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

type conversationFixture struct {
	service  *agentconversationimpl.Service
	sessions *agentrunimpl.Sessions
	storage  *storeimpl.Store
	files    *filestoreimpl.Service
	hub      *streamimpl.Hub
	agents   *agentrunimpl.Manager
	jobs     *asyncjobqueueimpl.Service
	ctx      context.Context
}

func newConversationFixture(t *testing.T, scenario string) *conversationFixture {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 8*time.Second)
	t.Cleanup(cancel)
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(paths.Root, "scenario.json"), []byte(scenario), 0o600); err != nil {
		t.Fatal(err)
	}
	flags, err := config.ParseFlags(nil)
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := config.Resolve(flags, "fixture-token", "tls", []byte(`{"agents":{"max_running_turns":1},"dev":{"agent_provider":"scripted","scenario":"scenario.json"}}`))
	if err != nil {
		t.Fatal(err)
	}
	clk, ids, logger := clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler)
	adapters, err := provideAdapters(cfg, paths, nil, clk, ids, logger)
	if err != nil {
		t.Fatal(err)
	}
	storage, cleanup := storeimpl.New(paths, clk, logger)
	t.Cleanup(cleanup)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	hub := streamimpl.New(clk, logger)
	t.Cleanup(hub.Close)
	jobs := asyncjobqueueimpl.New(logger)
	agents := agentrunimpl.NewManager(cfg, adapters, clk, ids, logger)
	files := filestoreimpl.New(paths, storage, clk, ids, logger)
	sessions := agentrunimpl.NewSessions(storage, clk, ids, agents, jobs, files, logger)
	f := &conversationFixture{
		service:  agentconversationimpl.New(storage, clk, ids, sessions, files, hub, logger),
		sessions: sessions, storage: storage, files: files, hub: hub, agents: agents, jobs: jobs, ctx: ctx,
	}
	if err := jobs.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		stop, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
		defer cancel()
		if err := errors.Join(jobs.Stopping(stop, nil), agents.Stopping(stop, nil)); err != nil {
			t.Error(err)
		}
	})
	return f
}

func TestDevBuildConversationEventsAndAutomaticQueue(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	started := f.submit(t, id, `{"text":"first","paths":[{"path":"/repo","kind":"directory"}]}`)
	if started.Turn == nil || started.Submission.Status != biz.SubmissionAttached {
		t.Fatalf("first submission = %+v", started)
	}
	value := f.wait(t, id, client, func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	checkPendingResources(t, &value)
	queued := f.submit(t, id, `{"text":"queued","model":"fixture","reasoning_effort":"high","service_tier":"fast"}`)
	if queued.Turn != nil || queued.Submission.Status != biz.SubmissionQueued || len(queued.Queue.SubmissionIDs) != 1 {
		t.Fatalf("queued submission = %+v", queued)
	}
	first := value.Turns.Turns[0].Interactions[0]
	if err := f.service.AnswerInteraction(f.ctx, id, first.ID, agent.InteractionApproved, `{"scope":"once"}`); err != nil {
		t.Fatal(err)
	}
	value = f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
	checkCompletedResources(t, &value)
	waitForConversationSummary(t, f, summaries, value.Conversation.ListSeq)
	checkConversationPushes(t, f, id, value.Conversation.Cwd, automaticQueuePushes)
	if err := f.service.DeleteConversation(f.ctx, id); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.GetConversation(f.ctx, id, 10); !errors.Is(err, biz.ErrNotFound) {
		t.Fatalf("query deleted conversation: %v", err)
	}
}

func checkPendingResources(t *testing.T, value *biz.Snapshot) {
	t.Helper()
	turn := value.Turns.Turns[0]
	if len(turn.Messages) != 1 || len(turn.Messages[0].Paths) != 1 || turn.Messages[0].Role != biz.RoleUser {
		t.Fatalf("user message = %+v", turn.Messages)
	}
	for i := range turn.Events {
		event := &turn.Events[i]
		if event.Type == string(agent.EventInteractionRequested) && (!event.Final || !json.Valid(event.Payload)) {
			t.Fatalf("pending interaction event = %+v", event)
		}
	}
}

func checkCompletedResources(t *testing.T, value *biz.Snapshot) {
	t.Helper()
	first := &value.Turns.Turns[0]
	second := &value.Turns.Turns[1]
	if first.Turn.Status != agent.TurnCompleted || len(first.Messages) != 2 || first.Messages[1].Role != biz.RoleAssistant {
		t.Fatalf("first turn resources = %+v", first)
	}
	if len(first.Interactions) != 2 || first.Interactions[0].Status != agent.InteractionApproved ||
		first.Interactions[1].Status != agent.InteractionCancelled {
		t.Fatalf("final interaction resources = %+v", first.Interactions)
	}
	var resolutions int
	for i := range first.Events {
		event := &first.Events[i]
		if !event.Final {
			t.Fatalf("history included a non-final event: %+v", event)
		}
		if event.Type == string(agent.EventInteractionResolved) {
			resolutions++
		}
	}
	if resolutions != 2 || value.Conversation.PendingInteractionCount != 0 || value.Conversation.QueueCount != 0 ||
		second.Turn.Index != 2 || value.Settings.ServiceTier != "fast" {
		t.Fatalf("end-of-turn state = %+v", value)
	}
}

func TestDevBuildConversationInterruptAndRevisionErrors(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	first := f.submit(t, id, `{"text":"first"}`)
	_ = f.wait(t, id, client, func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	second := f.submit(t, id, `{"text":"queued"}`)
	if err := f.service.InterruptTurn(f.ctx, id, first.Turn.ID); err != nil {
		t.Fatal(err)
	}
	snapshot := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Turns.Turns[0].Turn.Status == agent.TurnInterrupted
	})
	checkConversationBaseline(t, f, summaries, id, "interrupt-running", &snapshot)
	if !snapshot.Queue.Queue.Paused || snapshot.Conversation.PendingInteractionCount != 0 {
		t.Fatalf("interrupt state = %+v", snapshot)
	}
	action := biz.QueueAction{Type: biz.QueueRemove, Revision: second.Queue.Revision, SubmissionID: second.Submission.ID}
	if _, err := f.service.UpdateQueue(f.ctx, id, action); !errors.Is(err, biz.ErrQueueRevisionMismatch) {
		t.Fatalf("stale revision result = %v", err)
	}
	action.Revision = snapshot.Queue.Queue.Revision
	queue, err := f.service.UpdateQueue(f.ctx, id, action)
	if err != nil || queue.Paused || len(queue.SubmissionIDs) > 0 {
		t.Fatalf("remove ready queue = %+v, %v", queue, err)
	}
	if _, err := f.service.Steer(f.ctx, id, `{"text":"no running turn"}`); !errors.Is(err, agent.ErrNoRunningTurn) {
		t.Fatalf("steer idle turn = %v", err)
	}
	if err := f.service.SetDirectory(f.ctx, id, "/other"); !errors.Is(err, biz.ErrDirectoryLocked) {
		t.Fatalf("set directory after a turn = %v", err)
	}
}

func TestDevBuildConversationTurnLimitDoesNotDropAcceptedInput(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	cwd := t.TempDir()
	busy := f.createIn(t, cwd)
	client := f.subscribe(t, busy)
	f.submit(t, busy, `{"text":"first"}`)
	_ = f.wait(t, busy, client, func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	id := f.createIn(t, cwd)
	failed := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	f.submit(t, id, `{"text":"over the limit"}`)
	value := f.wait(t, id, failed, func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 1 && value.Turns.Turns[0].Turn.Status == agent.TurnFailed
	})
	turn := &value.Turns.Turns[0]
	checkConversationBaseline(t, f, summaries, id, "turn-limit", &value)
	if turn.Turn.Reason == nil || turn.Turn.Reason.Code != agent.ErrTurnLimit.Code() ||
		len(turn.Messages) != 1 || turn.Messages[0].Text != "over the limit" {
		t.Fatalf("admitted turn failure = %+v", turn)
	}
}

func TestDevBuildConversationInterruptBeforeDispatch(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	begin := make(chan struct{})
	f.jobs.Enqueue("session/"+f.sessionID(t, id), func(ctx context.Context) error {
		select {
		case <-ctx.Done():
		case <-begin:
		}
		return nil
	})
	first := f.submit(t, id, `{"text":"pending dispatch"}`)
	if err := f.service.InterruptTurn(f.ctx, id, first.Turn.ID); err != nil {
		t.Fatal(err)
	}
	close(begin)
	value := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Turns.Turns[0].Turn.Status == agent.TurnInterrupted
	})
	checkConversationBaseline(t, f, summaries, id, "interrupt-before-dispatch", &value)
	if value.Conversation.PendingInteractionCount != 0 {
		t.Fatalf("interrupted dispatch reached the provider: %+v", value)
	}
}

func TestDevBuildConversationFinishesAfterARejectedCallback(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	if err := f.storage.InTx(f.ctx, func(ctx context.Context) error {
		_, err := f.storage.DB(ctx).ExecContext(ctx, `CREATE TRIGGER fail_test_event BEFORE INSERT ON event
		WHEN NEW.type = 'interaction.requested' BEGIN SELECT RAISE(ABORT, 'test callback failure'); END`)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	f.submit(t, id, `{"text":"callback failure"}`)
	value := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Turns.Turns[0].Turn.Status == agent.TurnFailed
	})
	checkConversationBaseline(t, f, summaries, id, "callback-failure", &value)
	if value.Conversation.Status != biz.StatusIdle || len(value.Turns.Turns[0].Interactions) != 0 {
		t.Fatalf("callback failure left pending output: %+v", value)
	}
}

func TestDevBuildConversationDispatchErrors(t *testing.T) {
	t.Parallel()
	for _, stage := range []string{"start", "send"} {
		t.Run(stage, func(t *testing.T) {
			t.Parallel()
			f := newConversationFixture(t, interactionScenario)
			runner := NewMockRuntime(gomock.NewController(t))
			f.useAgent(runner)
			failure := &agent.FailureError{Reason: agent.FailureTransport, Err: errors.New("fixture refused input")}
			start := runner.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any())
			if stage == "start" {
				start.Return("", failure)
			} else {
				start.Return("session", nil)
				runner.EXPECT().Send(gomock.Any(), "session", gomock.Any()).Return(failure)
			}
			id := f.create(t)
			client := f.subscribe(t, id)
			summaries := f.subscribeTopics(t, []string{"conversations"})
			f.submit(t, id, `{"text":"admitted"}`)
			value := f.wait(t, id, client, func(value *biz.Snapshot) bool {
				return value.Turns.Turns[0].Turn.Status == agent.TurnFailed
			})
			result := &value.Turns.Turns[0]
			checkConversationBaseline(t, f, summaries, id, "dispatch-"+stage, &value)
			if len(result.Messages) != 1 || result.Turn.Reason == nil || result.Turn.Reason.Code != agent.ErrTransport.Code() {
				t.Fatalf("dispatch failure = %+v", result)
			}
		})
	}
}

func TestDevBuildConversationReopensUnknownSession(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	runner := NewMockRuntime(gomock.NewController(t))
	f.useAgent(runner)
	id := f.create(t)
	client := f.subscribe(t, id)
	if err := f.storage.InTx(f.ctx, func(ctx context.Context) error {
		_, err := f.storage.DB(ctx).ExecContext(ctx, "UPDATE session SET handle = 'unknown' WHERE owner_id = ?", id)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	var sink agent.Sink
	gomock.InOrder(
		runner.EXPECT().SetPermissionMode(gomock.Any(), "unknown", agent.PermissionModeDefault).Return(nil),
		runner.EXPECT().Send(gomock.Any(), "unknown", gomock.Any()).Return(agent.ErrUnknownSession),
		runner.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(
			func(_ context.Context, _ *agent.Spec, callback agent.Sink) (string, error) {
				sink = callback
				return "reopened", nil
			},
		),
		runner.EXPECT().Send(gomock.Any(), "reopened", gomock.Any()).DoAndReturn(
			func(ctx context.Context, _ string, _ *agent.Input) error {
				return sink.OnEvent(ctx, &agent.Event{Type: agent.EventTurnCompleted, TurnStatus: agent.TurnCompleted})
			},
		),
	)
	f.submit(t, id, `{"text":"relaunch session"}`)
	_ = f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Turns.Turns[0].Turn.Status == agent.TurnCompleted
	})
}

func TestDevBuildConversationClosesSessionStartedAfterDeletion(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	runner := NewMockRuntime(gomock.NewController(t))
	f.useAgent(runner)
	started, allowStart, closed := make(chan struct{}), make(chan struct{}), make(chan struct{})
	gomock.InOrder(
		runner.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(
			func(ctx context.Context, _ *agent.Spec, _ agent.Sink) (string, error) {
				close(started)
				select {
				case <-allowStart:
					return "late", nil
				case <-ctx.Done():
					return "", ctx.Err()
				}
			},
		),
		runner.EXPECT().Close(gomock.Any(), "late").DoAndReturn(func(context.Context, string) error {
			close(closed)
			return nil
		}),
	)
	id := f.create(t)
	f.submit(t, id, `{"text":"start and delete"}`)
	select {
	case <-started:
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
	if err := f.service.DeleteConversation(f.ctx, id); err != nil {
		t.Fatal(err)
	}
	close(allowStart)
	select {
	case <-closed:
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
}

func (f *conversationFixture) useAgent(runtime agentrunimpl.Runtime) {
	logger := slog.New(slog.DiscardHandler)
	clk, ids := clock.System{}, idgen.UUIDv7{}
	sessions := agentrunimpl.NewSessions(f.storage, clk, ids, runtime, f.jobs, f.files, logger)
	f.sessions = sessions
	f.service = agentconversationimpl.New(f.storage, clk, ids, sessions, f.files, f.hub, logger)
}

func (f *conversationFixture) sessionID(t *testing.T, id string) string {
	t.Helper()
	var session string
	if err := f.storage.DB(f.ctx).QueryRowContext(f.ctx, "SELECT session_id FROM conversation WHERE id = ?", id).Scan(&session); err != nil {
		t.Fatal(err)
	}
	return session
}

func (f *conversationFixture) create(t *testing.T) string {
	t.Helper()
	return f.createIn(t, t.TempDir())
}

func (f *conversationFixture) createIn(t *testing.T, cwd string) string {
	t.Helper()
	value, err := f.service.CreateConversation(f.ctx, biz.CreateInput{Provider: agent.ProviderScripted, Cwd: cwd})
	if err != nil {
		t.Fatal(err)
	}
	return value.ID
}

func (f *conversationFixture) submit(t *testing.T, id, body string) biz.SubmitResult {
	t.Helper()
	value, err := f.service.Submit(f.ctx, id, body)
	if err != nil {
		t.Fatal(err)
	}
	return value
}

func (f *conversationFixture) subscribe(t *testing.T, id string) stream.Client {
	t.Helper()
	return f.subscribeTopics(t, []string{"conversation/" + id})
}

func (f *conversationFixture) subscribeTopics(t *testing.T, topics []string) stream.Client {
	t.Helper()
	client, err := f.hub.Connect(stream.Renderer)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(client.Close)
	client.Subscribe(topics)
	client.Resume(0)
	return client
}

func (f *conversationFixture) wait(t *testing.T, id string, client stream.Client, ready func(*biz.Snapshot) bool) biz.Snapshot {
	t.Helper()
	for {
		snapshot, err := f.service.GetConversation(f.ctx, id, 10)
		if err != nil {
			t.Fatal(err)
		}
		if ready(&snapshot) {
			return snapshot
		}
		select {
		case <-client.Deliveries():
		case <-f.ctx.Done():
			t.Fatal(f.ctx.Err())
		}
	}
}

func (f *conversationFixture) waitForDispatch(t *testing.T, id string) {
	t.Helper()
	done := make(chan struct{})
	f.jobs.Enqueue("session/"+f.sessionID(t, id), func(context.Context) error {
		close(done)
		return nil
	})
	select {
	case <-done:
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
}
