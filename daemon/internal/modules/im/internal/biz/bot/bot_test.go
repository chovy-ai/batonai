package bot

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type memTx struct {
	after []func(context.Context)
}

func (t *memTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	t.after = nil
	if err := fn(ctx); err != nil {
		t.after = nil
		return err
	}
	cbs := append([]func(context.Context){}, t.after...)
	t.after = nil
	for _, cb := range cbs {
		cb(ctx)
	}
	return nil
}

func (t *memTx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	return fn(ctx)
}

func (t *memTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.after = append(t.after, fn)
}

type memBotRepo struct {
	mu       sync.Mutex
	bots     map[string]Record
	bindings map[string]BindingRecord
}

func newMemBotRepo() *memBotRepo {
	return &memBotRepo{
		bots:     make(map[string]Record),
		bindings: make(map[string]BindingRecord),
	}
}

func (r *memBotRepo) CreateBot(_ context.Context, rec *Record) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if rec.Enabled {
		for k := range r.bots {
			b := r.bots[k]
			if b.Enabled && b.AgentID == rec.AgentID && b.Platform == rec.Platform {
				return contract.ErrBotAgentConflict
			}
			if b.Enabled && b.Platform == rec.Platform && rec.AppKey != "" && b.AppKey == rec.AppKey {
				return contract.ErrBotAppConflict
			}
		}
	}
	r.bots[rec.ID] = *rec
	return nil
}

func (r *memBotRepo) GetBot(_ context.Context, botID string) (Record, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bots[botID]
	if !ok {
		return Record{}, contract.ErrBotNotFound
	}
	return b, nil
}

func (r *memBotRepo) ListBots(_ context.Context, agentID *string) ([]Record, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []Record
	for k := range r.bots {
		b := r.bots[k]
		if agentID != nil && *agentID != "" && b.AgentID != *agentID {
			continue
		}
		out = append(out, b)
	}
	return out, nil
}

func (r *memBotRepo) ListEnabledBots(_ context.Context) ([]Record, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []Record
	for k := range r.bots {
		b := r.bots[k]
		if b.Enabled {
			out = append(out, b)
		}
	}
	return out, nil
}

func (r *memBotRepo) UpdateBot(_ context.Context, rec *Record) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.bots[rec.ID]; !ok {
		return contract.ErrBotNotFound
	}
	r.bots[rec.ID] = *rec
	return nil
}

func (r *memBotRepo) SetBotEnabled(_ context.Context, botID string, enabled bool, updatedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bots[botID]
	if !ok {
		return contract.ErrBotNotFound
	}
	b.Enabled = enabled
	b.UpdatedAt = updatedAt
	r.bots[botID] = b
	return nil
}

func (r *memBotRepo) UpdateBotExternalID(_ context.Context, botID, externalID string, updatedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bots[botID]
	if !ok {
		return contract.ErrBotNotFound
	}
	b.BotExternalID = externalID
	b.UpdatedAt = updatedAt
	r.bots[botID] = b
	return nil
}

func (r *memBotRepo) DeleteBot(_ context.Context, botID string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.bots[botID]; !ok {
		return contract.ErrBotNotFound
	}
	delete(r.bots, botID)
	return nil
}

func (r *memBotRepo) ListBindings(_ context.Context, botID string, includeArchived bool) ([]BindingRecord, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []BindingRecord
	for k := range r.bindings {
		b := r.bindings[k]
		if b.BotID != botID {
			continue
		}
		if !includeArchived && b.ArchivedAt != nil {
			continue
		}
		out = append(out, b)
	}
	return out, nil
}

func (r *memBotRepo) GetBinding(_ context.Context, bindingID string) (BindingRecord, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bindings[bindingID]
	if !ok {
		return BindingRecord{}, contract.ErrBindingNotFound
	}
	return b, nil
}

func (r *memBotRepo) ArchiveBinding(_ context.Context, bindingID string, archivedAt time.Time) (bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bindings[bindingID]
	if !ok || b.ArchivedAt != nil {
		return false, nil
	}
	b.ArchivedAt = &archivedAt
	b.UpdatedAt = archivedAt
	r.bindings[bindingID] = b
	return true, nil
}

type fakeAgentLookup struct{ active map[string]bool }

func (f *fakeAgentLookup) EnsureActiveAgent(_ context.Context, agentID string) error {
	if !f.active[agentID] {
		return contract.ErrAgentUnavailable
	}
	return nil
}

type fakeSealer struct{}

func (fakeSealer) Seal(purpose string, plain []byte) ([]byte, error) {
	return append([]byte(purpose+"|"), plain...), nil
}

func (fakeSealer) Open(purpose string, ct []byte) ([]byte, error) {
	prefix := purpose + "|"
	if !strings.HasPrefix(string(ct), prefix) {
		return nil, errors.New("wrong purpose")
	}
	return []byte(strings.TrimPrefix(string(ct), prefix)), nil
}

type fakeRuntime struct {
	mu       sync.Mutex
	started  []RuntimeBotConfig
	reloaded []RuntimeBotConfig
	stopped  []string
	regDone  map[string]func(context.Context, *RegistrationResult)
	regFail  map[string]func(context.Context, string, error)
}

func newFakeRuntime() *fakeRuntime {
	return &fakeRuntime{
		regDone: make(map[string]func(context.Context, *RegistrationResult)),
		regFail: make(map[string]func(context.Context, string, error)),
	}
}

func (f *fakeRuntime) ListPlatforms() []contract.PlatformInfo {
	return []contract.PlatformInfo{{
		Platform:    contract.PlatformFeishu,
		DisplayName: "Feishu",
		Capabilities: contract.Capabilities{
			SupportsQRRegister: true,
			SupportsEdit:       true,
		},
	}}
}

func (f *fakeRuntime) Capabilities(p contract.Platform) (contract.Capabilities, bool) {
	if p == contract.PlatformFeishu {
		return contract.Capabilities{SupportsQRRegister: true, SupportsEdit: true}, true
	}
	return contract.Capabilities{}, false
}

func (f *fakeRuntime) StartBot(_ context.Context, cfg *RuntimeBotConfig) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.started = append(f.started, *cfg)
	return nil
}

func (f *fakeRuntime) ReloadBot(_ context.Context, cfg *RuntimeBotConfig) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.reloaded = append(f.reloaded, *cfg)
	return nil
}

func (f *fakeRuntime) StopBot(_ context.Context, botID string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.stopped = append(f.stopped, botID)
	return nil
}

func (f *fakeRuntime) TestBot(_ context.Context, cfg *RuntimeBotConfig) (contract.ProbeResult, error) {
	return contract.ProbeResult{BotExternalID: "ou_bot", BotDisplayName: "Probed", AppKey: cfg.AppKey}, nil
}

func (f *fakeRuntime) BeginRegistration(
	_ context.Context,
	req RegistrationBeginRequest,
	onDone func(context.Context, *RegistrationResult),
	onFail func(context.Context, string, error),
) (RegistrationTicket, error) {
	f.mu.Lock()
	f.regDone[req.RegistrationID] = onDone
	f.regFail[req.RegistrationID] = onFail
	f.mu.Unlock()
	return RegistrationTicket{
		RegistrationID:      req.RegistrationID,
		VerificationURI:     "https://accounts.feishu.cn/qr/" + req.RegistrationID,
		ExpiresAt:           time.Now().Add(10 * time.Minute),
		PollIntervalSeconds: 5,
	}, nil
}

func (f *fakeRuntime) CancelRegistration(id string) {
	f.mu.Lock()
	delete(f.regDone, id)
	delete(f.regFail, id)
	f.mu.Unlock()
}

type noopPublisher struct{}

func (noopPublisher) PublishBotUpdated(context.Context, *contract.Bot)                {}
func (noopPublisher) PublishBotDeleted(context.Context, string)                       {}
func (noopPublisher) PublishBotStatusUpdated(context.Context, *RuntimeStatusSnapshot) {}
func (noopPublisher) PublishBindingUpdated(context.Context, *contract.Binding)        {}

func TestBotCRUDCredentialMaskingAndSecretPreservation(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newMemBotRepo()
	rt := newFakeRuntime()
	clk := clock.NewManual(time.UnixMilli(1700000000000).UTC())
	ids := idgen.NewSequence(uuid.MustParse("01900000-0000-7000-8000-000000000001"))
	mgr := New(repo, &fakeAgentLookup{active: map[string]bool{"agent-1": true}}, fakeSealer{}, rt, noopPublisher{}, &memTx{}, clk, ids, slog.New(slog.DiscardHandler))

	created, err := mgr.CreateBot(ctx, &contract.CreateBotInput{
		Name:     "Feishu Helper",
		Platform: contract.PlatformFeishu,
		AgentID:  "agent-1",
		Credentials: contract.CredentialsInput{
			AppID:     "cli_12345",
			AppSecret: "sec_super_secret_9876",
			Region:    "feishu",
		},
		Enabled: true,
	})
	if err != nil {
		t.Fatalf("CreateBot: %v", err)
	}
	if created.CredentialsSummary.AppSecretMasked == "sec_super_secret_9876" || !strings.Contains(created.CredentialsSummary.AppSecretMasked, "****") {
		t.Fatalf("secret must be masked, got %q", created.CredentialsSummary.AppSecretMasked)
	}
	if len(rt.started) != 1 || rt.started[0].BotID != created.ID {
		t.Fatalf("expected runtime StartBot post-commit, got %+v", rt.started)
	}

	// Update region without resupplying app_secret: existing secret must be preserved!
	newName := "Lark Helper"
	updated, err := mgr.UpdateBot(ctx, created.ID, contract.UpdateBotPatch{
		Name: &newName,
		Credentials: &contract.CredentialsInput{
			Region: "lark",
		},
	})
	if err != nil {
		t.Fatalf("UpdateBot: %v", err)
	}
	if updated.Name != "Lark Helper" || updated.CredentialsSummary.Region != "lark" {
		t.Fatalf("unexpected updated bot: %+v", updated)
	}
	if len(rt.reloaded) != 1 || !strings.Contains(string(rt.reloaded[0].CredentialsJSON), "sec_super_secret_9876") {
		t.Fatalf("expected preserved secret in reload config, got %+v", rt.reloaded)
	}

	// TestBot reusing stored bot_id.
	probe, err := mgr.TestBot(ctx, contract.TestBotInput{BotID: created.ID})
	if err != nil || probe.BotExternalID != "ou_bot" {
		t.Fatalf("TestBot with stored credentials failed: %+v err=%v", probe, err)
	}

	// Disable and delete.
	if _, err := mgr.SetBotEnabled(ctx, created.ID, false); err != nil {
		t.Fatalf("SetBotEnabled(false): %v", err)
	}
	if err := mgr.DeleteBot(ctx, created.ID); err != nil {
		t.Fatalf("DeleteBot: %v", err)
	}
	if len(rt.stopped) < 2 {
		t.Fatalf("expected StopBot calls on disable + delete, got %+v", rt.stopped)
	}
}

func TestBotQRRegistrationLifecycle(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newMemBotRepo()
	rt := newFakeRuntime()
	clk := clock.NewManual(time.UnixMilli(1700000000000).UTC())
	ids := idgen.NewSequence(
		uuid.MustParse("01900000-0000-7000-8000-000000000010"),
		uuid.MustParse("01900000-0000-7000-8000-000000000011"),
	)
	mgr := New(repo, &fakeAgentLookup{active: map[string]bool{"agent-1": true}}, fakeSealer{}, rt, noopPublisher{}, &memTx{}, clk, ids, slog.New(slog.DiscardHandler))

	reg, err := mgr.BeginBotRegistration(ctx, &contract.BeginRegistrationInput{
		Platform: contract.PlatformFeishu,
		AgentID:  "agent-1",
		Region:   "feishu",
	})
	if err != nil {
		t.Fatalf("BeginBotRegistration: %v", err)
	}
	if reg.Status != contract.RegistrationPending || reg.VerificationURI == "" {
		t.Fatalf("unexpected pending reg: %+v", reg)
	}
	// Duplicate concurrent registration for same (agent, platform) must be rejected.
	if _, err := mgr.BeginBotRegistration(ctx, &contract.BeginRegistrationInput{
		Platform: contract.PlatformFeishu,
		AgentID:  "agent-1",
	}); !errors.Is(err, contract.ErrRegistrationInProgress) {
		t.Fatalf("expected ErrRegistrationInProgress, got %v", err)
	}

	// Complete QR registration via sink callback.
	rt.regDone[reg.RegistrationID](ctx, &RegistrationResult{
		Platform:        contract.PlatformFeishu,
		AppKey:          "cli_qr_99",
		BotExternalID:   "ou_qr_bot",
		BotDisplayName:  "My Personal Agent",
		Region:          "lark",
		CredentialsJSON: []byte(`{"app_id":"cli_qr_99","app_secret":"sec_qr_123456","region":"lark"}`),
	})

	done, err := mgr.GetBotRegistration(ctx, reg.RegistrationID)
	if err != nil {
		t.Fatalf("GetBotRegistration: %v", err)
	}
	if done.Status != contract.RegistrationCompleted || done.Bot == nil || done.Bot.AppKey != "cli_qr_99" || !done.Bot.Enabled {
		t.Fatalf("unexpected completed registration: %+v", done)
	}
	if len(rt.started) != 1 || rt.started[0].BotID != done.Bot.ID {
		t.Fatalf("expected registered bot to auto-start, got %+v", rt.started)
	}
}
