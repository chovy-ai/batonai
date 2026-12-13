package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"go.uber.org/mock/gomock"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentruntest"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler/schedulerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	moddelegation "github.com/chovy-ai/batonai/daemon/internal/modules/delegation"
	delcontract "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	modprovider "github.com/chovy-ai/batonai/daemon/internal/modules/provider"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

type delSend struct {
	handle    string
	sessionID string
	text      string
	launch    *agentrun.Launch
}

type delHarness struct {
	storage    *storeimpl.Store
	keys       *credentialimpl.Service
	conv       *modagentconv.Module
	agents     *modagent.Module
	delegation *moddelegation.Module

	mu             sync.Mutex
	sinks          map[string]agentrun.Sink
	handleBySess   map[string]string
	sessionByHdl   map[string]string
	sends          chan delSend
	responses      chan string
	events         chan struct{}
	handleSequence int
	itemSequence   int
}

func newDelHarness(t *testing.T) *delHarness {
	t.Helper()
	ctx := t.Context()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	clk, ids := clock.System{}, idgen.UUIDv7{}
	storage, cleanup := storeimpl.New(paths, clk, logger)
	t.Cleanup(cleanup)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	files := filestoreimpl.New(paths, storage, clk, ids, logger)
	hub := streamimpl.New(clk, logger)
	t.Cleanup(hub.Close)
	jobs := asyncjobqueueimpl.New(logger)
	if err := jobs.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		stopCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if err := jobs.Stopping(stopCtx, nil); err != nil {
			t.Error(err)
		}
	})
	sched := schedulerimpl.New(clk, logger)
	keys := credentialimpl.New(paths)
	if err := keys.Starting(ctx); err != nil {
		t.Fatal(err)
	}

	h := &delHarness{
		storage:      storage,
		keys:         keys,
		sinks:        map[string]agentrun.Sink{},
		handleBySess: map[string]string{},
		sessionByHdl: map[string]string{},
		sends:        make(chan delSend, 64),
		responses:    make(chan string, 32),
		events:       make(chan struct{}, 128),
	}

	runtime := h.newMockRuntime(t)

	h.conv = modagentconv.New(&modagentconv.Deps{
		Store: storage, Clock: clk, IDs: ids, Agents: runtime, Files: files,
		Stream: hub, Jobs: jobs, Scheduler: sched, Credentials: keys,
		Listener: agentTestEndpoint{}, Executable: "/test/daemon", Paths: paths,
		Providers: []convcontract.Provider{convcontract.ProviderCodex}, MaxRunningTurns: 16, Logger: logger,
	})
	h.conv.Sessions.ObserveEvents(func(_ context.Context, _ string, _ []convcontract.Event) {
		select {
		case h.events <- struct{}{}:
		default:
		}
	})
	h.agents = modagent.New(&modagent.Deps{
		Store: storage, Clock: clk, IDs: ids, Files: files, Runtime: runtime,
		Paths: paths, Conversations: h.conv.Sessions, Logger: logger,
	})
	providers := modprovider.New(modprovider.Deps{Runtime: runtime})
	h.delegation = moddelegation.New(&moddelegation.Deps{
		Store: storage, Clock: clk, IDs: ids, Paths: paths,
		Conversations: h.conv.Conversations, Queue: h.conv.Queue, Sessions: h.conv.Sessions,
		Agents: h.agents.Definitions, Providers: providers.Service,
		Jobs: jobs, Stream: hub, Logger: logger,
	})
	return h
}

func (h *delHarness) newMockRuntime(t *testing.T) *agentruntest.MockService {
	t.Helper()
	runtime := agentruntest.NewMockService(gomock.NewController(t))
	runtime.EXPECT().ValidateLaunch(gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().SetPermissionMode(gomock.Any(), gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().GenerateTitle(gomock.Any(), gomock.Any(), gomock.Any(), gomock.Any()).Return("", nil).AnyTimes()
	runtime.EXPECT().Close(gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().Interrupt(gomock.Any(), gomock.Any()).DoAndReturn(func(ctx context.Context, handle string) error {
		h.mu.Lock()
		sink := h.sinks[handle]
		h.mu.Unlock()
		if sink != nil {
			return sink.OnEvent(context.WithoutCancel(ctx), &agentrun.Event{
				Type:       agentrun.EventTurnCompleted,
				TurnStatus: agentrun.TurnInterrupted,
			})
		}
		return nil
	}).AnyTimes()
	runtime.EXPECT().Respond(gomock.Any(), gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, _ string, interactionID string, resp agentrun.Response) error {
		h.responses <- fmt.Sprintf("%s:%s", interactionID, resp.Status)
		return nil
	}).AnyTimes()
	runtime.EXPECT().Probe(gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, p agentrun.Provider) (agentrun.Runtime, error) {
		return agentrun.Runtime{Available: p == agentrun.ProviderCodex}, nil
	}).AnyTimes()
	runtime.EXPECT().Models(gomock.Any(), agentrun.ProviderCodex).Return([]agentrun.Model{{
		ID:                     "gpt-5-codex",
		Name:                   "GPT-5 Codex",
		Default:                true,
		DefaultReasoningEffort: "medium",
		ReasoningEfforts:       []agentrun.ReasoningEffort{{ID: "low"}, {ID: "medium"}, {ID: "high"}},
	}}, nil).AnyTimes()
	runtime.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, spec *agentrun.Spec, sink agentrun.Sink) (string, error) {
		h.mu.Lock()
		h.handleSequence++
		handle := fmt.Sprintf("del-hdl-%d", h.handleSequence)
		h.sinks[handle] = sink
		h.bindHandleSessionLocked(handle, spec.Launch)
		h.mu.Unlock()
		return handle, nil
	}).AnyTimes()
	runtime.EXPECT().Send(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, handle string, in *agentrun.Input) error {
		h.mu.Lock()
		if h.sessionByHdl[handle] == "" {
			h.bindHandleSessionLocked(handle, in.Launch)
		}
		sid := h.sessionByHdl[handle]
		h.mu.Unlock()
		h.sends <- delSend{handle: handle, sessionID: sid, text: in.Text, launch: in.Launch}
		return nil
	}).AnyTimes()
	return runtime
}

func (h *delHarness) bindHandleSessionLocked(handle string, launch *agentrun.Launch) {
	if launch == nil {
		return
	}
	for _, srv := range launch.MCPServers {
		if sid := srv.Env[convcontract.ToolEnvSession]; sid != "" {
			h.handleBySess[sid] = handle
			h.sessionByHdl[handle] = sid
			return
		}
	}
}

func (h *delHarness) isSessionIdle(ctx context.Context, sessionID string) bool {
	s, err := h.conv.Sessions.Get(ctx, sessionID)
	return err == nil && s.RunningTurnID == ""
}

func (h *delHarness) hasPendingInteraction(ctx context.Context, sessionID string) bool {
	items, err := h.conv.Sessions.ListInteractions(ctx, sessionID, true)
	return err == nil && len(items) == 1
}

func (h *delHarness) caller(sessionID string) delcontract.Caller {
	return delcontract.Caller{SessionID: sessionID, Token: h.keys.Sign(convcontract.TokenSubject(sessionID))}
}

func (h *delHarness) waitSendFor(t *testing.T, match func(delSend) bool) delSend {
	t.Helper()
	timer := time.NewTimer(5 * time.Second)
	defer timer.Stop()
	var skipped []delSend
	defer func() {
		for _, s := range skipped {
			h.sends <- s
		}
	}()
	for {
		select {
		case s := <-h.sends:
			if match(s) {
				return s
			}
			skipped = append(skipped, s)
		case <-timer.C:
			t.Fatal("timed out waiting for expected provider Send")
			return delSend{}
		}
	}
}

func (h *delHarness) emitComplete(ctx context.Context, t *testing.T, handle, text string) {
	t.Helper()
	h.mu.Lock()
	sink := h.sinks[handle]
	h.mu.Unlock()
	if sink == nil {
		t.Fatalf("missing sink for %q", handle)
	}
	if text != "" {
		h.mu.Lock()
		h.itemSequence++
		itemID := fmt.Sprintf("reply-%d", h.itemSequence)
		h.mu.Unlock()
		if err := sink.OnEvent(ctx, &agentrun.Event{
			Type: agentrun.EventItemCompleted,
			Item: &agentrun.Item{ID: itemID, Kind: agentrun.ItemAssistantText, Status: agentrun.ItemCompleted, Text: &text},
		}); err != nil {
			t.Fatal(err)
		}
	}
	if err := sink.OnEvent(ctx, &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted}); err != nil {
		t.Fatal(err)
	}
}

func (h *delHarness) emitInteraction(ctx context.Context, t *testing.T, handle string, interaction *agentrun.Interaction) {
	t.Helper()
	h.mu.Lock()
	sink := h.sinks[handle]
	h.mu.Unlock()
	if sink == nil {
		t.Fatalf("missing sink for %q", handle)
	}
	if err := sink.OnEvent(ctx, &agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: interaction}); err != nil {
		t.Fatal(err)
	}
}

func (h *delHarness) waitCondition(t *testing.T, desc string, check func() bool) {
	t.Helper()
	timer := time.NewTimer(5 * time.Second)
	defer timer.Stop()
	ticker := time.NewTicker(15 * time.Millisecond)
	defer ticker.Stop()
	for {
		if check() {
			return
		}
		select {
		case <-h.events:
		case <-ticker.C:
		case <-timer.C:
			t.Fatalf("timed out waiting for %s", desc)
		}
	}
}

func TestDelegationValidationDepthAndTwoLevelWake(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	h := newDelHarness(t)

	worker, err := h.agents.Definitions.CreateAgent(ctx, &agentcontract.Input{Name: new("Preset"), Provider: new("codex")})
	if err != nil {
		t.Fatal(err)
	}
	mainConv, err := h.conv.Conversations.CreateConversation(ctx, &convcontract.CreateInput{
		Provider: convcontract.ProviderCodex, First: new(`{"text":"Start main"}`),
	})
	if err != nil {
		t.Fatal(err)
	}
	mainID := mainConv.Conversation.ID
	mainSend := h.waitSendFor(t, func(s delSend) bool { return s.sessionID == mainID })
	if !hasMCPServer(mainSend.launch, delcontract.ServerName) {
		t.Fatal("depth 0 missing batonai_delegation MCP server")
	}

	// Parameter validation: preset with model/effort -> 100002; router -> 214004; bad cwd -> 100002.
	if _, err := h.delegation.Service.Create(ctx, h.caller(mainID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetAgent, ID: worker.ID},
		Title:  "Bad", Task: "Do", Model: "gpt-5-codex",
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("preset with model = %v, want 100002", err)
	}
	if _, err := h.delegation.Service.Create(ctx, h.caller(mainID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetAgent, ID: agentcontract.RouterID},
		Title:  "Bad", Task: "Do",
	}); !errors.Is(err, delcontract.ErrTargetUnavailable) {
		t.Fatalf("router target = %v, want 214004", err)
	}
	if _, err := h.delegation.Service.Create(ctx, h.caller(mainID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetProvider, ID: "codex"},
		Title:  "Bad", Task: "Do", Cwd: "relative/dir",
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("relative cwd = %v, want 100002", err)
	}

	// Depth 0 creates depth 1 with explicit cwd, model, and effort.
	workDir := t.TempDir()
	d1, err := h.delegation.Service.Create(ctx, h.caller(mainID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetProvider, ID: "codex"},
		Title:  "Depth 1", Task: "Delegate leaf", Model: "gpt-5-codex", ReasoningEffort: "high", Cwd: workDir,
	})
	if err != nil || d1.Depth != 1 || d1.RootSessionID != mainID {
		t.Fatalf("create depth 1 = %+v, %v", d1, err)
	}
	d1Send := h.waitSendFor(t, func(s delSend) bool { return s.sessionID == d1.TaskID })
	if !hasMCPServer(d1Send.launch, delcontract.ServerName) {
		t.Fatal("depth 1 missing batonai_delegation MCP server")
	}

	// Depth 1 creates depth 2 (inherits workDir).
	d2, err := h.delegation.Service.Create(ctx, h.caller(d1.TaskID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetAgent, ID: worker.ID},
		Title:  "Depth 2", Task: "Do leaf work",
	})
	if err != nil || d2.Depth != 2 || d2.RootSessionID != mainID {
		t.Fatalf("create depth 2 = %+v, %v", d2, err)
	}
	d2Send := h.waitSendFor(t, func(s delSend) bool { return s.text == "Do leaf work" })
	if hasMCPServer(d2Send.launch, delcontract.ServerName) {
		t.Fatal("depth 2 must not receive batonai_delegation MCP server")
	}

	// Depth 2 cannot delegate (214002); depth 0 cannot read depth 2 directly (214001).
	if _, err := h.delegation.Service.Create(ctx, h.caller(d2.TaskID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetProvider, ID: "codex"},
		Title:  "Depth 3", Task: "Forbidden",
	}); !errors.Is(err, delcontract.ErrCallerInvalid) {
		t.Fatalf("depth 2 create = %v, want 214002", err)
	}
	if _, err := h.delegation.Service.Read(ctx, h.caller(mainID), delcontract.ReadInput{TaskID: d2.TaskID}); !errors.Is(err, delcontract.ErrTaskNotFound) {
		t.Fatalf("depth 0 reading depth 2 = %v, want 214001", err)
	}

	// Two-level wake: depth 0 finishes -> depth 1 finishes -> depth 2 finishes -> depth 1 wakes (woken round) -> depth 1 finishes -> depth 0 wakes!
	h.emitComplete(ctx, t, mainSend.handle, "Main dispatched")
	h.emitComplete(ctx, t, d1Send.handle, "Depth 1 dispatched leaf")
	h.waitCondition(t, "depth 0 and depth 1 idle", func() bool {
		return h.isSessionIdle(ctx, mainID) && h.isSessionIdle(ctx, d1.TaskID)
	})
	// Depth 0 received depth 1's first assigned report; complete that wake turn so depth 0 is idle for the woken report.
	d0Wake1 := h.waitSendFor(t, func(s delSend) bool {
		return s.sessionID == mainID && strings.Contains(s.text, "Depth 1 dispatched leaf")
	})
	h.emitComplete(ctx, t, d0Wake1.handle, "Main noted")
	h.waitCondition(t, "depth 0 idle after wake 1", func() bool {
		return h.isSessionIdle(ctx, mainID)
	})

	// Now depth 2 completes -> wakes depth 1 (creating a woken round).
	h.emitComplete(ctx, t, d2Send.handle, "Leaf result ready")
	d1Woken := h.waitSendFor(t, func(s delSend) bool { return s.sessionID == d1.TaskID && strings.Contains(s.text, "Leaf result ready") })
	h.emitComplete(ctx, t, d1Woken.handle, "Synthesized leaf result")

	// Depth 1's woken round completion wakes depth 0 with woken variant!
	d0Wake2 := h.waitSendFor(t, func(s delSend) bool {
		return s.sessionID == mainID && strings.Contains(s.text, "Synthesized leaf result") && strings.Contains(s.text, "子任务处理了它的下级返回的结果")
	})
	h.emitComplete(ctx, t, d0Wake2.handle, "All done")
}

func TestDelegationQuestionHandoverGrantsAndCascadeDelete(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	h := newDelHarness(t)

	mainConv, err := h.conv.Conversations.CreateConversation(ctx, &convcontract.CreateInput{
		Provider: convcontract.ProviderCodex, First: new(`{"text":"Coordinate"}`),
	})
	if err != nil {
		t.Fatal(err)
	}
	mainID := mainConv.Conversation.ID
	mainSend := h.waitSendFor(t, func(s delSend) bool { return s.sessionID == mainID })

	// Create depth 1 and depth 2.
	d1, err := h.delegation.Service.Create(ctx, h.caller(mainID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetProvider, ID: "codex"}, Title: "Mid", Task: "Start mid",
	})
	if err != nil {
		t.Fatal(err)
	}
	d1Send := h.waitSendFor(t, func(s delSend) bool { return s.sessionID == d1.TaskID })

	d2, err := h.delegation.Service.Create(ctx, h.caller(d1.TaskID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetProvider, ID: "codex"}, Title: "Leaf", Task: "Start leaf",
	})
	if err != nil {
		t.Fatal(err)
	}
	d2Send := h.waitSendFor(t, func(s delSend) bool { return s.text == "Start leaf" })

	// Make both depth 1 and depth 0 idle so depth 2's question routes up depth 1 -> depth 0 -> user!
	h.emitComplete(ctx, t, mainSend.handle, "Main waiting")
	h.emitComplete(ctx, t, d1Send.handle, "Mid waiting")
	d0Wake := h.waitSendFor(t, func(s delSend) bool { return s.sessionID == mainID && strings.Contains(s.text, "Mid waiting") })
	h.emitComplete(ctx, t, d0Wake.handle, "Main idle")
	h.waitCondition(t, "both ancestors idle", func() bool {
		return h.isSessionIdle(ctx, mainID) && h.isSessionIdle(ctx, d1.TaskID)
	})

	d1Question, d0Question := h.assertDoubleHandover(ctx, t, mainID, d1.TaskID, d2.TaskID, d2Send.handle)
	h.assertTreeGrantsAndDelete(ctx, t, mainID, d1.TaskID, d2.TaskID, d1Question.handle, d0Question.handle, d2Send.handle)
}

func (h *delHarness) assertDoubleHandover(ctx context.Context, t *testing.T, mainID, d1ID, d2ID, d2Handle string) (d1Question, d0Question delSend) {
	t.Helper()
	h.emitInteraction(ctx, t, d2Handle, &agentrun.Interaction{
		ID: "q-leaf", Kind: agentrun.InteractionQuestion,
		Questions: []agentrun.Question{{ID: "q1", Text: "Use v2?"}},
	})
	d1Question = h.waitSendFor(t, func(s delSend) bool { return s.sessionID == d1ID && strings.Contains(s.text, "q-leaf") })

	applied, err := h.delegation.Service.Answer(ctx, h.caller(d1ID), delcontract.AnswerInput{
		TaskID: d2ID, InteractionID: "q-leaf", Handover: true, Note: "Need main decision",
	})
	if err != nil || !applied {
		t.Fatalf("depth 1 handover = %v, %v", applied, err)
	}
	d0Question = h.waitSendFor(t, func(s delSend) bool {
		return s.sessionID == mainID && strings.Contains(s.text, "q-leaf") && strings.Contains(s.text, "Need main decision")
	})

	applied, err = h.delegation.Service.Answer(ctx, h.caller(mainID), delcontract.AnswerInput{
		TaskID: d2ID, InteractionID: "q-leaf", Handover: true, Note: "Please confirm",
	})
	if err != nil || !applied {
		t.Fatalf("depth 0 handover = %v, %v", applied, err)
	}
	tasks, err := h.delegation.Service.GetTasks(ctx, []string{d2ID})
	if err != nil || len(tasks) != 1 || tasks[0].Status != delcontract.WaitingAnswer || tasks[0].Question == nil ||
		tasks[0].Question.Route != delcontract.RouteUser || !strings.Contains(tasks[0].Question.Note, "Please confirm") {
		t.Fatalf("after double handover task = %+v, %v", tasks, err)
	}
	if err := h.delegation.Service.AnswerQuestion(ctx, d2ID, "q-leaf", `{"answers":{"q1":["yes"]}}`); err != nil {
		t.Fatal(err)
	}
	return d1Question, d0Question
}

func (h *delHarness) assertTreeGrantsAndDelete(ctx context.Context, t *testing.T, mainID, d1ID, d2ID, d1Handle, d0Handle, d2Handle string) {
	t.Helper()
	h.emitInteraction(ctx, t, d1Handle, &agentrun.Interaction{
		ID: "app-1", Kind: agentrun.InteractionApproval,
		Approval: &agentrun.Approval{Tool: "Bash", Command: "go test ./..."},
	})
	h.emitInteraction(ctx, t, d2Handle, &agentrun.Interaction{
		ID: "app-2", Kind: agentrun.InteractionApproval,
		Approval: &agentrun.Approval{Tool: "Bash", Command: "go test ./pkg"},
	})
	h.waitCondition(t, "both approvals pending", func() bool {
		return h.hasPendingInteraction(ctx, d1ID) && h.hasPendingInteraction(ctx, d2ID)
	})
	if err := h.delegation.Service.AnswerApproval(ctx, d1ID, "app-1", "approved", "parent_session"); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("retired parent_session scope = %v, want 100002", err)
	}
	if err := h.delegation.Service.AnswerApproval(ctx, d1ID, "app-1", "approved", delcontract.ScopeRootSession); err != nil {
		t.Fatal(err)
	}
	uses, err := h.delegation.Service.ListGrantUses(ctx, d2ID)
	if err != nil || len(uses) != 1 || uses[0].InteractionID != "app-2" || uses[0].Pattern != "go test" {
		t.Fatalf("depth 2 auto-approved grant uses = %+v, %v", uses, err)
	}
	h.emitComplete(ctx, t, d1Handle, "Handed over")
	h.emitComplete(ctx, t, d0Handle, "Handed to user")

	summaries, err := h.delegation.Service.ListSummaries(ctx)
	if err != nil || len(summaries) != 1 || summaries[0].Parent.ID != mainID || summaries[0].Running == 0 {
		t.Fatalf("ListSummaries = %+v, %v", summaries, err)
	}
	if err := h.conv.Conversations.DeleteConversation(ctx, mainID); err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{"session", "delegation_round", "delegation_question", "delegation_grant", "delegation_grant_use"} {
		var count int
		if err := h.storage.DB(ctx).QueryRowContext(ctx, "SELECT count(*) FROM "+table).Scan(&count); err != nil || count != 0 {
			t.Fatalf("table %s count after root delete = %d, %v", table, count, err)
		}
	}
}

func TestDelegationCancelAndCancelledDepth1Buffering(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	h := newDelHarness(t)

	mainConv, err := h.conv.Conversations.CreateConversation(ctx, &convcontract.CreateInput{
		Provider: convcontract.ProviderCodex, First: new(`{"text":"Start"}`),
	})
	if err != nil {
		t.Fatal(err)
	}
	mainID := mainConv.Conversation.ID
	mainSend := h.waitSendFor(t, func(s delSend) bool { return s.sessionID == mainID })

	d1, err := h.delegation.Service.Create(ctx, h.caller(mainID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetProvider, ID: "codex"}, Title: "Mid", Task: "Work mid",
	})
	if err != nil {
		t.Fatal(err)
	}
	_ = h.waitSendFor(t, func(s delSend) bool { return s.sessionID == d1.TaskID })

	d2, err := h.delegation.Service.Create(ctx, h.caller(d1.TaskID), &delcontract.CreateInput{
		Target: delcontract.Target{Kind: delcontract.TargetProvider, ID: "codex"}, Title: "Leaf", Task: "Work leaf",
	})
	if err != nil {
		t.Fatal(err)
	}
	d2Send := h.waitSendFor(t, func(s delSend) bool { return s.text == "Work leaf" })

	// Cancel depth 1 while depth 2 is still running.
	cancelled, err := h.delegation.Service.Cancel(ctx, h.caller(mainID), d1.TaskID)
	if err != nil || cancelled.Status != delcontract.Cancelled {
		t.Fatalf("Cancel = %+v, %v", cancelled, err)
	}
	h.waitCondition(t, "depth 1 idle after cancel", func() bool {
		return h.isSessionIdle(ctx, d1.TaskID)
	})

	// Depth 2 finishes while depth 1 is cancelled -> must NOT wake depth 1!
	h.emitComplete(ctx, t, d2Send.handle, "Buffered leaf output")
	h.waitCondition(t, "depth 2 idle", func() bool {
		return h.isSessionIdle(ctx, d2.TaskID)
	})
	select {
	case unexpected := <-h.sends:
		if unexpected.sessionID == d1.TaskID {
			t.Fatalf("cancelled depth 1 was woken unexpectedly: %+v", unexpected)
		}
		h.sends <- unexpected
	case <-time.After(120 * time.Millisecond):
	}

	// Next Send to depth 1 attaches depth 2's buffered output in Context!
	sent, err := h.delegation.Service.Send(ctx, h.caller(mainID), d1.TaskID, &delcontract.SendInput{Text: "Continue with new plan"})
	if err != nil || sent.Rounds != 2 {
		t.Fatalf("Send after cancel = %+v, %v", sent, err)
	}
	d1Resumed := h.waitSendFor(t, func(s delSend) bool {
		return s.sessionID == d1.TaskID && strings.Contains(s.text, "Continue with new plan")
	})
	if !strings.Contains(d1Resumed.text, "Buffered leaf output") {
		t.Fatalf("resumed depth 1 send missing buffered leaf output: %q", d1Resumed.text)
	}

	// Clean up open turns.
	h.emitComplete(ctx, t, d1Resumed.handle, "Finished")
	h.emitComplete(ctx, t, mainSend.handle, "Done")
}
