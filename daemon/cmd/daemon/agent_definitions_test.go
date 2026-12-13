//go:build legacy

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"

	"go.uber.org/mock/gomock"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentruntest"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	modmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

func TestSkillsForLaunchReadsEnabledDefinitions(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mod, _, _ := newAgentDefinitions(t)
	value, err := mod.Definitions.CreateAgent(ctx, &agentcontract.Input{Name: new("Fixture"), Provider: new("codex")})
	if err != nil {
		t.Fatal(err)
	}
	enabled, paused := createTestSkill(t, mod.Skills, "enabled"), createTestSkill(t, mod.Skills, "paused")
	if _, err := mod.Definitions.SetAgentSkills(ctx, value.ID, []string{enabled.ID, paused.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.SetAgentSkillEnabled(ctx, value.ID, paused.ID, false); err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.SetAgentSkills(ctx, value.ID, []string{paused.ID, enabled.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.SetAgentSkills(ctx, value.ID, []string{"missing"}); !errors.Is(err, agentcontract.ErrSkillNotFound) {
		t.Fatalf("replace with missing skill: %v", err)
	}
	files := []agentcontract.SkillFile{{Path: "assets/example.txt", Content: "support"}}
	if _, err := mod.Skills.UpdateSkill(ctx, enabled.ID, agentcontract.SkillUpdate{
		Content: new("current body"), Files: &files,
	}); err != nil {
		t.Fatal(err)
	}
	got, err := mod.Skills.SkillsForLaunch(ctx, value.ID)
	if err != nil || len(got) != 1 || got[0].Name != "enabled" || got[0].Description != "test skill" ||
		got[0].Content != "current body" || !reflect.DeepEqual(got[0].Files, files) {
		t.Fatalf("launch skills = %#v, %v", got, err)
	}
	listed, err := mod.Skills.ListSkills(ctx)
	if err != nil || len(listed) != 2 || !reflect.DeepEqual(listed[1].Agents, []agentcontract.SkillAgent{{ID: value.ID, Name: "Fixture"}}) {
		t.Fatalf("list skill usage including paused links: %#v, %v", listed, err)
	}
	if err := mod.Skills.DeleteSkill(ctx, enabled.ID); err != nil {
		t.Fatal(err)
	}
	got, err = mod.Skills.SkillsForLaunch(ctx, value.ID)
	if err != nil || len(got) != 0 {
		t.Fatalf("launch skills after deletion = %#v, %v", got, err)
	}
	value, err = mod.Definitions.GetAgent(ctx, value.ID)
	if err != nil || !reflect.DeepEqual(value.Skills, []agentcontract.AttachedSkill{{SkillID: paused.ID, Enabled: false}}) {
		t.Fatalf("remaining assignments = %#v, %v", value.Skills, err)
	}
}

func TestAgentAvatarReferenceRollsBack(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mod, files, storage := newAgentDefinitions(t)
	file, err := files.Put(ctx, filestore.PutInput{
		Body: strings.NewReader("avatar bytes"), Name: "avatar.png", MimeType: "image/png", MaxBytes: 100,
	})
	if err != nil {
		t.Fatal(err)
	}
	value, err := mod.Definitions.CreateAgent(ctx, &agentcontract.Input{
		Name: new("Fixture"), Provider: new("codex"), Avatar: &file.ID,
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.UpdateAgent(ctx, value.ID, &agentcontract.Input{Avatar: new("missing")}); !errors.Is(err, filestore.ErrNotFound) {
		t.Fatalf("set missing avatar = %v", err)
	}
	got, err := mod.Definitions.GetAgent(ctx, value.ID)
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
	got, err = mod.Definitions.UpdateAgent(ctx, value.ID, &agentcontract.Input{Avatar: new("emoji:🧑‍💻")})
	if err != nil || got.Config.Avatar != "emoji:🧑‍💻" || count() != 0 {
		t.Fatalf("replace avatar with emoji: %q, %v", got.Config.Avatar, err)
	}
}

func newAgentDefinitions(t *testing.T) (*modagent.Module, filestore.Service, *storeimpl.Store) {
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
	runtime.EXPECT().Observe("memory_dreaming", gomock.Any())
	runtime.EXPECT().ObserveCommitted(gomock.Any())
	runtime.EXPECT().Observe("agent", gomock.Any())
	runtime.EXPECT().Prepare("agent", gomock.Any())
	runtime.EXPECT().ValidateLaunch(agentrun.ProviderCodex, gomock.Any()).Return(nil).AnyTimes()
	memories := modmemory.New(&modmemory.Deps{
		Paths: paths, Runtime: runtime, Clock: clk, IDs: ids, Logger: logger,
	})
	mod := modagent.New(&modagent.Deps{
		Store: storage, Clock: clk, IDs: ids, Files: files, Runtime: runtime, Memory: memories.Sessions, Paths: paths, Logger: logger,
	})
	return mod, files, storage
}

func mountConnectRoutes(t *testing.T, routes []route.Connect) *httptest.Server {
	t.Helper()
	mux := http.NewServeMux()
	for _, r := range routes {
		pattern, handler := r()
		mux.Handle(pattern, handler)
	}
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv
}

func createTestSkill(t *testing.T, skills agentcontract.SkillService, name string) agentcontract.Skill {
	t.Helper()
	skill, err := skills.CreateSkill(t.Context(), agentcontract.SkillInput{Name: name, Description: "test skill"})
	if err != nil {
		t.Fatal(err)
	}
	return skill
}
