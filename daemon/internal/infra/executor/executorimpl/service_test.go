package executorimpl

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/executor"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type fakeAgentRun struct {
	mu       sync.Mutex
	sinks    map[string]agentrun.Sink
	starts   int
	sends    int
	lastIn   *agentrun.Input
	steers   int
	responds int
	intrs    int
}

func newFakeAgentRun() *fakeAgentRun {
	return &fakeAgentRun{sinks: make(map[string]agentrun.Sink)}
}

func (f *fakeAgentRun) Models(context.Context, agentrun.Provider) ([]agentrun.Model, error) {
	return nil, nil
}

func (f *fakeAgentRun) Probe(context.Context, agentrun.Provider) (agentrun.Runtime, error) {
	return agentrun.Runtime{Available: true}, nil
}

func (f *fakeAgentRun) RuntimeSkills(context.Context, agentrun.Provider) ([]agentrun.RuntimeSkill, error) {
	return nil, nil
}

func (f *fakeAgentRun) RuntimeMCPServers(context.Context, agentrun.Provider) ([]agentrun.RuntimeMCPServer, error) {
	return nil, nil
}

func (f *fakeAgentRun) ValidateLaunch(agentrun.Provider, *agentrun.Launch) error { return nil }

func (f *fakeAgentRun) ReadUsage(context.Context, agentrun.Provider, agentrun.UsageScope, bool) (agentrun.AccountUsage, error) {
	return agentrun.AccountUsage{}, nil
}

func (f *fakeAgentRun) GenerateTitle(context.Context, agentrun.Provider, string, string) (string, error) {
	return "Title", nil
}

func (f *fakeAgentRun) Start(_ context.Context, _ *agentrun.Spec, sink agentrun.Sink) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.starts++
	handle := "handle-1"
	f.sinks[handle] = sink
	return handle, nil
}

func (f *fakeAgentRun) Send(_ context.Context, _ string, in *agentrun.Input) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.sends++
	cp := *in
	f.lastIn = &cp
	return nil
}

func (f *fakeAgentRun) Steer(context.Context, string, *agentrun.Input) error {
	f.mu.Lock()
	f.steers++
	f.mu.Unlock()
	return nil
}

func (f *fakeAgentRun) Respond(context.Context, string, string, agentrun.Response) error {
	f.mu.Lock()
	f.responds++
	f.mu.Unlock()
	return nil
}

func (f *fakeAgentRun) SetPermissionMode(context.Context, string, agentrun.PermissionMode) error {
	return nil
}

func (f *fakeAgentRun) Interrupt(context.Context, string) error {
	f.mu.Lock()
	f.intrs++
	f.mu.Unlock()
	return nil
}

func (f *fakeAgentRun) StopBackgroundTasks(context.Context, string, []string) error { return nil }
func (f *fakeAgentRun) Close(context.Context, string) error                         { return nil }

func (f *fakeAgentRun) emit(ctx context.Context, t *testing.T, handle string, ev *agentrun.Event) {
	t.Helper()
	f.mu.Lock()
	sink := f.sinks[handle]
	f.mu.Unlock()
	if sink != nil {
		if err := sink.OnEvent(ctx, ev); err != nil {
			t.Fatalf("OnEvent: %v", err)
		}
	}
}

func mustMarshal(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return string(b)
}

func TestExecutorIdempotencyAndBufferReplay(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	ar := newFakeAgentRun()
	svc, err := New(ar, nil, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler), Options{})
	if err != nil {
		t.Fatalf("New: %v", err)
	}

	res1, err := svc.Open(ctx, "nat-1", "conv-1", &agentrun.Spec{Provider: agentrun.ProviderClaude})
	if err != nil || res1.AlreadyOpen {
		t.Fatalf("Open 1: res=%+v err=%v", res1, err)
	}
	res2, err := svc.Open(ctx, "nat-1", "conv-1", &agentrun.Spec{Provider: agentrun.ProviderClaude})
	if err != nil || !res2.AlreadyOpen || ar.starts != 1 {
		t.Fatalf("Open 2 should deduplicate: res=%+v starts=%d err=%v", res2, ar.starts, err)
	}

	send1, err := svc.Send(ctx, "nat-1", "turn-1", &agentrun.Input{Text: "hello"})
	if err != nil || send1.Deduplicated || !ar.lastIn.Queued {
		t.Fatalf("Send 1: res=%+v lastIn=%+v err=%v", send1, ar.lastIn, err)
	}
	send2, err := svc.Send(ctx, "nat-1", "turn-1", &agentrun.Input{Text: "hello"})
	if err != nil || !send2.Deduplicated || ar.sends != 1 {
		t.Fatalf("Send 2 should deduplicate: res=%+v sends=%d err=%v", send2, ar.sends, err)
	}

	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventTurnStarted})
	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventItemStarted, Item: &agentrun.Item{ID: "item-1", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemInProgress}})
	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{ID: "img-1", Kind: agentrun.ItemImage, Status: agentrun.ItemCompleted}})
	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted})

	b1, err := svc.NextBatch(ctx)
	if err != nil {
		t.Fatalf("NextBatch: %v", err)
	}
	if len(b1.Sessions) != 1 || b1.Sessions[0].FirstSeq != 1 || len(b1.Sessions[0].Events) != 3 {
		t.Fatalf("unexpected batch: %+v", b1)
	}
	if snap := svc.GetStatus(ctx); snap.UnackedEvents != 3 || snap.RunningTurns != 0 {
		t.Fatalf("status = %+v, want unacked=3 running=0", snap)
	}

	svc.AckEvents(true, []executor.SessionCursor{{ConversationID: "conv-1", AckedSeq: 1}})
	b2, err := svc.NextBatch(ctx)
	if err != nil {
		t.Fatalf("NextBatch replay: %v", err)
	}
	if len(b2.Sessions) != 1 || b2.Sessions[0].FirstSeq != 2 || len(b2.Sessions[0].Events) != 2 {
		t.Fatalf("unexpected replay batch: %+v", b2)
	}

	svc.AckEvents(false, []executor.SessionCursor{{ConversationID: "conv-1", AckedSeq: 3}})
	if snap := svc.GetStatus(ctx); snap.UnackedEvents != 0 || len(snap.HeldSessions) != 0 {
		t.Fatalf("after full ack status = %+v", snap)
	}
}

func TestBufferPreservesSeqAcrossTurnsAfterFullAck(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	ar := newFakeAgentRun()
	svc, err := New(ar, nil, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler), Options{})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	if _, err := svc.Open(ctx, "nat-1", "conv-1", &agentrun.Spec{Provider: agentrun.ProviderAntigravity}); err != nil {
		t.Fatalf("Open: %v", err)
	}
	if _, err := svc.Send(ctx, "nat-1", "turn-1", &agentrun.Input{Text: "first"}); err != nil {
		t.Fatalf("Send turn-1: %v", err)
	}
	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventTurnStarted})
	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted})
	b1, err := svc.NextBatch(ctx)
	if err != nil || len(b1.Sessions) != 1 || b1.Sessions[0].FirstSeq != 1 || len(b1.Sessions[0].Events) != 2 {
		t.Fatalf("turn-1 batch = %+v, err = %v", b1, err)
	}
	svc.AckEvents(false, []executor.SessionCursor{{ConversationID: "conv-1", AckedSeq: 2}})

	// Turn 2 after full ack must continue report_seq monotonically from 3, not reset to 1.
	if _, err := svc.Send(ctx, "nat-1", "turn-2", &agentrun.Input{Text: "second"}); err != nil {
		t.Fatalf("Send turn-2: %v", err)
	}
	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventTurnStarted})
	ar.emit(ctx, t, "handle-1", &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted})
	b2, err := svc.NextBatch(ctx)
	if err != nil {
		t.Fatalf("NextBatch turn-2: %v", err)
	}
	if len(b2.Sessions) != 1 || b2.Sessions[0].FirstSeq != 3 || len(b2.Sessions[0].Events) != 2 {
		t.Fatalf("turn-2 batch = %+v, want FirstSeq=3 len=2", b2)
	}
}

func TestBufferSoftCapCoalescesProgressKeepsDurable(t *testing.T) {
	t.Parallel()
	buf := newEventBuffer("inst-1", 512, 256, 256*1024)
	itemStart := &agentrun.Item{ID: "i1", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemInProgress}
	buf.Push("c1", executor.ExecutionEvent{
		NativeSessionID: "n1", TurnID: "t1", Type: string(agentrun.EventItemStarted),
		PayloadJSON: mustMarshal(t, executor.EventPayload{Item: itemStart}),
	}, &agentrun.Event{Type: agentrun.EventItemStarted, Item: itemStart})

	for i := range 20 {
		if i%2 == 0 {
			d := &agentrun.Delta{ID: "i1", Field: agentrun.DeltaText, Text: strings.Repeat("a", 40)}
			buf.Push("c1", executor.ExecutionEvent{
				NativeSessionID: "n1", TurnID: "t1", Type: string(agentrun.EventItemDelta),
				PayloadJSON: mustMarshal(t, executor.EventPayload{Delta: d}),
			}, &agentrun.Event{Type: agentrun.EventItemDelta, Delta: d})
		} else {
			u := &agentrun.Item{ID: "i1", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemInProgress}
			buf.Push("c1", executor.ExecutionEvent{
				NativeSessionID: "n1", TurnID: "t1", Type: string(agentrun.EventItemUpdated),
				PayloadJSON: mustMarshal(t, executor.EventPayload{Item: u}),
			}, &agentrun.Event{Type: agentrun.EventItemUpdated, Item: u})
		}
	}

	buf.Push("c1", executor.ExecutionEvent{
		NativeSessionID: "n1", TurnID: "t1", Type: string(agentrun.EventTurnCompleted),
		PayloadJSON: mustMarshal(t, executor.EventPayload{TurnStatus: agentrun.TurnCompleted}),
	}, &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted})

	ctx, cancel := context.WithTimeout(t.Context(), time.Second)
	defer cancel()
	batch, err := buf.NextBatch(ctx)
	if err != nil {
		t.Fatalf("NextBatch: %v", err)
	}
	evs := batch.Sessions[0].Events
	if len(evs) != 3 {
		t.Fatalf("expected 3 events after soft-cap compaction, got %d: %+v", len(evs), evs)
	}
	if evs[0].Type != string(agentrun.EventItemStarted) || evs[1].Type != string(agentrun.EventItemUpdated) || evs[2].Type != string(agentrun.EventTurnCompleted) {
		t.Fatalf("unexpected types: %s, %s, %s", evs[0].Type, evs[1].Type, evs[2].Type)
	}
	var payload executor.EventPayload
	if err := json.Unmarshal([]byte(evs[1].PayloadJSON), &payload); err != nil {
		t.Fatalf("unmarshal compacted item: %v", err)
	}
	if payload.Item == nil || payload.Item.Text == nil || len(*payload.Item.Text) != 400 {
		t.Fatalf("compacted text len = %v, want 400", payload.Item)
	}
}
