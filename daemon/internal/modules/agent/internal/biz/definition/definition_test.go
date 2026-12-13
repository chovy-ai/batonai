package definition_test

import (
	"context"
	"errors"
	"maps"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

type stubTx struct {
	afterCommits []func(context.Context)
}

func (t *stubTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	t.afterCommits = nil
	if err := fn(ctx); err != nil {
		t.afterCommits = nil
		return err
	}
	callbacks := t.afterCommits
	t.afterCommits = nil
	for _, cb := range callbacks {
		cb(ctx)
	}
	return nil
}

func (t *stubTx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	return fn(ctx)
}

func (t *stubTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.afterCommits = append(t.afterCommits, fn)
}

type stubAgentRepo struct {
	agents map[string]contract.Agent
	links  map[string]map[string]bool
}

func newStubAgentRepo() *stubAgentRepo {
	return &stubAgentRepo{
		agents: map[string]contract.Agent{
			contract.RouterID: {
				ID: contract.RouterID,
				Config: contract.Config{
					Name:         "BatonAI Assistant",
					Description:  "Default main session assistant.",
					Instructions: "Initial instructions",
				},
			},
		},
		links: map[string]map[string]bool{},
	}
}

func (r *stubAgentRepo) CreateAgent(_ context.Context, id string, cfg *contract.Config, now time.Time) (contract.Agent, error) {
	for existingID := range r.agents {
		if r.agents[existingID].Config.Name == cfg.Name {
			return contract.Agent{}, contract.ErrAgentNameUsed
		}
	}
	created := contract.Agent{ID: id, Config: *cfg, CreatedAt: now, UpdatedAt: now}
	r.agents[id] = created
	return created, nil
}

func (r *stubAgentRepo) GetAgent(_ context.Context, id string) (contract.Agent, error) {
	a, ok := r.agents[id]
	if !ok {
		return contract.Agent{}, contract.ErrAgentNotFound
	}
	return a, nil
}

func (r *stubAgentRepo) ListAgents(_ context.Context, archived bool) ([]contract.Agent, error) {
	var out []contract.Agent
	for id := range r.agents {
		a := r.agents[id]
		if (a.ArchivedAt != nil) == archived {
			a.Skills = r.attached(a.ID)
			out = append(out, a)
		}
	}
	return out, nil
}

func (r *stubAgentRepo) AgentNameUsed(_ context.Context, name, excludeID string) (bool, error) {
	for id := range r.agents {
		if id != excludeID && r.agents[id].Config.Name == name {
			return true, nil
		}
	}
	return false, nil
}

func (r *stubAgentRepo) UpdateAgent(_ context.Context, id string, cfg *contract.Config, now time.Time) (contract.Agent, error) {
	a, ok := r.agents[id]
	if !ok {
		return contract.Agent{}, contract.ErrAgentNotFound
	}
	a.Config = *cfg
	a.UpdatedAt = now
	r.agents[id] = a
	return a, nil
}

func (r *stubAgentRepo) SetAgentArchivedAt(_ context.Context, id string, archivedAt *time.Time, now time.Time) (contract.Agent, error) {
	a, ok := r.agents[id]
	if !ok {
		return contract.Agent{}, contract.ErrAgentNotFound
	}
	a.ArchivedAt = archivedAt
	a.UpdatedAt = now
	r.agents[id] = a
	return a, nil
}

func (r *stubAgentRepo) SetDisabledRuntimeSkills(_ context.Context, id string, names []string, now time.Time) (contract.Agent, error) {
	a, ok := r.agents[id]
	if !ok {
		return contract.Agent{}, contract.ErrAgentNotFound
	}
	a.DisabledRuntimeSkills = names
	a.UpdatedAt = now
	r.agents[id] = a
	return a, nil
}

func (r *stubAgentRepo) TouchAgent(_ context.Context, id string, now time.Time) (contract.Agent, error) {
	a := r.agents[id]
	a.UpdatedAt = now
	r.agents[id] = a
	return a, nil
}

func (r *stubAgentRepo) ListAgentSkills(_ context.Context, agentID string) ([]contract.AttachedSkill, error) {
	return r.attached(agentID), nil
}

func (r *stubAgentRepo) AttachSkill(_ context.Context, agentID, skillID string) error {
	if r.links[agentID] == nil {
		r.links[agentID] = map[string]bool{}
	}
	r.links[agentID][skillID] = true
	return nil
}

func (r *stubAgentRepo) DetachSkill(_ context.Context, agentID, skillID string) error {
	delete(r.links[agentID], skillID)
	return nil
}

func (r *stubAgentRepo) SetAgentSkillEnabled(_ context.Context, agentID, skillID string, enabled bool) (int64, error) {
	if _, ok := r.links[agentID][skillID]; !ok {
		return 0, nil
	}
	r.links[agentID][skillID] = enabled
	return 1, nil
}

func (r *stubAgentRepo) attached(agentID string) []contract.AttachedSkill {
	m := r.links[agentID]
	var out []contract.AttachedSkill
	for _, skillID := range slices.Sorted(maps.Keys(m)) {
		out = append(out, contract.AttachedSkill{SkillID: skillID, Enabled: m[skillID]})
	}
	return out
}

type stubSkillChecker struct{ known map[string]bool }

func (s stubSkillChecker) SkillExists(_ context.Context, id string) error {
	if !s.known[id] {
		return contract.ErrSkillNotFound
	}
	return nil
}

type stubAvatarStore struct {
	known    map[string]bool
	retained map[string]string
	released []string
}

func (s *stubAvatarStore) Get(_ context.Context, fileID string) error {
	if !s.known[fileID] {
		return errors.New("avatar missing")
	}
	return nil
}

func (s *stubAvatarStore) Retain(_ context.Context, fileID, agentID string) error {
	s.retained[agentID] = fileID
	return nil
}

func (s *stubAvatarStore) Release(_ context.Context, agentID string) error {
	delete(s.retained, agentID)
	s.released = append(s.released, agentID)
	return nil
}

type stubLaunchValidator struct{ err error }

func (s stubLaunchValidator) ValidateLaunch(_ contract.Provider, _ []string, _ map[string]string) error {
	return s.err
}

type stubHeldDispatcher struct {
	dispatched []string
	err        error
}

func (d *stubHeldDispatcher) DispatchHeld(_ context.Context, agentID string) error {
	d.dispatched = append(d.dispatched, agentID)
	return d.err
}

func TestAgentDefinitionCRUDArchiveAndValidation(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newStubAgentRepo()
	avatars := &stubAvatarStore{known: map[string]bool{"file-1": true}, retained: map[string]string{}}
	held := &stubHeldDispatcher{}
	clk := clock.NewManual(time.Unix(1760000000, 0).UTC())
	svc := definition.New(repo, stubSkillChecker{known: map[string]bool{"sk-1": true, "sk-2": true}}, avatars, stubLaunchValidator{}, held, &stubTx{}, clk, idgen.UUIDv7{}, nil)

	a1, err := svc.CreateAgent(ctx, &contract.Input{Name: new("  Alpha  "), Provider: new("codex"), Avatar: new("file-1")})
	if err != nil || a1.Config.Name != "Alpha" || avatars.retained[a1.ID] != "file-1" {
		t.Fatalf("CreateAgent = %+v, %v, retained=%v", a1, err, avatars.retained)
	}
	if _, err := svc.CreateAgent(ctx, &contract.Input{Name: new("Alpha"), Provider: new("codex")}); !errors.Is(err, contract.ErrAgentNameUsed) {
		t.Fatalf("duplicate name = %v, want %v", err, contract.ErrAgentNameUsed)
	}
	if _, err := svc.CreateAgent(ctx, &contract.Input{Name: new("BadEmoji"), Provider: new("codex"), Avatar: new("emoji:not-emoji")}); !errors.Is(err, contract.ErrInvalidAgentAvatar) {
		t.Fatalf("invalid emoji = %v, want %v", err, contract.ErrInvalidAgentAvatar)
	}
	for _, reserved := range []string{"batonai_memory", "batonai_delegation"} {
		if _, err := svc.CreateAgent(ctx, &contract.Input{
			Name: new("Reserved-" + reserved), Provider: new("codex"),
			MCPConfig: &contract.MCPConfig{Servers: map[string]contract.MCPServer{reserved: {Command: "echo"}}},
		}); !errors.Is(err, contract.ErrInvalidAgentLaunch) {
			t.Fatalf("reserved MCP %q = %v, want %v", reserved, err, contract.ErrInvalidAgentLaunch)
		}
	}
	if _, err := svc.CreateAgent(ctx, &contract.Input{
		Name: new("BadDesc"), Provider: new("codex"), Description: new(strings.Repeat("x", 256)),
	}); !errors.Is(err, contract.ErrInvalidAgentDescription) {
		t.Fatalf("long description = %v, want %v", err, contract.ErrInvalidAgentDescription)
	}

	// Replace file avatar with emoji releases the old file reference.
	updated, err := svc.UpdateAgent(ctx, a1.ID, &contract.Input{Avatar: new("emoji:🧑‍💻")})
	if err != nil || updated.Config.Avatar != "emoji:🧑‍💻" || len(avatars.retained) != 0 || len(avatars.released) != 1 {
		t.Fatalf("replace avatar with emoji = %+v, %v, avatars=%+v", updated, err, avatars)
	}

	// Archive blocks subsequent writes until restored; restore triggers DispatchHeld after commit.
	archived, err := svc.ArchiveAgent(ctx, a1.ID)
	if err != nil || archived.ArchivedAt == nil {
		t.Fatalf("ArchiveAgent = %+v, %v", archived, err)
	}
	if _, err := svc.UpdateAgent(ctx, a1.ID, &contract.Input{Name: new("Blocked")}); !errors.Is(err, contract.ErrAgentArchived) {
		t.Fatalf("update archived = %v, want %v", err, contract.ErrAgentArchived)
	}
	restored, err := svc.RestoreAgent(ctx, a1.ID)
	if err != nil || restored.ArchivedAt != nil {
		t.Fatalf("RestoreAgent = %+v, %v", restored, err)
	}
	if !slices.Equal(held.dispatched, []string{a1.ID}) {
		t.Fatalf("DispatchHeld = %v, want [%s]", held.dispatched, a1.ID)
	}
}

func TestRouterGuards(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newStubAgentRepo()
	svc := definition.New(repo, stubSkillChecker{known: map[string]bool{"sk-1": true}}, &stubAvatarStore{retained: map[string]string{}}, stubLaunchValidator{}, &stubHeldDispatcher{}, &stubTx{}, clock.System{}, idgen.UUIDv7{}, nil)

	// Router instructions can be edited.
	updated, err := svc.UpdateAgent(ctx, contract.RouterID, &contract.Input{Instructions: new("Be concise.")})
	if err != nil || updated.Config.Instructions != "Be concise." || updated.Config.Provider != "" {
		t.Fatalf("UpdateAgent(router instructions) = %+v, %v", updated, err)
	}

	// Any other field on router returns ErrInvalidArgument (100002).
	rejected := []*contract.Input{
		{Name: new("Other")},
		{Description: new("Other")},
		{Avatar: new("emoji:🤖")},
		{Provider: new("codex")},
		{Settings: contract.SettingsPatch{Model: new("gpt-5")}},
		{Settings: contract.SettingsPatch{ReasoningEffort: new("high")}},
		{Settings: contract.SettingsPatch{ServiceTier: new("fast")}},
		{CustomEnv: &map[string]string{"FOO": "bar"}},
		{CustomArgs: &[]string{"--flag"}},
		{MCPConfig: &contract.MCPConfig{Servers: map[string]contract.MCPServer{"srv": {Command: "echo"}}}},
	}
	for _, in := range rejected {
		if _, err := svc.UpdateAgent(ctx, contract.RouterID, in); !errors.Is(err, errs.ErrInvalidArgument) {
			t.Fatalf("UpdateAgent(router, %+v) = %v, want ErrInvalidArgument", in, err)
		}
	}

	// Router cannot be archived, restored, or have skills modified.
	if _, err := svc.ArchiveAgent(ctx, contract.RouterID); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("ArchiveAgent(router) = %v, want ErrInvalidArgument", err)
	}
	if _, err := svc.RestoreAgent(ctx, contract.RouterID); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("RestoreAgent(router) = %v, want ErrInvalidArgument", err)
	}
	if _, err := svc.SetAgentSkills(ctx, contract.RouterID, []string{"sk-1"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("SetAgentSkills(router) = %v, want ErrInvalidArgument", err)
	}
	if _, err := svc.SetAgentSkillEnabled(ctx, contract.RouterID, "sk-1", false); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("SetAgentSkillEnabled(router) = %v, want ErrInvalidArgument", err)
	}
	if _, err := svc.SetDisabledRuntimeSkills(ctx, contract.RouterID, []string{"local"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("SetDisabledRuntimeSkills(router) = %v, want ErrInvalidArgument", err)
	}
}

func TestAgentDefinitionSkillDiffPreservesEnabledState(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newStubAgentRepo()
	svc := definition.New(repo, stubSkillChecker{known: map[string]bool{"sk-1": true, "sk-2": true}}, &stubAvatarStore{retained: map[string]string{}}, stubLaunchValidator{}, &stubHeldDispatcher{}, &stubTx{}, clock.System{}, idgen.UUIDv7{}, nil)

	a, err := svc.CreateAgent(ctx, &contract.Input{Name: new("Builder"), Provider: new("claude")})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.SetAgentSkills(ctx, a.ID, []string{"sk-1", "sk-2"}); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.SetAgentSkillEnabled(ctx, a.ID, "sk-1", false); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.SetAgentSkillEnabled(ctx, a.ID, "sk-missing", true); !errors.Is(err, contract.ErrAgentSkillNotFound) {
		t.Fatalf("toggle unattached skill = %v, want %v", err, contract.ErrAgentSkillNotFound)
	}
	// Replacing list keeps sk-1 disabled and drops sk-2.
	after, err := svc.SetAgentSkills(ctx, a.ID, []string{"sk-1"})
	if err != nil || len(after.Skills) != 1 || after.Skills[0] != (contract.AttachedSkill{SkillID: "sk-1", Enabled: false}) {
		t.Fatalf("SetAgentSkills preserved state = %+v, %v", after.Skills, err)
	}
	if _, err := svc.SetAgentSkills(ctx, a.ID, []string{"unknown"}); !errors.Is(err, contract.ErrSkillNotFound) {
		t.Fatalf("attach missing skill = %v, want %v", err, contract.ErrSkillNotFound)
	}
}
