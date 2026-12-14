//go:build dev

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/netip"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"go.uber.org/mock/gomock"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentruntest"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler/schedulerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/shared/errs"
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
    {"match":{"text_contains":"queued","model":"fixture","reasoning_effort":"high","speed":"fast"},"steps":[
      {"emit":"turn.started","turn_ref":"turn-2"},
      {"emit":"item.completed","item":{"item_id":"reply","kind":"assistant_text","text":"Next"}},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

type conversationEndpoint struct{}

func (conversationEndpoint) Addr() netip.AddrPort          { return netip.MustParseAddrPort("127.0.0.1:12345") }
func (conversationEndpoint) Certificate() (string, string) { return "fixture-fingerprint", "" }

type conversationServiceFacade struct {
	biz.ConversationService
	biz.QueueService
	sessions biz.Sessions
	module   *modagentconv.Module
	unit     lifecycle.Unit
}

func newConversationServiceFacade(mod *modagentconv.Module) *conversationServiceFacade {
	return &conversationServiceFacade{
		ConversationService: mod.Conversations,
		QueueService:        mod.Queue,
		sessions:            mod.Sessions,
		module:              mod,
		unit:                mod.Recovery,
	}
}

func (s *conversationServiceFacade) Starting(ctx context.Context) error {
	if starter, ok := s.unit.Service.(lifecycle.Starter); ok {
		return starter.Starting(ctx)
	}
	return nil
}

type conversationFixture struct {
	service   *conversationServiceFacade
	keys      *credentialimpl.Service
	storage   *storeimpl.Store
	files     *filestoreimpl.Service
	resources *fakeResources
	hub       *streamimpl.Hub
	agents    *agentrunimpl.Manager
	jobs      *asyncjobqueueimpl.Service
	sched     *schedulerimpl.Service
	ctx       context.Context
	paths     home.Paths
	cfg       config.Values
	providers []biz.Provider
}

func newConversationFixture(t *testing.T, scenario string) *conversationFixture {
	t.Helper()
	return newConversationFixtureWithTurns(t, scenario, 1)
}

func newConversationFixtureWithTurns(t *testing.T, scenario string, maxTurns int) *conversationFixture {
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
	cfg, err := config.Resolve(flags, "fixture-token", "tls", fmt.Appendf(nil, `{"agents":{"max_running_turns":%d},"dev":{"agent_provider":"scripted","scenario":"scenario.json"}}`, maxTurns))
	if err != nil {
		t.Fatal(err)
	}
	clk, ids, logger := clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler)
	adapters, err := provideAdapters(cfg, paths, nil, clk, ids, logger)
	if err != nil {
		t.Fatal(err)
	}
	providers := make([]biz.Provider, 0, len(adapters))
	for provider := range adapters {
		providers = append(providers, provider)
	}
	slices.Sort(providers)
	storage, cleanup := storeimpl.New(paths, clk, logger)
	t.Cleanup(cleanup)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	hub := streamimpl.New(clk, logger)
	t.Cleanup(hub.Close)
	jobs := asyncjobqueueimpl.New(logger)
	sched := schedulerimpl.New(clk, logger)
	agents := agentrunimpl.NewManager(cfg, adapters, clk, ids, logger)
	files := filestoreimpl.New(paths, storage, clk, ids, logger)
	resources := &fakeResources{dir: t.TempDir()}
	keys := credentialimpl.New(paths)
	if err := keys.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	mod := modagentconv.New(&modagentconv.Deps{
		Store: storage, Clock: clk, IDs: ids, Agents: agents, Files: files, Resources: resources,
		Stream: hub, Jobs: jobs, Scheduler: sched, Credentials: keys,
		Listener: conversationEndpoint{}, Executable: "/test/daemon", Paths: paths,
		Providers: providers, MaxRunningTurns: maxTurns, Logger: logger,
	})
	f := &conversationFixture{
		service: newConversationServiceFacade(mod),
		storage: storage, files: files, resources: resources, hub: hub, agents: agents, jobs: jobs, sched: sched,
		ctx: ctx, paths: paths, keys: keys, cfg: cfg, providers: providers,
	}
	if err := jobs.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		stop, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
		defer cancel()
		if err := errors.Join(jobs.Stopping(stop, nil), f.agents.Stopping(stop, nil)); err != nil {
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
	f.resources.put(t, "res_notes", []byte("notes"))
	started := f.submit(t, id, `{"text":"first","attachments":[{"resource_id":"res_notes","name":"notes.txt","mime_type":"text/plain","size":5}]}`)
	if started.Turn == nil || started.Submission.Status != biz.SubmissionAttached {
		t.Fatalf("first submission = %+v", started)
	}
	value := f.wait(t, id, client, func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	checkPendingResources(t, &value)
	if !value.Conversation.LastTurnSentAt.Equal(value.Turns.Turns[0].Messages[0].CreatedAt) {
		t.Fatalf("last turn send time = %v, first user message = %v", value.Conversation.LastTurnSentAt, value.Turns.Turns[0].Messages[0].CreatedAt)
	}
	queued := f.submit(t, id, `{"text":"queued","model":"fixture","reasoning_effort":"high","speed":"fast"}`)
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
	if !value.Conversation.LastTurnSentAt.Equal(value.Turns.Turns[1].Messages[0].CreatedAt) {
		t.Fatalf("last turn send time changed after reply: %v", value.Conversation.LastTurnSentAt)
	}
	waitForConversationSummary(t, f, summaries, value.Conversation.Version)
	checkConversationPushes(t, f, id, value.Conversation.Cwd, "automatic-queue")
	checkCompletionReceipts(t, f, id, &value)
	checkTurnNavigation(t, f, id, &value)
	if err := f.service.DeleteConversation(f.ctx, id); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.GetConversation(f.ctx, id, 10); !errors.Is(err, biz.ErrNotFound) {
		t.Fatalf("query deleted conversation: %v", err)
	}
}

func checkTurnNavigation(t *testing.T, f *conversationFixture, id string, value *biz.Snapshot) {
	t.Helper()
	newest, err := f.service.GetTurnNavigation(f.ctx, id, biz.TurnNavigationQuery{Limit: 1})
	if err != nil || newest.Count != 2 || len(newest.Entries) != 1 || len(newest.Turns) != 0 ||
		!newest.HasEarlier || newest.HasLater || newest.Entries[0].Preview != "queued" {
		t.Fatalf("lightweight newest page: %+v, %v", newest, err)
	}
	first, err := f.service.GetTurnNavigation(f.ctx, id, biz.TurnNavigationQuery{
		AroundIndex: 1, Limit: 1, IncludeTurns: true,
	})
	if err != nil || first.HasEarlier || !first.HasLater || len(first.Turns) != 1 ||
		first.Turns[0].Turn.ID != value.Turns.Turns[0].Turn.ID || first.Entries[0].Preview != "first" {
		t.Fatalf("located first turn: %+v, %v", first, err)
	}
	later, err := f.service.GetTurnNavigation(f.ctx, id, biz.TurnNavigationQuery{AfterIndex: 1, Limit: 1})
	if err != nil || len(later.Entries) != 1 || later.Entries[0] != newest.Entries[0] {
		t.Fatalf("later page: %+v, %v", later, err)
	}
}

func checkCompletionReceipts(t *testing.T, f *conversationFixture, id string, value *biz.Snapshot) {
	t.Helper()
	latest := value.Conversation.Completion
	if latest == nil || latest.TurnID != value.Turns.Turns[1].Turn.ID || value.Conversation.ReadCompletionSeq != 0 {
		t.Fatalf("latest unread completion = %+v", value.Conversation)
	}
	first := value.Turns.Turns[0]
	events, err := f.service.ListEvents(f.ctx, id, 0, 200)
	if err != nil {
		t.Fatal(err)
	}
	older := biz.CompletionPosition{TurnID: first.Turn.ID}
	for i := range events.Events {
		ev := &events.Events[i]
		if ev.TurnID == first.Turn.ID && ev.Type == biz.EventTurnCompleted {
			older.Seq = ev.Seq
		}
	}
	bad := biz.CompletionPosition{TurnID: older.TurnID, Seq: latest.Seq}
	if err := f.service.MarkCompletionRead(f.ctx, id, bad); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("receipt for mismatched turn = %v", err)
	}
	if err := f.service.MarkCompletionRead(f.ctx, id, older); err != nil {
		t.Fatal(err)
	}
	after, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil || after.Conversation.ReadCompletionSeq != older.Seq || after.Conversation.Completion == nil || *after.Conversation.Completion != *latest {
		t.Fatalf("older receipt advanced past displayed turn: %+v, %v", after.Conversation, err)
	}
	if err := f.service.MarkCompletionRead(f.ctx, id, *latest); err != nil {
		t.Fatal(err)
	}
	if err := f.service.MarkCompletionRead(f.ctx, id, older); err != nil {
		t.Fatal(err)
	}
	read, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil || read.Conversation.ReadCompletionSeq != latest.Seq {
		t.Fatalf("receipt moved backwards: %+v, %v", read.Conversation, err)
	}
}

func TestDevBuildConversationPinPersistsAndDoesNotCreateSpuriousUpdates(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	before, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil || before.Conversation.Pinned {
		t.Fatalf("new conversation = %+v, %v", before.Conversation, err)
	}
	pinned := true
	if err := f.service.UpdateConversation(f.ctx, id, biz.ConversationPatch{Pinned: &pinned}); err != nil {
		t.Fatal(err)
	}
	pins, err := f.service.ListConversations(f.ctx, biz.ListQuery{Segment: biz.SegmentPinned})
	if err != nil || len(pins.Conversations) != 1 || !pins.Conversations[0].Pinned {
		t.Fatalf("pinned segment = %+v, %v", pins, err)
	}
	pinnedVersion := pins.Conversations[0].Version
	if err := f.service.UpdateConversation(f.ctx, id, biz.ConversationPatch{Pinned: &pinned}); err != nil {
		t.Fatal(err)
	}
	unchanged, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil || unchanged.Conversation.Version != pinnedVersion {
		t.Fatalf("repeated pin bumped version: %+v, %v", unchanged.Conversation, err)
	}
	pinned = false
	if err := f.service.UpdateConversation(f.ctx, id, biz.ConversationPatch{Pinned: &pinned}); err != nil {
		t.Fatal(err)
	}
	unpinned, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil || unpinned.Conversation.Pinned || unpinned.Conversation.Version <= pinnedVersion {
		t.Fatalf("unpinned conversation = %+v, %v", unpinned.Conversation, err)
	}
}

func TestDevBuildConversationDefaultWorkspaceAndSearch(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	defaultWorkspace, err := f.paths.DefaultWorkspace()
	if err != nil {
		t.Fatal(err)
	}
	created, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: agent.ProviderScripted})
	if err != nil || created.Conversation.Cwd != defaultWorkspace {
		t.Fatalf("default working directory: %+v, want %q, err %v", created, defaultWorkspace, err)
	}
	title := "Searchable Target"
	if err := f.service.UpdateConversation(f.ctx, created.Conversation.ID, biz.ConversationPatch{Title: &title}); err != nil {
		t.Fatal(err)
	}
	found, err := f.service.SearchConversations(f.ctx, biz.SearchQuery{Query: "target"})
	if err != nil || len(found.Conversations) != 1 || found.Conversations[0].ID != created.Conversation.ID {
		t.Fatalf("search conversations = %+v, %v", found, err)
	}
}

func TestDevBuildConversationReordersPausedQueueWithoutDispatch(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	initial, err := f.service.GetQueue(f.ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	queue, err := f.service.UpdateQueue(f.ctx, id, &biz.QueueAction{Type: biz.QueuePause, Revision: initial.Queue.Revision})
	if err != nil || !queue.Paused {
		t.Fatalf("pause empty queue: %+v, %v", queue, err)
	}
	first := f.submit(t, id, `{"text":"later"}`)
	second := f.submit(t, id, `{"text":"first after resume"}`)
	if first.Turn != nil || second.Turn != nil {
		t.Fatal("held submissions started a turn")
	}
	order := []string{second.Submission.ID, first.Submission.ID}
	action := biz.QueueAction{Type: biz.QueueReorder, Revision: first.Queue.Revision, SubmissionIDs: order}
	if _, err := f.service.UpdateQueue(f.ctx, id, &action); !errors.Is(err, biz.ErrQueueRevisionMismatch) {
		t.Fatalf("stale reorder: %v", err)
	}
	action.Revision = second.Queue.Revision
	action.SubmissionIDs = []string{first.Submission.ID, first.Submission.ID}
	if _, err := f.service.UpdateQueue(f.ctx, id, &action); !errors.Is(err, biz.ErrQueueRevisionMismatch) {
		t.Fatalf("duplicate reorder: %v", err)
	}
	action.SubmissionIDs = order
	queue, err = f.service.UpdateQueue(f.ctx, id, &action)
	if err != nil || !queue.Paused || queue.Revision != action.Revision+1 || !slices.Equal(order, queue.SubmissionIDs) {
		t.Fatalf("reorder: %+v, %v", queue, err)
	}
	action.Revision = queue.Revision
	unchanged, err := f.service.UpdateQueue(f.ctx, id, &action)
	if err != nil || unchanged.Revision != queue.Revision {
		t.Fatalf("unchanged order: %+v, %v", unchanged, err)
	}
	queue, err = f.service.UpdateQueue(f.ctx, id, &biz.QueueAction{Type: biz.QueueResume, Revision: queue.Revision})
	if err != nil || queue.Paused || !slices.Equal(queue.SubmissionIDs, order[1:]) {
		t.Fatalf("resume: %+v, %v", queue, err)
	}
	value := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 2
	})
	if value.Turns.Turns[0].Messages[0].SubmissionID != second.Submission.ID {
		t.Fatalf("dispatched wrong item: %+v", value.Turns.Turns[0].Messages)
	}
}

func checkPendingResources(t *testing.T, value *biz.Snapshot) {
	t.Helper()
	turn := value.Turns.Turns[0]
	if len(turn.Messages) != 1 || len(turn.Messages[0].Attachments) != 1 {
		t.Fatalf("user message = %+v", turn.Messages)
	}
	if len(turn.Interactions) != 2 || !json.Valid(turn.Interactions[0].Request) {
		t.Fatalf("pending interactions = %+v", turn.Interactions)
	}
}

func checkCompletedResources(t *testing.T, value *biz.Snapshot) {
	t.Helper()
	first := &value.Turns.Turns[0]
	second := &value.Turns.Turns[1]
	if first.Turn.Status != agent.TurnCompleted || len(first.Messages) != 1 ||
		len(first.Items) != 1 || first.Items[0].Kind != agent.ItemAssistantText {
		t.Fatalf("first turn resources = %+v", first)
	}
	if len(first.Interactions) != 2 || first.Interactions[0].Status != agent.InteractionApproved ||
		first.Interactions[1].Status != agent.InteractionCancelled {
		t.Fatalf("final interaction resources = %+v", first.Interactions)
	}
	if value.Conversation.PendingInteractionCount != 0 || value.Conversation.QueueCount != 0 ||
		second.Turn.Index != 2 || value.Settings.Speed != "fast" {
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
	if _, err := f.service.UpdateQueue(f.ctx, id, &action); !errors.Is(err, biz.ErrQueueRevisionMismatch) {
		t.Fatalf("stale revision result = %v", err)
	}
	action.Revision = snapshot.Queue.Queue.Revision
	queue, err := f.service.UpdateQueue(f.ctx, id, &action)
	if err != nil || !queue.Paused || len(queue.SubmissionIDs) > 0 {
		t.Fatalf("removing the last submission lifted a user's hold: %+v, %v", queue, err)
	}
	if _, err := f.service.Steer(f.ctx, id, `{"text":"no running turn"}`); !errors.Is(err, agent.ErrNoRunningTurn) {
		t.Fatalf("steer idle turn = %v", err)
	}
}

func TestDevBuildManualStopHoldsAnEmptyQueue(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	first := f.submit(t, id, `{"text":"first"}`)
	_ = f.wait(t, id, client, func(view *biz.Snapshot) bool { return view.Conversation.PendingInteractionCount == 2 })
	if err := f.service.InterruptTurn(f.ctx, id, first.Turn.ID); err != nil {
		t.Fatal(err)
	}
	_ = f.wait(t, id, client, func(view *biz.Snapshot) bool {
		return view.Turns.Turns[0].Turn.Status == agent.TurnInterrupted
	})
	next := f.submit(t, id, `{"text":"wait for explicit resume"}`)
	if next.Turn != nil || !next.Queue.Paused || next.Submission.Status != biz.SubmissionQueued {
		t.Fatalf("message dispatched after an explicit stop: %+v", next)
	}
	queue, err := f.service.UpdateQueue(f.ctx, id, &biz.QueueAction{Type: biz.QueueResume, Revision: next.Queue.Revision})
	if err != nil || queue.Paused || len(queue.SubmissionIDs) != 0 {
		t.Fatalf("resume did not dispatch the waiting message: %+v, %v", queue, err)
	}
}

func TestDevBuildConversationTurnLimitWaitsThenDispatches(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	busy := f.create(t)
	first := f.submit(t, busy, `{"text":"first"}`)
	f.wait(t, busy, f.subscribe(t, busy), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	id := f.create(t)
	waiting := f.submit(t, id, `{"text":"wait for capacity"}`)
	if waiting.Turn != nil || waiting.Queue.Paused || waiting.Submission.Status != biz.SubmissionQueued {
		t.Fatalf("capacity must queue accepted input: %+v", waiting)
	}
	if err := f.service.InterruptTurn(f.ctx, busy, first.Turn.ID); err != nil {
		t.Fatal(err)
	}
	value := f.wait(t, id, f.subscribe(t, id), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	if len(value.Turns.Turns) != 1 || value.Turns.Turns[0].Messages[0].Text != "wait for capacity" || value.Conversation.QueueCount != 0 {
		t.Fatalf("capacity refill dropped input: %+v", value)
	}
}

func TestDevBuildConversationInterruptBeforeDispatch(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	begin := make(chan struct{})
	f.jobs.Enqueue("session/"+id, func(ctx context.Context) error {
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
			runner := newMockAgentService(t)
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
	runner := newMockAgentService(t)
	f.useAgent(runner)
	id := f.create(t)
	client := f.subscribe(t, id)
	var sink agent.Sink
	gomock.InOrder(
		runner.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(
			func(_ context.Context, _ *agent.Spec, callback agent.Sink) (string, error) {
				sink = callback
				return "stale-handle", nil
			},
		),
		runner.EXPECT().Send(gomock.Any(), "stale-handle", gomock.Any()).DoAndReturn(
			func(ctx context.Context, _ string, _ *agent.Input) error {
				return sink.OnEvent(ctx, &agent.Event{Type: agent.EventTurnCompleted, TurnStatus: agent.TurnCompleted})
			},
		),
		runner.EXPECT().SetPermissionMode(gomock.Any(), "stale-handle", agent.PermissionModeDefault).Return(nil),
		runner.EXPECT().Send(gomock.Any(), "stale-handle", gomock.Any()).Return(agent.ErrUnknownSession),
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
	f.submit(t, id, `{"text":"open handle"}`)
	_ = f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 1 && value.Turns.Turns[0].Turn.Status == agent.TurnCompleted
	})
	f.submit(t, id, `{"text":"relaunch session"}`)
	_ = f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
}

func TestDevBuildConversationClosesSessionStartedAfterDeletion(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	runner := newMockAgentService(t)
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

func newMockAgentService(t *testing.T) *agentruntest.MockService {
	t.Helper()
	mock := agentruntest.NewMockService(gomock.NewController(t))
	mock.EXPECT().ValidateLaunch(gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	mock.EXPECT().GenerateTitle(gomock.Any(), gomock.Any(), gomock.Any(), gomock.Any()).Return("", nil).AnyTimes()
	return mock
}

func (f *conversationFixture) useAgent(runtime agent.Service) {
	logger := slog.New(slog.DiscardHandler)
	clk, ids := clock.System{}, idgen.UUIDv7{}
	f.service = newConversationServiceFacade(modagentconv.New(&modagentconv.Deps{
		Store: f.storage, Clock: clk, IDs: ids, Agents: runtime, Files: f.files, Resources: f.resources,
		Stream: f.hub, Jobs: f.jobs, Scheduler: f.sched, Credentials: f.keys,
		Listener: conversationEndpoint{}, Executable: "/test/daemon", Paths: f.paths,
		Providers: f.providers, MaxRunningTurns: config.DefaultMaxRunningTurns, Logger: logger,
	}))
}

func (f *conversationFixture) restart(t *testing.T) {
	t.Helper()
	stop, cancel := context.WithTimeout(context.WithoutCancel(f.ctx), time.Second)
	defer cancel()
	if err := f.agents.Stopping(stop, nil); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	clk, ids := clock.System{}, idgen.UUIDv7{}
	adapters, err := provideAdapters(f.cfg, f.paths, nil, clk, ids, logger)
	if err != nil {
		t.Fatal(err)
	}
	f.agents = agentrunimpl.NewManager(f.cfg, adapters, clk, ids, logger)
	f.service = newConversationServiceFacade(modagentconv.New(&modagentconv.Deps{
		Store: f.storage, Clock: clk, IDs: ids, Agents: f.agents, Files: f.files, Resources: f.resources,
		Stream: f.hub, Jobs: f.jobs, Scheduler: f.sched, Credentials: f.keys,
		Listener: conversationEndpoint{}, Executable: "/test/daemon", Paths: f.paths,
		Providers: f.providers, MaxRunningTurns: f.cfg.AgentSettings().MaxRunningTurns, Logger: logger,
	}))
	if err := f.service.Starting(f.ctx); err != nil {
		t.Fatal(err)
	}
}

func (f *conversationFixture) create(t *testing.T) string {
	t.Helper()
	value, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: agent.ProviderScripted})
	if err != nil {
		t.Fatal(err)
	}
	return value.Conversation.ID
}

func (f *conversationFixture) submit(t *testing.T, id, body string) biz.SubmitResult {
	t.Helper()
	value, err := f.service.Submit(f.ctx, id, biz.SubmitInput{Input: body})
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
	f.jobs.Enqueue("session/"+id, func(context.Context) error {
		close(done)
		return nil
	})
	select {
	case <-done:
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
}

// fakeResources serves cloud resources from files the test put in dir.
type fakeResources struct {
	dir string
}

func (r *fakeResources) Fetch(_ context.Context, ids []string) ([]string, error) {
	out := make([]string, len(ids))
	for i, id := range ids {
		out[i] = filepath.Join(r.dir, id)
		if _, err := os.Stat(out[i]); err != nil {
			return nil, fmt.Errorf("fetch fake resource: %w", err)
		}
	}
	return out, nil
}

func (r *fakeResources) put(t *testing.T, id string, body []byte) string {
	t.Helper()
	path := filepath.Join(r.dir, id)
	if err := os.WriteFile(path, body, 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}
