package launch_test

import (
	"context"
	"errors"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/launch"
)

type stubAgents struct {
	byID map[string]contract.Agent
}

func (s stubAgents) GetAgent(_ context.Context, id string) (contract.Agent, error) {
	a, ok := s.byID[id]
	if !ok {
		return contract.Agent{}, contract.ErrAgentNotFound
	}
	return a, nil
}

type stubSkills struct {
	byAgent map[string][]contract.Skill
	calls   int
}

func (s *stubSkills) ListEnabledSkillsForAgent(_ context.Context, agentID string) ([]contract.Skill, error) {
	s.calls++
	return s.byAgent[agentID], nil
}

func TestOnCreate(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	now := time.Unix(1760000000, 0).UTC()
	agents := stubAgents{byID: map[string]contract.Agent{
		contract.RouterID: {ID: contract.RouterID},
		"worker":          {ID: "worker", Config: contract.Config{Provider: contract.ProviderCodex}},
		"archived":        {ID: "archived", ArchivedAt: &now, Config: contract.Config{Provider: contract.ProviderCodex}},
	}}
	dataDir := t.TempDir()
	p := launch.New(agents, &stubSkills{}, dataDir)

	// Main session resolves to router with empty Home (phase 1 routerHome=false).
	res, err := p.OnCreate(ctx, launch.CreateInput{Main: true, Provider: contract.ProviderCodex})
	if err != nil || res != (launch.CreateResult{AgentID: contract.RouterID, Home: ""}) {
		t.Fatalf("main OnCreate = %+v, %v", res, err)
	}

	// Generic worker (empty AgentID) resolves to empty AgentID and empty Home.
	res, err = p.OnCreate(ctx, launch.CreateInput{Main: false, AgentID: "", Provider: contract.ProviderClaude})
	if err != nil || res != (launch.CreateResult{}) {
		t.Fatalf("generic worker OnCreate = %+v, %v", res, err)
	}

	// Preset worker resolves to its Home under dataDir.
	res, err = p.OnCreate(ctx, launch.CreateInput{Main: false, AgentID: "worker", Provider: contract.ProviderCodex})
	wantHome := filepath.Join(dataDir, "agents", "worker", "home", "codex")
	if err != nil || res != (launch.CreateResult{AgentID: "worker", Home: wantHome}) {
		t.Fatalf("preset worker OnCreate = %+v, %v", res, err)
	}

	// Missing and archived workers fail creation.
	if _, err := p.OnCreate(ctx, launch.CreateInput{AgentID: "missing", Provider: contract.ProviderCodex}); !errors.Is(err, contract.ErrAgentNotFound) {
		t.Fatalf("missing OnCreate = %v, want ErrAgentNotFound", err)
	}
	if _, err := p.OnCreate(ctx, launch.CreateInput{AgentID: "archived", Provider: contract.ProviderCodex}); !errors.Is(err, contract.ErrAgentArchived) {
		t.Fatalf("archived OnCreate = %v, want ErrAgentArchived", err)
	}
}

func TestPrepareTurnMatrix(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	now := time.Unix(1760000000, 0).UTC()
	agents := stubAgents{byID: map[string]contract.Agent{
		contract.RouterID: {
			ID:     contract.RouterID,
			Config: contract.Config{Instructions: "Router prompt"},
		},
		"worker": {
			ID:                    "worker",
			DisabledRuntimeSkills: []string{"builtin-a"},
			Config: contract.Config{
				Provider:     contract.ProviderCodex,
				Instructions: "Worker prompt",
				CustomEnv:    map[string]string{"KEY": "val"},
				CustomArgs:   []string{"--fast"},
				MCPConfig: contract.MCPConfig{Servers: map[string]contract.MCPServer{
					"zeta":  {Command: "z-cmd"},
					"alpha": {URL: "https://example.com/mcp"},
				}},
			},
		},
		"archived": {
			ID:         "archived",
			ArchivedAt: &now,
			Config:     contract.Config{Provider: contract.ProviderCodex, Instructions: "Old worker"},
		},
	}}
	skills := &stubSkills{byAgent: map[string][]contract.Skill{
		"worker": {{ID: "sk-1", Name: "lint", Content: "run lint"}},
	}}
	p := launch.New(agents, skills, "/var/batonai")

	// Generic worker contributes nothing.
	part, err := p.PrepareTurn(ctx, launch.TurnInput{AgentID: "", Provider: contract.ProviderCodex})
	if err != nil || !reflect.DeepEqual(part, launch.TurnPart{}) {
		t.Fatalf("generic worker PrepareTurn = %+v, %v", part, err)
	}

	// Router contributes instructions only and never loads skills.
	part, err = p.PrepareTurn(ctx, launch.TurnInput{AgentID: contract.RouterID, Provider: contract.ProviderCodex})
	if err != nil || part.Instructions != "Router prompt" || part.Hold || len(part.Skills) != 0 || skills.calls != 0 {
		t.Fatalf("router PrepareTurn = %+v, %v, skillCalls=%d", part, err, skills.calls)
	}

	// Preset worker with matching provider and Home contributes instructions, skills, sorted MCPs, env, and args.
	part, err = p.PrepareTurn(ctx, launch.TurnInput{
		AgentID: "worker", Provider: contract.ProviderCodex, Home: "/var/batonai/agents/worker/home/codex",
	})
	if err != nil {
		t.Fatal(err)
	}
	if part.Hold || part.Instructions != "Worker prompt" || len(part.Skills) != 1 || part.Skills[0].Name != "lint" {
		t.Fatalf("worker PrepareTurn = %+v", part)
	}
	if !reflect.DeepEqual(part.Args, []string{"--fast"}) || !reflect.DeepEqual(part.Env, map[string]string{"KEY": "val"}) {
		t.Fatalf("worker args/env = %v / %v", part.Args, part.Env)
	}
	if len(part.MCPServers) != 2 || part.MCPServers[0].Name != "alpha" || part.MCPServers[1].Name != "zeta" {
		t.Fatalf("worker MCPServers not sorted: %+v", part.MCPServers)
	}

	// Preset worker with different provider omits CustomArgs; empty Home omits Skills.
	part, err = p.PrepareTurn(ctx, launch.TurnInput{
		AgentID: "worker", Provider: contract.ProviderClaude, Home: "",
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(part.Args) != 0 || len(part.Skills) != 0 || len(part.Env) != 1 {
		t.Fatalf("mismatched provider/no-home PrepareTurn = %+v", part)
	}

	// Archived worker returns Hold: true.
	part, err = p.PrepareTurn(ctx, launch.TurnInput{AgentID: "archived", Provider: contract.ProviderCodex})
	if err != nil || !part.Hold || part.Instructions != "Old worker" {
		t.Fatalf("archived PrepareTurn = %+v, %v", part, err)
	}
}
