package codex

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"go.uber.org/mock/gomock"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processtest"
)

func TestCodexOpensThreadWithCurrentInstructions(t *testing.T) {
	t.Parallel()
	const previous = "End every reply with ALPHA."
	const current = "End every reply with BRAVO."
	known := codexRef{Thread: "source", InstructionsHash: codexInstructionsHash(previous)}.encode()
	legacy := codexRef{Thread: "source"}.encode()
	for _, tc := range []struct {
		name, ref, instructions, turnRef string
		fork, managed, inject, updated   bool
	}{
		{name: "start", instructions: previous, updated: true},
		{name: "changed", ref: known, instructions: current, inject: true, updated: true},
		{name: "unchanged", ref: known, instructions: previous},
		{name: "cleared", ref: known, inject: true, updated: true},
		{name: "legacy with instructions", ref: legacy, instructions: current, inject: true, updated: true},
		{name: "legacy with managed empty instructions", ref: legacy, managed: true, inject: true, updated: true},
		{name: "legacy ordinary thread", ref: legacy},
		{name: "fork with changed instructions", ref: known, instructions: current, fork: true, inject: true, updated: true},
		{name: "fork at latest with unchanged instructions", ref: known, instructions: previous, fork: true, updated: true},
		{name: "fork at a turn with unknown instructions", ref: known, instructions: previous, fork: true, turnRef: "turn", inject: true, updated: true},
		{name: "ordinary fork", ref: legacy, fork: true, turnRef: "turn", updated: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			testCodexOpen(t, tc.ref, tc.instructions, tc.turnRef, tc.managed, tc.fork, tc.inject, tc.updated)
		})
	}
}

func testCodexOpen(t *testing.T, ref, instructions, turnRef string, managed, fork, inject, updated bool) {
	t.Helper()
	ctx, a, cli := codexInstructionFixture(t)
	spec := &adapter.OpenSpec{}
	spec.NativeRef, spec.Instructions = ref, instructions
	method, thread := "thread/resume", "source"
	switch {
	case fork:
		method, thread = "thread/fork", "forked"
		spec.NativeRef = ""
		spec.Fork = &adapter.ForkSource{Ref: ref, TurnRef: turnRef}
	case ref == "":
		method, thread = "thread/start", "new"
	}
	if managed {
		spec.Launch = &agentrun.Launch{}
	}
	var events []agentrun.Event
	if _, err := a.Open(ctx, spec, func(ev *agentrun.Event) { events = append(events, *ev) }); err != nil {
		t.Fatal(err)
	}
	wantMethods := []string{"initialize", method}
	if inject {
		wantMethods = append(wantMethods, "thread/inject_items")
	}
	if !slices.Equal(cli.methods, wantMethods) {
		t.Fatalf("requests = %v, want %v", cli.methods, wantMethods)
	}
	configured := instructions != "" || managed || inject
	text, ok := cli.openParams["developerInstructions"]
	if ok != configured || (ok && text != instructions) {
		t.Fatalf("developerInstructions = %q, present = %v", text, ok)
	}
	if turnRef != "" && cli.openParams["lastTurnId"] != turnRef {
		t.Fatalf("fork boundary = %v", cli.openParams["lastTurnId"])
	}
	if inject {
		assertCodexInjection(t, cli.injectParams, thread, instructions)
	}
	if !updated {
		if len(events) != 0 {
			t.Fatalf("unchanged ref emitted %d events", len(events))
		}
		return
	}
	wantRef := codexRef{Thread: thread}
	if configured {
		wantRef.InstructionsHash = codexInstructionsHash(instructions)
	}
	if len(events) != 1 || events[0].Type != agentrun.EventSessionUpdated || events[0].NativeRef != wantRef.encode() {
		t.Fatalf("events = %+v, want one session.updated with %s", events, wantRef.encode())
	}
}

func assertCodexInjection(t *testing.T, params map[string]any, thread, instructions string) {
	t.Helper()
	wantText := "The agent instructions have changed. Earlier agent instructions no longer apply."
	if instructions != "" {
		wantText += " Follow these new agent instructions instead:\n\n" + instructions
	}
	want := map[string]any{
		"threadId": thread,
		"items": []any{map[string]any{
			"type": "message", "role": "developer",
			"content": []any{map[string]any{"type": "input_text", "text": wantText}},
		}},
	}
	if !reflect.DeepEqual(params, want) {
		t.Fatalf("inject params = %v, want %v", params, want)
	}
}

func TestCodexInjectionFailureDoesNotUpdateReference(t *testing.T) {
	t.Parallel()
	ctx, a, cli := codexInstructionFixture(t)
	cli.rejectInject = true
	spec := &adapter.OpenSpec{}
	spec.NativeRef, spec.Instructions = `{"t":"source"}`, "replacement"
	c, err := a.Open(ctx, spec, func(ev *agentrun.Event) { t.Errorf("unexpected event: %+v", ev) })
	var rpcErr *codexRPCError
	if c != nil || !errors.As(err, &rpcErr) || !strings.Contains(err.Error(), "update codex thread instructions") {
		t.Fatalf("open = %v, %v", c, err)
	}
}

func TestCodexRefRoundTrip(t *testing.T) {
	t.Parallel()
	for _, r := range []codexRef{
		{Thread: "legacy"},
		{Thread: "with-hash", InstructionsHash: codexInstructionsHash("instructions")},
		{Thread: "known-empty", InstructionsHash: codexInstructionsHash("")},
	} {
		got, err := decodeCodexRef(r.encode())
		if err != nil || got != r {
			t.Fatalf("round-trip = %+v, %v; want %+v", got, err, r)
		}
	}
	legacy, err := decodeCodexRef(`{"t":"legacy"}`)
	if err != nil || legacy != (codexRef{Thread: "legacy"}) {
		t.Fatalf("legacy ref = %+v, %v", legacy, err)
	}
}

// codexInstructionCLI handles the JSON-RPC handshake and captures requests at the stdio boundary.
type codexInstructionCLI struct {
	process.Sink
	ctx          context.Context
	stdout       *io.PipeWriter
	methods      []string
	openParams   map[string]any
	injectParams map[string]any
	rejectInject bool
}

func (f *codexInstructionCLI) Write(data []byte) (int, error) {
	var request struct {
		ID     json.RawMessage
		Method string
		Params map[string]any
	}
	if err := json.Unmarshal(data, &request); err != nil {
		return 0, err
	}
	if request.ID == nil {
		return len(data), nil
	}
	f.methods = append(f.methods, request.Method)
	response := map[string]any{"id": request.ID, "result": map[string]any{}}
	thread := ""
	switch request.Method {
	case "thread/start":
		thread = "new"
	case "thread/resume":
		thread = "source"
	case "thread/fork":
		thread = "forked"
	case "thread/inject_items":
		f.injectParams = request.Params
		if f.rejectInject {
			delete(response, "result")
			response["error"] = map[string]any{"code": -32601, "message": "method unavailable"}
		}
	}
	if thread != "" {
		f.openParams = request.Params
		response["result"] = map[string]any{"thread": map[string]string{"id": thread}}
	}
	if err := json.NewEncoder(f.stdout).Encode(response); err != nil {
		return 0, err
	}
	return len(data), nil
}

func (f *codexInstructionCLI) Close() error {
	return errors.Join(f.stdout.Close(), f.OnExit(f.ctx, "fixture", process.ExitStatus{}))
}

func codexInstructionFixture(t *testing.T) (context.Context, *Adapter, *codexInstructionCLI) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	t.Cleanup(cancel)
	stdout, writer := io.Pipe()
	cli := &codexInstructionCLI{stdout: writer, ctx: context.WithoutCancel(t.Context())}
	procs := processtest.NewMockManager(gomock.NewController(t))
	procs.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).
		DoAndReturn(func(_ context.Context, _ *process.Spec, sink process.Sink) (process.Handle, error) {
			cli.Sink = sink
			return process.Handle{ID: "fixture", Stdin: cli, Stdout: stdout, Stderr: io.NopCloser(strings.NewReader(""))}, nil
		})
	path, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	a := New(procs, clock.System{}, idgen.UUIDv7{}, config.AgentCLI{Path: path}, slog.New(slog.DiscardHandler))
	t.Cleanup(func() {
		stop, cancel := context.WithTimeout(context.WithoutCancel(t.Context()), time.Second)
		defer cancel()
		if err := a.Stop(stop); err != nil {
			t.Error(err)
		}
	})
	return ctx, a, cli
}
