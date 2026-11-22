package main

import (
	"errors"
	"log/slog"
	"os"
	"reflect"
	"strings"
	"testing"

	"go.uber.org/mock/gomock"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/biz/agent/agentimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentruntest"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/storeimpl"
)

func TestSkillsForLaunchReadsEnabledDefinitions(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	service, _, _ := newAgentDefinitions(t)
	value, err := service.CreateAgent(ctx, &agent.Input{Name: new("Fixture"), Provider: new("codex")})
	if err != nil {
		t.Fatal(err)
	}
	enabled, paused := createTestSkill(t, service, "enabled"), createTestSkill(t, service, "paused")
	if _, err := service.SetAgentSkills(ctx, value.ID, []string{enabled.ID, paused.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := service.SetAgentSkillEnabled(ctx, value.ID, paused.ID, false); err != nil {
		t.Fatal(err)
	}
	if _, err := service.SetAgentSkills(ctx, value.ID, []string{paused.ID, enabled.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := service.SetAgentSkills(ctx, value.ID, []string{"missing"}); !errors.Is(err, agent.ErrSkillNotFound) {
		t.Fatalf("replace with missing skill: %v", err)
	}
	files := []agent.SkillFile{{Path: "assets/example.txt", Content: "support"}}
	if _, err := service.UpdateSkill(ctx, enabled.ID, agent.SkillUpdate{
		Content: new("current body"), Files: &files,
	}); err != nil {
		t.Fatal(err)
	}
	want := []agentrun.Skill{{
		Name: "enabled", Description: "test skill", Content: "current body",
		Files: []agentrun.SkillFile{{Path: "assets/example.txt", Content: "support"}},
	}}
	got, err := service.SkillsForLaunch(ctx, value.ID)
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("launch skills = %#v, %v; want %#v", got, err, want)
	}
	listed, err := service.ListSkills(ctx)
	if err != nil || len(listed) != 2 || !reflect.DeepEqual(listed[1].Agents, []agent.SkillAgent{{ID: value.ID, Name: "Fixture"}}) {
		t.Fatalf("list skill usage including paused links: %#v, %v", listed, err)
	}
	if err := service.DeleteSkill(ctx, enabled.ID); err != nil {
		t.Fatal(err)
	}
	got, err = service.SkillsForLaunch(ctx, value.ID)
	if err != nil || len(got) != 0 {
		t.Fatalf("launch skills after deletion = %#v, %v", got, err)
	}
	value, err = service.GetAgent(ctx, value.ID)
	if err != nil || !reflect.DeepEqual(value.Skills, []agent.AttachedSkill{{SkillID: paused.ID, Enabled: false}}) {
		t.Fatalf("remaining assignments = %#v, %v", value.Skills, err)
	}
}

func TestAgentAvatarReferenceRollsBack(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	service, files, storage := newAgentDefinitions(t)
	file, err := files.Put(ctx, filestore.PutInput{
		Body: strings.NewReader("avatar bytes"), Name: "avatar.png", MimeType: "image/png", MaxBytes: 100,
	})
	if err != nil {
		t.Fatal(err)
	}
	value, err := service.CreateAgent(ctx, &agent.Input{
		Name: new("Fixture"), Provider: new("codex"), Avatar: &file.ID,
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.UpdateAgent(ctx, value.ID, &agent.Input{Avatar: new("missing")}); !errors.Is(err, filestore.ErrNotFound) {
		t.Fatalf("set missing avatar = %v", err)
	}
	got, err := service.GetAgent(ctx, value.ID)
	if err != nil || got.Config.Avatar != file.ID {
		t.Fatalf("avatar after rollback = %q, %v", got.Config.Avatar, err)
	}
	count := func() int {
		var refs int
		if err := storage.DB(ctx).QueryRowContext(ctx,
			"SELECT count(*) FROM file_ref WHERE owner_kind = 'agent' AND owner_id = ? AND file_id = ?", value.ID, file.ID,
		).Scan(&refs); err != nil {
			t.Fatal(err)
		}
		return refs
	}
	if refs := count(); refs != 1 {
		t.Fatalf("avatar references after rollback = %d", refs)
	}
	got, err = service.UpdateAgent(ctx, value.ID, &agent.Input{Avatar: new("emoji:🧑‍💻")})
	if err != nil || got.Config.Avatar != "emoji:🧑‍💻" || count() != 0 {
		t.Fatalf("replace avatar with emoji: %q, %v", got.Config.Avatar, err)
	}
}

func newAgentDefinitions(t *testing.T) (*agentimpl.Service, filestore.Service, *storeimpl.Store) {
	t.Helper()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	clk := clock.System{}
	ids := idgen.UUIDv7{}
	storage, cleanup := storeimpl.New(paths, clk, logger)
	t.Cleanup(cleanup)
	if err := storage.Starting(t.Context()); err != nil {
		t.Fatal(err)
	}
	files := filestoreimpl.New(paths, storage, clk, ids, logger)
	runtime := agentruntest.NewMockService(gomock.NewController(t))
	runtime.EXPECT().Observe("agent", gomock.Any())
	runtime.EXPECT().ValidateLaunch(agentrun.ProviderCodex, gomock.Any()).Return(nil).AnyTimes()
	memory := agentmemoryimpl.New(paths, clk, logger)
	return agentimpl.New(storage, clk, ids, files, runtime, memory, nil, nil, paths, nil, logger, ""), files, storage
}

func createTestSkill(t *testing.T, service agent.Service, name string) agent.Skill {
	t.Helper()
	skill, err := service.CreateSkill(t.Context(), agent.SkillInput{Name: name, Description: "test skill"})
	if err != nil {
		t.Fatal(err)
	}
	return skill
}
