//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"go.uber.org/mock/gomock"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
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
    {"match":{"text_contains":"queued","model":"fixture","reasoning_effort":"high","service_tier":"fast"},"steps":[
      {"emit":"turn.started","turn_ref":"turn-2"},
      {"emit":"item.completed","item":{"item_id":"reply","kind":"assistant_text","text":"Next"}},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

type conversationServiceFacade struct {
	biz.ConversationService
	biz.QueueService
	biz.BranchService
	biz.WorkspaceService
	biz.ImporterService
	module *modagentconv.Module
	unit   lifecycle.Unit
}

func newConversationServiceFacade(mod *modagentconv.Module) *conversationServiceFacade {
	return &conversationServiceFacade{
		ConversationService: mod.Conversations,
		QueueService:        mod.Queue,
		BranchService:       mod.Branches,
		WorkspaceService:    mod.Workspace,
		ImporterService:     mod.Importer,
		module:              mod,
		unit:                mod.Unit,
	}
}

func (s *conversationServiceFacade) Starting(ctx context.Context) error {
	if starter, ok := s.unit.Service.(lifecycle.Starter); ok {
		return starter.Starting(ctx)
	}
	return nil
}

type conversationFixture struct {
	service  *conversationServiceFacade
	keys     *credentialimpl.Service
	sessions *agentrunimpl.Sessions
	storage  *storeimpl.Store
	files    *filestoreimpl.Service
	hub      *streamimpl.Hub
	agents   *agentrunimpl.Manager
	jobs     *asyncjobqueueimpl.Service
	ctx      context.Context
	paths    home.Paths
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
	sessions := agentrunimpl.NewSessions(cfg, storage, clk, ids, agents, jobs, files, nil, logger)
	keys := credentialimpl.New(paths)
	if err := keys.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	mod := modagentconv.New(&modagentconv.Deps{
		Store: storage, Clock: clk, IDs: ids, Runtime: sessions,
		Stream: hub, Logger: logger, Paths: paths, Credentials: keys,
		Listener: fixtureEndpoint{}, Executable: "/test/daemon", Tools: conversationDelegationTools(),
	})
	f := &conversationFixture{
		service:  newConversationServiceFacade(mod),
		sessions: sessions, storage: storage, files: files, hub: hub, agents: agents, jobs: jobs, ctx: ctx, paths: paths, keys: keys,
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
	if value.Conversation.LastTurnSentAt == nil || !value.Conversation.LastTurnSentAt.Equal(value.Turns.Turns[0].Messages[0].CreatedAt) {
		t.Fatalf("last turn send time = %v, first user message = %v", value.Conversation.LastTurnSentAt, value.Turns.Turns[0].Messages[0].CreatedAt)
	}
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
	if value.Conversation.LastTurnSentAt == nil || !value.Conversation.LastTurnSentAt.Equal(value.Turns.Turns[1].Messages[0].CreatedAt) {
		t.Fatalf("last turn send time changed after reply: %v", value.Conversation.LastTurnSentAt)
	}
	waitForConversationSummary(t, f, summaries, value.Conversation.ListSeq)
	checkConversationPushes(t, f, id, value.Conversation.Cwd, automaticQueuePushes)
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
	older := biz.CompletionPosition{TurnID: first.Turn.ID}
	for i := range first.Events {
		if first.Events[i].Type == string(agent.EventTurnCompleted) {
			older.Seq = first.Events[i].Seq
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
	if err != nil || before.Conversation.Pinned || before.Conversation.LastTurnSentAt != nil {
		t.Fatalf("new conversation = %+v, %v", before.Conversation, err)
	}
	pinned := true
	if err := f.service.UpdateConversation(f.ctx, id, biz.ConversationPatch{Pinned: &pinned}); err != nil {
		t.Fatal(err)
	}
	pins, err := f.service.ListConversations(f.ctx, before.Conversation.ListSeq)
	if err != nil || len(pins.Conversations) != 1 || !pins.Conversations[0].Pinned {
		t.Fatalf("pinned list delta = %+v, %v", pins, err)
	}
	if err := f.service.UpdateConversation(f.ctx, id, biz.ConversationPatch{Pinned: &pinned}); err != nil {
		t.Fatal(err)
	}
	unchanged, err := f.service.ListConversations(f.ctx, pins.ListSeq)
	if err != nil || len(unchanged.Conversations) != 0 || unchanged.ListSeq != pins.ListSeq {
		t.Fatalf("repeated pin changed the list: %+v, %v", unchanged, err)
	}
	pinned = false
	if err := f.service.UpdateConversation(f.ctx, id, biz.ConversationPatch{Pinned: &pinned}); err != nil {
		t.Fatal(err)
	}
	unpinned, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil || unpinned.Conversation.Pinned || unpinned.Conversation.ListSeq <= pins.ListSeq {
		t.Fatalf("unpinned conversation = %+v, %v", unpinned.Conversation, err)
	}
}

func TestDevBuildConversationDefaultWorkspaceAndFolderProjects(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	before, err := f.service.ListConversations(f.ctx, 0)
	if err != nil || len(before.Projects) != 1 || !before.Projects[0].Default {
		t.Fatalf("default folder project: %+v, %v", before, err)
	}
	created, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: "scripted"})
	if err != nil || created.Cwd != before.Projects[0].Path {
		t.Fatalf("default working directory: %+v, %v", created, err)
	}
	dir := t.TempDir()
	project, err := f.service.AddFolderProject(f.ctx, dir)
	if err != nil || project.Default || project.ID == "" {
		t.Fatalf("register project: %+v, %v", project, err)
	}
	again, err := f.service.AddFolderProject(f.ctx, dir)
	if err != nil || project != again {
		t.Fatalf("register same folder: %+v, %v", again, err)
	}
	if _, err := f.service.AddFolderProject(f.ctx, "relative"); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("relative project directory: %v", err)
	}
	after, err := f.service.ListConversations(f.ctx, created.ListSeq)
	if err != nil || len(after.Projects) != 2 || after.Projects[0] != project || len(after.Conversations) != 0 {
		t.Fatalf("project catalog and list cursor: %+v, %v", after, err)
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
	if err := f.service.SetDirectory(f.ctx, id, "/other"); !errors.Is(err, biz.ErrDirectoryLocked) {
		t.Fatalf("set directory after a turn = %v", err)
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
	cwd := t.TempDir()
	busy := f.createIn(t, cwd)
	first := f.submit(t, busy, `{"text":"first"}`)
	f.wait(t, busy, f.subscribe(t, busy), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	id := f.createIn(t, cwd)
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
	sessions := agentrunimpl.NewSessions(&config.Config{Agents: config.Agents{MaxRunningTurns: config.DefaultMaxRunningTurns}}, f.storage, clk, ids, runtime, f.jobs, f.files, nil, logger)
	f.sessions = sessions
	f.service = newConversationServiceFacade(modagentconv.New(&modagentconv.Deps{
		Store: f.storage, Clock: clk, IDs: ids, Runtime: sessions,
		Stream: f.hub, Logger: logger, Paths: f.paths, Credentials: f.keys,
		Listener: fixtureEndpoint{}, Executable: "/test/daemon", Tools: conversationDelegationTools(),
	}))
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
	value, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: agent.ProviderScripted, Cwd: cwd})
	if err != nil {
		t.Fatal(err)
	}
	return value.ID
}

func (f *conversationFixture) submit(t *testing.T, id, body string) biz.SubmitResult {
	t.Helper()
	value, err := f.service.Submit(f.ctx, id, biz.SubmitInput{Item: body})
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
