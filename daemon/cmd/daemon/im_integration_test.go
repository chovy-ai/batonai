//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"log/slog"
	"net/http/httptest"
	"os"
	"testing"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl"
	imscripted "github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl/adapter/scripted"
	modim "github.com/chovy-ai/batonai/daemon/internal/modules/im"
	imcontract "github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

const imE2EScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"im-fixture"},
  "turns":[
    {"steps":[
      {"emit":"turn.started","turn_ref":"t-reply"},
      {"emit":"item.started","item":{"item_id":"r-1","kind":"assistant_text","text":""}},
      {"emit":"item.delta","item_id":"r-1","field":"text","text":"Hello from BatonAI agent!"},
      {"emit":"item.completed","item":{"item_id":"r-1","kind":"assistant_text","text":"Hello from BatonAI agent!"}},
      {"emit":"turn.completed","status":"completed"}
    ]},
    {"match":{"text_contains":"desktop only"},"steps":[
      {"emit":"turn.started","turn_ref":"t-desk"},
      {"emit":"item.completed","item":{"item_id":"r-desk","kind":"assistant_text","text":"DESKTOP_SECRET_OUTPUT"}},
      {"emit":"turn.completed","status":"completed"}
    ]},
    {"match":{"text_contains":"need approval"},"steps":[
      {"emit":"turn.started","turn_ref":"t-appr"},
      {"emit":"interaction.requested","interaction":{"id":"im-appr-1","kind":"approval","payload":{"tool":"Bash","command":"ls -la","reason":"List project files"}}},
      {"await_respond":"im-appr-1","approved":[{"emit":"item.completed","item":{"item_id":"r-appr","kind":"assistant_text","text":"Approved and executed!"}}]},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

type imE2EFixture struct {
	managed  *managedFixture
	scripted *imscripted.Adapter
	imMgr    *imimpl.Manager
	imMod    *modim.Module
	jobs     *asyncjobqueueimpl.Service
	rpc      daemonv1connect.ImServiceClient
	agentID  string
	cwd      string
}

func newIME2EFixture(t *testing.T) *imE2EFixture {
	t.Helper()
	managed := newManagedFixture(t, imE2EScenario)
	ctx := managed.conversation.ctx
	logger := slog.New(slog.DiscardHandler)
	clk := clock.System{}

	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatalf("create credential data dir: %v", err)
	}
	creds := credentialimpl.New(paths)
	if err := creds.Starting(ctx); err != nil {
		t.Fatalf("start credential service: %v", err)
	}

	jobs := asyncjobqueueimpl.New(logger)
	if err := jobs.Starting(ctx); err != nil {
		t.Fatalf("start asyncjobqueue: %v", err)
	}
	t.Cleanup(func() {
		if err := jobs.Stopping(context.Background(), nil); err != nil {
			t.Errorf("stop asyncjobqueue: %v", err)
		}
	})

	scriptedAdapter := imscripted.New(clk)
	imMgr := imimpl.New(imimpl.Adapters{
		im.PlatformScripted: scriptedAdapter,
	}, clk, logger)

	imMod := modim.New(&modim.Deps{
		Store:         managed.conversation.storage,
		Clock:         clk,
		IDs:           idgen.UUIDv7{},
		Sealer:        creds,
		Runtime:       imMgr,
		Jobs:          jobs,
		Files:         managed.conversation.files,
		Stream:        managed.conversation.hub,
		AgentDefs:     managed.mod.Definitions,
		AgentSessions: managed.mod.Sessions,
		Logger:        logger,
	})

	runCtx, cancelRun := context.WithCancel(ctx)
	runDone := make(chan error, 1)
	go func() {
		runDone <- imMgr.Running(runCtx)
	}()
	t.Cleanup(func() {
		cancelRun()
		if err := imMgr.Stopping(context.Background(), nil); err != nil {
			t.Errorf("stop im manager: %v", err)
		}
		if err := <-runDone; err != nil {
			t.Errorf("im manager running: %v", err)
		}
	})

	if starter, ok := imMod.Unit.Service.(lifecycle.Starter); ok {
		if err := starter.Starting(ctx); err != nil {
			t.Fatalf("start im module unit: %v", err)
		}
	}

	_, handler := imMod.ConnectRoutes[0]()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	rpc := daemonv1connect.NewImServiceClient(srv.Client(), srv.URL)

	return &imE2EFixture{
		managed:  managed,
		scripted: scriptedAdapter,
		imMgr:    imMgr,
		imMod:    imMod,
		jobs:     jobs,
		rpc:      rpc,
		agentID:  managed.key.AgentID,
		cwd:      t.TempDir(),
	}
}

// The existing transport and stored bot schema remain available while the public IM workflow is disabled.
func TestDevBuildIMUnavailableListPlatforms(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.ListPlatforms(ctx, connect.NewRequest(&v1.ListPlatformsRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableBeginBotRegistration(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.BeginBotRegistration(ctx, connect.NewRequest(&v1.BeginBotRegistrationRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableGetBotRegistration(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.GetBotRegistration(ctx, connect.NewRequest(&v1.GetBotRegistrationRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableCancelBotRegistration(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.CancelBotRegistration(ctx, connect.NewRequest(&v1.CancelBotRegistrationRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableListBots(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.ListBots(ctx, connect.NewRequest(&v1.ListBotsRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableGetBot(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.GetBot(ctx, connect.NewRequest(&v1.GetBotRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableCreateBot(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.CreateBot(ctx, connect.NewRequest(&v1.CreateBotRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableUpdateBot(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.UpdateBot(ctx, connect.NewRequest(&v1.UpdateBotRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableDeleteBot(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.DeleteBot(ctx, connect.NewRequest(&v1.DeleteBotRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableSetBotEnabled(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.SetBotEnabled(ctx, connect.NewRequest(&v1.SetBotEnabledRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableTestBot(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.TestBot(ctx, connect.NewRequest(&v1.TestBotRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableListBindings(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.ListBindings(ctx, connect.NewRequest(&v1.ListBindingsRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}

func TestDevBuildIMUnavailableResetBinding(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx
	out, err := f.rpc.ResetBinding(ctx, connect.NewRequest(&v1.ResetBindingRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if out.Msg.GetCode() != int32(imcontract.ErrUnavailable.Code()) {
		t.Fatalf("code=%d, want unavailable", out.Msg.GetCode())
	}
	sends, edits, reactions := f.scripted.Snapshot()
	if len(sends)+len(edits)+len(reactions) != 0 {
		t.Fatal("disabled IM performed outbound work")
	}
}
