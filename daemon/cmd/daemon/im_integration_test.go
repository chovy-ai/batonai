//go:build dev

package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl"
	imscripted "github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl/adapter/scripted"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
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

func waitUntilBool(timeout time.Duration, cond func() bool) bool {
	if cond() {
		return true
	}
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	ticker := time.NewTicker(15 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-timer.C:
			return cond()
		case <-ticker.C:
			if cond() {
				return true
			}
		}
	}
}

func imWaitUntil(t *testing.T, timeout time.Duration, desc string, cond func() bool) {
	t.Helper()
	if !waitUntilBool(timeout, cond) {
		t.Fatalf("timed out waiting for %s", desc)
	}
}

func TestDevBuildIMEndToEndManualMessagingAndApprovals(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx

	bot := createAndConnectScriptedBot(ctx, t, f)
	verifyDMWithMediaAndDesktopIsolation(ctx, t, f, bot.GetBotId())
	verifyApprovalAndCrossChatGuard(ctx, t, f, bot.GetBotId())
	verifyGroupTopicIsolation(ctx, t, f, bot.GetBotId())
}

func createAndConnectScriptedBot(ctx context.Context, t *testing.T, f *imE2EFixture) *v1.ImBot {
	t.Helper()
	platResp, err := f.rpc.ListPlatforms(ctx, connect.NewRequest(&v1.ListPlatformsRequest{}))
	if err != nil || platResp.Msg.GetCode() != 0 || len(platResp.Msg.GetData().GetPlatforms()) != 1 {
		t.Fatalf("ListPlatforms failed: resp=%+v err=%v", platResp, err)
	}

	createResp, err := f.rpc.CreateBot(ctx, connect.NewRequest(&v1.CreateBotRequest{
		Platform:         "scripted",
		Name:             "E2E Bot",
		AgentId:          f.agentID,
		DefaultCwd:       f.cwd,
		GroupTriggerMode: "mention_only",
		Enabled:          true,
		Credentials: &v1.ImCredentialsInput{
			AppId:     "app_e2e_1",
			AppSecret: "very_secret_token_9999",
			Region:    "feishu",
		},
	}))
	if err != nil || createResp.Msg.GetCode() != 0 {
		t.Fatalf("CreateBot failed: resp=%+v err=%v", createResp, err)
	}
	bot := createResp.Msg.GetData().GetBot()
	if strings.Contains(bot.GetCredentialsSummary().GetAppSecretMasked(), "very_secret_token_9999") {
		t.Fatalf("plaintext secret leaked over Connect RPC: %q", bot.GetCredentialsSummary().GetAppSecretMasked())
	}

	newName := "E2E Bot Renamed"
	updResp, err := f.rpc.UpdateBot(ctx, connect.NewRequest(&v1.UpdateBotRequest{
		BotId: bot.GetBotId(),
		Name:  &newName,
		Credentials: &v1.ImCredentialsInput{
			Region: "lark",
		},
	}))
	if err != nil || updResp.Msg.GetCode() != 0 || updResp.Msg.GetData().GetBot().GetName() != newName {
		t.Fatalf("UpdateBot failed: resp=%+v err=%v", updResp, err)
	}

	imWaitUntil(t, 5*time.Second, "scripted bot connected", func() bool {
		got, getErr := f.rpc.GetBot(ctx, connect.NewRequest(&v1.GetBotRequest{BotId: bot.GetBotId()}))
		return getErr == nil && got.Msg.GetCode() == 0 && got.Msg.GetData().GetBot().GetRuntimeStatus() == "connected"
	})
	return bot
}

func verifyDMWithMediaAndDesktopIsolation(ctx context.Context, t *testing.T, f *imE2EFixture, botID string) {
	t.Helper()
	f.scripted.SeedMedia("img_key_1", []byte("fake-png-bytes"))
	if err := f.scripted.InjectMessage(ctx, &im.InboundMessage{
		BotID:             botID,
		ExternalEventID:   "evt-dm-1",
		ExternalMessageID: "om_dm_1",
		ChatType:          im.ChatTypeP2P,
		ChatID:            "oc_dm_1",
		SenderID:          "ou_alice",
		SenderName:        "Alice",
		Text:              "hello agent",
		Media: []im.MediaRef{{
			Kind:       im.MediaKindImage,
			MessageRef: "om_dm_1",
			ResourceID: "img_key_1",
			FileName:   "shot.png",
			MimeType:   "image/png",
		}},
		ReceivedAt: time.Now(),
	}); err != nil {
		t.Fatalf("InjectMessage DM: %v", err)
	}

	if !waitUntilBool(2*time.Second, func() bool {
		return scriptedContainsText(f.scripted, "Hello from BatonAI agent!")
	}) {
		s, e, r := f.scripted.Snapshot()
		bResp, bErr := f.rpc.ListBindings(ctx, connect.NewRequest(&v1.ListBindingsRequest{BotId: botID}))
		t.Fatalf("timed out waiting for DM reply: sends=%+v edits=%+v reactions=%+v bindings=%+v bErr=%v", s, e, r, bResp, bErr)
	}

	_, _, reactions := f.scripted.Snapshot()
	if len(reactions) == 0 || reactions[0].MessageRef != "om_dm_1" {
		t.Fatalf("expected THUMBSUP reaction on om_dm_1, got %+v", reactions)
	}

	bindingsResp, err := f.rpc.ListBindings(ctx, connect.NewRequest(&v1.ListBindingsRequest{BotId: botID}))
	if err != nil || bindingsResp.Msg.GetCode() != 0 || len(bindingsResp.Msg.GetData().GetBindings()) != 1 {
		t.Fatalf("ListBindings: resp=%+v err=%v", bindingsResp, err)
	}
	dmBinding := bindingsResp.Msg.GetData().GetBindings()[0]
	if _, err := f.managed.mod.Sessions.Send(ctx, agentcontract.SessionKey{
		AgentID:   f.agentID,
		SessionID: dmBinding.GetAgentSessionId(),
	}, &agentcontract.SessionInput{Text: "desktop only"}); err != nil {
		t.Fatalf("desktop Send: %v", err)
	}
	var desktopLastSeq int64
	imWaitUntil(t, 5*time.Second, "desktop turn settled", func() bool {
		s, getErr := f.managed.mod.Sessions.GetSession(ctx, agentcontract.SessionKey{
			AgentID:   f.agentID,
			SessionID: dmBinding.GetAgentSessionId(),
		})
		if getErr == nil && s.ActiveTurnID == "" && s.LastSeq > dmBinding.GetDeliveredSeq() {
			desktopLastSeq = s.LastSeq
			return true
		}
		return false
	})
	imWaitUntil(t, 5*time.Second, "bridge drained past desktop turn", func() bool {
		resp, listErr := f.rpc.ListBindings(ctx, connect.NewRequest(&v1.ListBindingsRequest{BotId: botID}))
		if listErr != nil || resp.Msg.GetCode() != 0 || len(resp.Msg.GetData().GetBindings()) == 0 {
			return false
		}
		return resp.Msg.GetData().GetBindings()[0].GetDeliveredSeq() >= desktopLastSeq
	})
	if scriptedContainsText(f.scripted, "DESKTOP_SECRET_OUTPUT") {
		t.Fatalf("desktop turn leaked to IM outbound")
	}
}

func verifyApprovalAndCrossChatGuard(ctx context.Context, t *testing.T, f *imE2EFixture, botID string) {
	t.Helper()
	if err := f.scripted.InjectMessage(ctx, &im.InboundMessage{
		BotID:             botID,
		ExternalEventID:   "evt-appr-1",
		ExternalMessageID: "om_appr_1",
		ChatType:          im.ChatTypeP2P,
		ChatID:            "oc_dm_1",
		SenderID:          "ou_alice",
		Text:              "need approval please",
		ReceivedAt:        time.Now(),
	}); err != nil {
		t.Fatalf("InjectMessage approval: %v", err)
	}

	var interactionID string
	imWaitUntil(t, 5*time.Second, "approval interaction card sent", func() bool {
		curSends, _, _ := f.scripted.Snapshot()
		for i := range curSends {
			s := &curSends[i]
			if s.Message.Kind == im.MessageKindInteractionCard && s.Message.Interaction != nil && strings.Contains(s.Message.Interaction.Title, "Bash") {
				interactionID = s.Message.Interaction.InteractionID
				return true
			}
		}
		return false
	})

	if _, err := f.scripted.InjectAction(ctx, &im.InboundAction{
		BotID:           botID,
		ExternalEventID: "act-evil",
		InteractionID:   interactionID,
		ActionValue:     "approved",
		ChatID:          "oc_other_chat",
		SenderID:        "ou_eve",
		ReceivedAt:      time.Now(),
	}); !errors.Is(err, imcontract.ErrActionForbidden) {
		t.Fatalf("expected ErrActionForbidden for cross-chat action, got %v", err)
	}

	ack, err := f.scripted.InjectAction(ctx, &im.InboundAction{
		BotID:           botID,
		ExternalEventID: "act-good",
		InteractionID:   interactionID,
		ActionValue:     "approved",
		ChatID:          "oc_dm_1",
		SenderID:        "ou_alice",
		ReceivedAt:      time.Now(),
	})
	if err != nil || ack.UpdatedCard == nil || !ack.UpdatedCard.Resolved {
		t.Fatalf("valid approval click failed: ack=%+v err=%v", ack, err)
	}

	imWaitUntil(t, 5*time.Second, "approved turn final reply", func() bool {
		return scriptedContainsText(f.scripted, "Approved and executed!")
	})
}

func verifyGroupTopicIsolation(ctx context.Context, t *testing.T, f *imE2EFixture, botID string) {
	t.Helper()
	if err := f.scripted.InjectMessage(ctx, &im.InboundMessage{
		BotID:             botID,
		ExternalEventID:   "evt-grp-ignored",
		ExternalMessageID: "om_grp_ignored",
		ChatType:          im.ChatTypeGroup,
		ChatID:            "oc_grp_1",
		SenderID:          "ou_bob",
		Text:              "chatter without mention",
		MentionedBot:      false,
		ReceivedAt:        time.Now(),
	}); err != nil {
		t.Fatalf("InjectMessage group ignored: %v", err)
	}
	if err := f.scripted.InjectMessage(ctx, &im.InboundMessage{
		BotID:             botID,
		ExternalEventID:   "evt-grp-topic",
		ExternalMessageID: "om_grp_topic",
		ChatType:          im.ChatTypeGroup,
		ChatID:            "oc_grp_1",
		ThreadID:          "omt_topic_42",
		SenderID:          "ou_bob",
		Text:              "topic question",
		MentionedBot:      true,
		ReceivedAt:        time.Now(),
	}); err != nil {
		t.Fatalf("InjectMessage group topic: %v", err)
	}

	imWaitUntil(t, 5*time.Second, "group topic binding created", func() bool {
		resp, err := f.rpc.ListBindings(ctx, connect.NewRequest(&v1.ListBindingsRequest{BotId: botID}))
		if err != nil || resp.Msg.GetCode() != 0 {
			return false
		}
		for _, b := range resp.Msg.GetData().GetBindings() {
			if b.GetBindingKey() == "oc_grp_1:omt_topic_42" {
				return true
			}
		}
		return false
	})
}

func scriptedContainsText(a *imscripted.Adapter, substr string) bool {
	sends, edits, _ := a.Snapshot()
	for i := range sends {
		if strings.Contains(sends[i].Message.Text, substr) {
			return true
		}
	}
	for i := range edits {
		if strings.Contains(edits[i].Edit.Text, substr) {
			return true
		}
	}
	return false
}

func TestDevBuildIMQRRegistrationFlow(t *testing.T) {
	t.Parallel()
	f := newIME2EFixture(t)
	ctx := f.managed.conversation.ctx

	beginResp, err := f.rpc.BeginBotRegistration(ctx, connect.NewRequest(&v1.BeginBotRegistrationRequest{
		Platform:         "scripted",
		AgentId:          f.agentID,
		Name:             "QR Bot",
		DefaultCwd:       f.cwd,
		GroupTriggerMode: "all",
		Region:           "feishu",
	}))
	if err != nil || beginResp.Msg.GetCode() != 0 {
		t.Fatalf("BeginBotRegistration failed: resp=%+v err=%v", beginResp, err)
	}
	reg := beginResp.Msg.GetData().GetRegistration()
	regID := reg.GetRegistrationId()
	if reg.GetStatus() != "pending" || reg.GetVerificationUri() == "" {
		t.Fatalf("unexpected pending registration: %+v", reg)
	}

	ok := f.scripted.CompleteRegistration(regID, &im.RegistrationResult{
		Platform:        im.PlatformScripted,
		AppKey:          "cli_qr_app_1",
		BotExternalID:   "scripted_qr_bot",
		BotDisplayName:  "QR Personal Agent",
		Region:          "lark",
		CredentialsJSON: []byte(`{"app_id":"cli_qr_app_1","app_secret":"qr_secret_123456","region":"lark"}`),
	})
	if !ok {
		t.Fatalf("scripted.CompleteRegistration returned false for %s", regID)
	}

	imWaitUntil(t, 5*time.Second, "QR registration completed", func() bool {
		resp, getErr := f.rpc.GetBotRegistration(ctx, connect.NewRequest(&v1.GetBotRegistrationRequest{RegistrationId: regID}))
		if getErr != nil || resp.Msg.GetCode() != 0 {
			return false
		}
		r := resp.Msg.GetData().GetRegistration()
		return r.GetStatus() == "completed" && r.GetBot() != nil && r.GetBot().GetAppKey() == "cli_qr_app_1" && r.GetBot().GetEnabled()
	})
}
